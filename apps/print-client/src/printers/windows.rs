//! Windows: each page drawn here and handed to the printer's driver as a picture.

use std::ffi::c_void;
use std::mem::{size_of, zeroed};
use std::ptr::{null, null_mut};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{GetLastError, POINT};
use windows_sys::Win32::Graphics::Gdi::{
    BI_RGB, BITMAPINFO, BITMAPINFOHEADER, CreateDCW, CreateICW, DEVMODEW, DIB_RGB_COLORS, DeleteDC,
    GetDeviceCaps, HALFTONE, HDC, LOGPIXELSX, LOGPIXELSY, PHYSICALHEIGHT, PHYSICALOFFSETX,
    PHYSICALOFFSETY, PHYSICALWIDTH, RGBQUAD, SRCCOPY, SetStretchBltMode, StretchDIBits,
};
use windows_sys::Win32::Graphics::Printing::{
    ClosePrinter, DOC_INFO_1W, DocumentPropertiesW, EndDocPrinter, EndPagePrinter, EnumPrintersW,
    OpenPrinterW, PRINTER_ENUM_CONNECTIONS, PRINTER_ENUM_LOCAL, PRINTER_HANDLE, PRINTER_INFO_4W,
    StartDocPrinterW, StartPagePrinter, WritePrinter,
};
use windows_sys::Win32::Storage::Xps::{
    AbortDoc, DC_PAPERS, DC_PAPERSIZE, DOCINFOW, DeviceCapabilitiesW, EndDoc, EndPage, StartDocW,
    StartPage,
};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use super::{Fit, PrintError, Printer, fit};
use crate::config::log;
use crate::render::{Bitmap, Depth, Document, Drawing, Ink};
use crate::store::PrintOptions;

const USUAL_DPI: u32 = 203;
/// More dots make a page larger on its way and no sharper to the eye.
const DOCUMENT_DPI: u32 = 300;
/// A driver's paper within this many tenths of a millimetre is the label meant.
const PAPER_TOLERANCE: i32 = 15;
const A4: (f64, f64) = (210.0, 297.0);

// wingdi.h
const DM_ORIENTATION: u32 = 0x1;
const DM_PAPERSIZE: u32 = 0x2;
const DM_PAPERLENGTH: u32 = 0x4;
const DM_PAPERWIDTH: u32 = 0x8;
const DM_SCALE: u32 = 0x10;
const DM_COPIES: u32 = 0x100;
const DM_COLOR: u32 = 0x800;
const DM_DUPLEX: u32 = 0x1000;
const DM_IN_BUFFER: u32 = 8;
const DM_OUT_BUFFER: u32 = 2;
const DMORIENT_PORTRAIT: i16 = 1;
const DMPAPER_USER: i16 = 256;
const DMCOLOR_MONOCHROME: i16 = 1;
const DMDUP_SIMPLEX: i16 = 1;
const DMDUP_VERTICAL: i16 = 2;

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16()
        .filter(|unit| *unit != 0)
        .chain([0])
        .collect()
}

fn last_error(step: &str) -> PrintError {
    // SAFETY: reads this thread's own last error.
    PrintError::Failed(format!("{step} ({})", unsafe { GetLastError() }))
}

// ── The printers ────────────────────────────────────────────────────────────

/// # Safety
/// `text` is null or ends in a zero.
unsafe fn from_wide(text: *const u16) -> String {
    if text.is_null() {
        return String::new();
    }
    let mut length = 0;
    // SAFETY: up to the zero, as the caller promises.
    unsafe {
        while *text.add(length) != 0 {
            length += 1;
        }
        String::from_utf16_lossy(std::slice::from_raw_parts(text, length))
    }
}

fn names() -> Vec<String> {
    let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
    let (mut needed, mut count) = (0, 0);
    // SAFETY: first asks for the size, then fills a buffer of that size, aligned for the
    // structures Windows lays out in it; the names point into the same buffer.
    unsafe {
        EnumPrintersW(flags, null(), 4, null_mut(), 0, &mut needed, &mut count);
        let mut buffer = vec![0u64; (needed as usize).div_ceil(8)];
        let bytes = buffer.as_mut_ptr().cast::<u8>();
        if needed == 0
            || EnumPrintersW(flags, null(), 4, bytes, needed, &mut needed, &mut count) == 0
        {
            return Vec::new();
        }
        std::slice::from_raw_parts(bytes.cast::<PRINTER_INFO_4W>(), count as usize)
            .iter()
            .map(|info| from_wide(info.pPrinterName))
            .filter(|name| !name.is_empty())
            .collect()
    }
}

