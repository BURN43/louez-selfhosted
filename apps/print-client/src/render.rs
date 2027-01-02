//! A PDF to the dots of a printer. The same code on every system, so that what
//! the tests see is what Windows prints.

use std::panic::{AssertUnwindSafe, catch_unwind};

use hayro::hayro_interpret::InterpreterSettings;
use hayro::hayro_syntax::Pdf;
use hayro::vello_cpu::color::palette::css::WHITE;
use hayro::{PixmapSettings, RenderCache, RenderSettings};

use crate::printers::PrintError;

/// How many bits a dot takes: black or white, grey, or colour.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Depth {
    Mono = 1,
    Gray = 8,
    Color = 24,
}

/// Rows from the top, each filled up to 4 bytes, as Windows takes them. Mono: 0 is
/// black. Colour: blue, green, red.
#[derive(Debug)]
pub struct Bitmap {
    pub width: usize,
    pub height: usize,
    pub depth: Depth,
    pub data: Vec<u8>,
}

impl Bitmap {
    pub fn stride(&self) -> usize {
        (self.width * self.depth as usize).div_ceil(32) * 4
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ink {
    /// A label: every dot black or white, nothing between.
    Mono,
    Gray,
    Color,
}

pub struct Document(Pdf);

/// A page as drawn: red, green, blue, opaque.
pub struct Drawing {
    width: usize,
    height: usize,
    rgba: Vec<u8>,
    ink: Ink,
}

impl Document {
    pub fn open(pdf: Vec<u8>) -> Result<Self, PrintError> {
        // The store made the PDF; should it still be broken, the program goes on.
        let pdf = catch_unwind(|| Pdf::new(pdf).ok())
            .ok()
            .flatten()
            .filter(|pdf| !pdf.pages().is_empty())
            .ok_or(PrintError::InvalidDocument)?;
        Ok(Self(pdf))
    }

    pub fn pages(&self) -> usize {
        self.0.pages().len()
    }

    /// A page at this many dots per inch, each way.
    pub fn draw(&self, page: usize, (x, y): (u32, u32), ink: Ink) -> Result<Drawing, PrintError> {
        let draw = || {
            let page = &self.0.pages()[page];
            let (width, height) = page.render_dimensions();
            // Whole dots: a hair less than a dot is a dot, not none.
            let scale = |points: f32, dpi: u32| (points * dpi as f32 / 72.0).round() / points;
            let pixmap = hayro::render(
                page,
                &RenderCache::new(),
                &InterpreterSettings::default(),
                &RenderSettings {
                    aliasing_threshold: (ink == Ink::Mono).then_some(127),
                    ..RenderSettings::default()
                },
                &PixmapSettings {
                    x_scale: scale(width, x) + 1e-5,
                    y_scale: scale(height, y) + 1e-5,
                    bg_color: WHITE,
                },
            );
            Drawing {
                width: pixmap.width().into(),
                height: pixmap.height().into(),
                rgba: pixmap.data_as_u8_slice().to_vec(),
                ink,
            }
        };
        catch_unwind(AssertUnwindSafe(draw)).map_err(|_| PrintError::InvalidDocument)
    }
}

impl Drawing {
    pub fn size(&self) -> (usize, usize) {
        (self.width, self.height)
    }

    /// Turned a quarter, for a printer that takes its labels sideways.
    pub fn turned(self) -> Self {
        let Self { width, height, .. } = self;
        let mut rgba = Vec::with_capacity(self.rgba.len());
        for y in 0..width {
            for x in 0..height {
                let from = ((height - 1 - x) * width + y) * 4;
                rgba.extend_from_slice(&self.rgba[from..from + 4]);
            }
        }
        Self {
            width: height,
            height: width,
            rgba,
            ink: self.ink,
        }
    }

    /// As few bits as the page needs: a page without colour goes as grey.
    pub fn into_bitmap(self) -> Bitmap {
        let dots = || self.rgba.as_chunks::<4>().0.iter();
        let depth = match self.ink {
            Ink::Mono => Depth::Mono,
            Ink::Color if dots().any(|dot| dot[0] != dot[1] || dot[1] != dot[2]) => Depth::Color,
            _ => Depth::Gray,
        };
        let mut bitmap = Bitmap {
            width: self.width,
            height: self.height,
            depth,
            data: Vec::new(),
        };
        let stride = bitmap.stride();
        bitmap.data = vec![0; stride * self.height];
        let luma = |dot: &[u8]| {
            ((u32::from(dot[0]) * 299 + u32::from(dot[1]) * 587 + u32::from(dot[2]) * 114) / 1000)
                as u8
        };
        for (row, from) in bitmap
            .data
            .chunks_exact_mut(stride)
            .zip(self.rgba.chunks_exact(self.width * 4))
        {
            // Past the last dot, white.
            row.fill(0xff);
            for (x, dot) in from.as_chunks::<4>().0.iter().enumerate() {
                match depth {
                    Depth::Mono if luma(dot) < 128 => row[x / 8] &= !(0x80 >> (x % 8)),
                    Depth::Mono => {}
                    Depth::Gray => row[x] = luma(dot),
                    Depth::Color => {
                        row[x * 3..x * 3 + 3].copy_from_slice(&[dot[2], dot[1], dot[0]])
                    }
                }
            }
        }
        bitmap
    }
}