fn resolution(name: &str) -> u32 {
    let name = wide(name);
    // SAFETY: an information context, closed again; the driver cannot print through it.
    unsafe {
        let context = CreateICW(null(), name.as_ptr(), null(), null());
        if context.is_null() {
            return USUAL_DPI;
        }
        let dpi = GetDeviceCaps(context, LOGPIXELSX as i32);
        DeleteDC(context);
        u32::try_from(dpi)
            .ok()
            .filter(|dpi| (72..=4800).contains(dpi))
            .unwrap_or(USUAL_DPI)
    }
}

/// The names are read each time; the drivers, some of them slow, every few minutes.
pub fn installed() -> Vec<Printer> {
    static KNOWN: Mutex<Option<(Instant, Vec<Printer>)>> = Mutex::new(None);
    let mut known = KNOWN.lock().unwrap();
    let recent = known
        .take()
        .filter(|(read, _)| read.elapsed() < Duration::from_secs(300));
    let (read, before) = recent.unwrap_or_else(|| (Instant::now(), Vec::new()));
    let printers: Vec<Printer> = names()
        .into_iter()
        .map(|name| {
            let dpi = before
                .iter()
                .find(|printer| printer.name == name)
                .map_or_else(|| resolution(&name), |printer| printer.dpi);
            Printer { name, dpi }
        })
        .collect();
    *known = Some((read, printers.clone()));
    printers
}

// ── Printing through the driver ─────────────────────────────────────────────

/// The driver's settings with the paper, sides and colour of this job.
struct Settings(Vec<u64>);

impl Settings {
    fn mode(&mut self) -> *mut DEVMODEW {
        self.0.as_mut_ptr().cast()
    }

    fn of(name: &[u16], options: &PrintOptions) -> Result<Self, PrintError> {
        let mut printer = PRINTER_HANDLE::default();
        // SAFETY: the printer is closed on every way out; the buffer has the size the driver
        // asks for, which includes its own data behind the structure.
        unsafe {
            if OpenPrinterW(name.as_ptr(), &mut printer, null()) == 0 {
                return Err(last_error("OpenPrinter"));
            }
            let size =
                DocumentPropertiesW(null_mut(), printer, name.as_ptr(), null_mut(), null(), 0);
            if size < size_of::<DEVMODEW>() as i32 {
                ClosePrinter(printer);
                return Err(last_error("DocumentProperties"));
            }
            let mut settings = Self(vec![0; (size as usize).div_ceil(8)]);
            let mode = settings.mode();
            let read = DocumentPropertiesW(
                null_mut(),
                printer,
                name.as_ptr(),
                mode,
                null(),
                DM_OUT_BUFFER,
            );
            if read >= 0 {
                settings.choose(name, options);
                // The driver brings what was chosen in line with what it can do.
                let mode = settings.mode();
                DocumentPropertiesW(
                    null_mut(),
                    printer,
                    name.as_ptr(),
                    mode,
                    mode,
                    DM_IN_BUFFER | DM_OUT_BUFFER,
                );
            }
            ClosePrinter(printer);
            if read < 0 {
                Err(last_error("DocumentProperties"))
            } else {
                Ok(settings)
            }
        }
    }

    fn choose(&mut self, name: &[u16], options: &PrintOptions) {
        let (width, height) = options
            .label_size
            .map_or(A4, |size| (size.width, size.height));
        let tenths = |millimetres: f64| (millimetres * 10.0).round() as i32;
        let paper = find_paper(name, tenths(width), tenths(height));
        // SAFETY: the buffer holds a DEVMODEW the driver has filled.
        let mode = unsafe { &mut *self.mode() };
        // SAFETY: the printer's half of the union, this being a printer.
        let page = unsafe { &mut mode.Anonymous1.Anonymous1 };
        page.dmOrientation = DMORIENT_PORTRAIT;
        page.dmPaperSize = paper.unwrap_or(DMPAPER_USER);
        page.dmPaperWidth = tenths(width) as i16;
        page.dmPaperLength = tenths(height) as i16;
        page.dmScale = 100;
        page.dmCopies = 1;
        mode.dmDuplex = if options.duplex {
            DMDUP_VERTICAL
        } else {
            DMDUP_SIMPLEX
        };
        mode.dmFields |= DM_ORIENTATION | DM_PAPERSIZE | DM_SCALE | DM_COPIES | DM_DUPLEX;
        if paper.is_none() {
            mode.dmFields |= DM_PAPERWIDTH | DM_PAPERLENGTH;
        } else {
            mode.dmFields &= !(DM_PAPERWIDTH | DM_PAPERLENGTH);
        }
        if options.grayscale {
            mode.dmColor = DMCOLOR_MONOCHROME;
            mode.dmFields |= DM_COLOR;
        }
    }
}

/// The driver's own paper of this size, in tenths of a millimetre.
fn find_paper(name: &[u16], width: i32, height: i32) -> Option<i16> {
    // SAFETY: both lists have the length the driver just gave.
    let (papers, sizes) = unsafe {
        let ask =
            |what, out: *mut u16| DeviceCapabilitiesW(name.as_ptr(), null(), what, out, null());
        let count = usize::try_from(ask(DC_PAPERS, null_mut())).ok()?;
        let mut papers = vec![0u16; count];
        let mut sizes: Vec<POINT> = vec![zeroed(); count];
        if ask(DC_PAPERS, papers.as_mut_ptr()) != count as i32
            || ask(DC_PAPERSIZE, sizes.as_mut_ptr().cast()) != count as i32
        {
            return None;
        }
        (papers, sizes)
    };
    let distance = |size: &POINT| (size.x - width).abs().max((size.y - height).abs());
    papers
        .into_iter()
        .zip(&sizes)
        .filter(|(_, size)| distance(size) <= PAPER_TOLERANCE)
        .min_by_key(|(_, size)| distance(size))
        .map(|(paper, _)| paper as i16)
}

/// The printer's drawing surface, given back whatever happens.
struct Surface(HDC);

impl Drop for Surface {
    fn drop(&mut self) {
        // SAFETY: created by `print`, used nowhere else.
        unsafe { DeleteDC(self.0) };
    }
}

impl Surface {
    fn cap(&self, index: u32) -> i32 {
        // SAFETY: a live context.
        unsafe { GetDeviceCaps(self.0, index as i32) }
    }

    /// Puts the page on the paper, its corner on the paper's corner.
    fn put(&self, bitmap: &Bitmap, width: i32, height: i32) -> Result<(), PrintError> {
        #[repr(C)]
        struct Picture {
            header: BITMAPINFOHEADER,
            colors: [RGBQUAD; 256],
        }
        let count = match bitmap.depth {
            Depth::Mono => 2,
            Depth::Gray => 256,
            Depth::Color => 0,
        };
        let colors = std::array::from_fn(|index| {
            let level = if count == 2 {
                index.min(1) * 255
            } else {
                index
            } as u8;
            RGBQUAD {
                rgbBlue: level,
                rgbGreen: level,
                rgbRed: level,
                rgbReserved: 0,
            }
        });
        let picture = Picture {
            header: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: bitmap.width as i32,
                // Negative: the rows come from the top.
                biHeight: -(bitmap.height as i32),
                biPlanes: 1,
                biBitCount: bitmap.depth as u16,
                biCompression: BI_RGB,
                biSizeImage: bitmap.data.len() as u32,
                biXPelsPerMeter: 0,
                biYPelsPerMeter: 0,
                biClrUsed: count,
                biClrImportant: 0,
            },
            colors,
        };
        // SAFETY: the picture is a BITMAPINFO with its whole colour table behind it, and the
        // data has the rows the header says.
        let lines = unsafe {
            SetStretchBltMode(self.0, HALFTONE);
            StretchDIBits(
                self.0,
                -self.cap(PHYSICALOFFSETX),
                -self.cap(PHYSICALOFFSETY),
                width,
                height,
                0,
                0,
                bitmap.width as i32,
                bitmap.height as i32,
                bitmap.data.as_ptr().cast::<c_void>(),
                (&raw const picture).cast::<BITMAPINFO>(),
                DIB_RGB_COLORS,
                SRCCOPY,
            )
        };
        if lines <= 0 {
            Err(last_error("StretchDIBits"))
        } else {
            Ok(())
        }
    }

    fn page(
        &self,
        document: &Document,
        index: usize,
        options: &PrintOptions,
    ) -> Result<(), PrintError> {
        let dpi = (
            self.cap(LOGPIXELSX).max(72) as u32,
            self.cap(LOGPIXELSY).max(72) as u32,
        );
        if options.label_size.is_none() {
            let ink = if options.grayscale {
                Ink::Gray
            } else {
                Ink::Color
            };
            let drawn = (dpi.0.min(DOCUMENT_DPI), dpi.1.min(DOCUMENT_DPI));
            let drawing = document.draw(index, drawn, ink)?;
            let (width, height) = drawing.size();
            let full =
                |dots: usize, drawn: u32, dpi: u32| (dots * dpi as usize / drawn as usize) as i32;
            let (width, height) = (full(width, drawn.0, dpi.0), full(height, drawn.1, dpi.1));
            return self.put(&drawing.into_bitmap(), width, height);
        }
        // Dot for dot, never stretched.
        let drawing = document.draw(index, dpi, Ink::Mono)?;
        let drawing = self.fitted(drawing, dpi)?;
        let (width, height) = drawing.size();
        self.put(&drawing.into_bitmap(), width as i32, height as i32)
    }

    /// As the driver holds the label: upright, or turned when it takes it sideways.
    fn fitted(&self, drawing: Drawing, dpi: (u32, u32)) -> Result<Drawing, PrintError> {
        let paper = (
            self.cap(PHYSICALWIDTH) as usize,
            self.cap(PHYSICALHEIGHT) as usize,
        );
        match fit(drawing.size(), paper, dpi) {
            Some(Fit::Upright) => Ok(drawing),
            Some(Fit::Turned) => Ok(drawing.turned()),
            None => {
                let label = drawing.size();
                log(&format!("driver's paper {paper:?}, label {label:?} dots"));
                Err(PrintError::PaperTooSmall)
            }
        }
    }
}

pub fn print(
    printer: &Printer,
    title: &str,
    pdf: Vec<u8>,
    options: &PrintOptions,
) -> Result<(), PrintError> {
    let document = Document::open(pdf)?;
    let name = wide(&printer.name);
    let title = wide(title);
    let mut settings = Settings::of(&name, options)?;
    // SAFETY: the settings live until the context exists; it is given back by `Surface`.
    let surface = Surface(unsafe { CreateDCW(null(), name.as_ptr(), null(), settings.mode()) });
    if surface.0.is_null() {
        return Err(last_error("CreateDC"));
    }
    // SAFETY: all zero is an empty DOCINFOW.
    let mut info: DOCINFOW = unsafe { zeroed() };
    info.cbSize = size_of::<DOCINFOW>() as i32;
    info.lpszDocName = title.as_ptr();

    // A document of its own each time: drivers disagree on copies, and both sides start afresh.
    for _ in 0..options.copies {
        // SAFETY: a document is ended or given up on every way out.
        unsafe {
            if StartDocW(surface.0, &info) <= 0 {
                return Err(last_error("StartDoc"));
            }
            for index in 0..document.pages() {
                let page = if StartPage(surface.0) > 0 {
                    surface.page(&document, index, options)
                } else {
                    Err(last_error("StartPage"))
                };
                if let Err(error) = page {
                    AbortDoc(surface.0);
                    return Err(error);
                }
                if EndPage(surface.0) <= 0 {
                    let error = last_error("EndPage");
                    AbortDoc(surface.0);
                    return Err(error);
                }
            }
            if EndDoc(surface.0) <= 0 {
                return Err(last_error("EndDoc"));
            }
        }
    }
    Ok(())
}

// ── Past the driver ─────────────────────────────────────────────────────────

pub fn send_raw(printer: &Printer, title: &str, data: &[u8]) -> Result<(), PrintError> {
    let name = wide(&printer.name);
    let (mut title, mut raw) = (wide(title), wide("RAW"));
    let info = DOC_INFO_1W {
        pDocName: title.as_mut_ptr(),
        pOutputFile: null_mut(),
        pDatatype: raw.as_mut_ptr(),
    };
    let mut handle = PRINTER_HANDLE::default();
    // SAFETY: the handle is closed on every way out, the names live as long.
    unsafe {
        if OpenPrinterW(name.as_ptr(), &mut handle, null()) == 0 {
            return Err(last_error("OpenPrinter"));
        }
        let result = (|| {
            if StartDocPrinterW(handle, 1, &info) == 0 {
                return Err(last_error("StartDocPrinter"));
            }
            if StartPagePrinter(handle) == 0 {
                return Err(last_error("StartPagePrinter"));
            }
            let mut rest = data;
            while !rest.is_empty() {
                let mut written = 0;
                let length = rest.len() as u32;
                if WritePrinter(handle, rest.as_ptr().cast(), length, &mut written) == 0
                    || written == 0
                {
                    return Err(last_error("WritePrinter"));
                }
                rest = &rest[written as usize..];
            }
            EndPagePrinter(handle);
            if EndDocPrinter(handle) == 0 {
                Err(last_error("EndDocPrinter"))
            } else {
                Ok(())
            }
        })();
        ClosePrinter(handle);
        result
    }
}

pub fn open_page(url: &str) {
    let (verb, url) = (wide("open"), wide(url));
    // SAFETY: both end in a zero; the address is the program's own page.
    unsafe {
        ShellExecuteW(
            null_mut(),
            verb.as_ptr(),
            url.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        );
    }
}
