//! A label from the store's PDF to the printer's dots, and, in the label language,
//! back to a picture: a phone must read the code out of both.

use hayro::vello_cpu::Pixmap;
use labelize::{Language, RenderOptions, render_png};
use louez_print::printers::labels_in_tspl;
use louez_print::render::{Bitmap, Depth, Document, Ink};
use louez_print::store::LabelSize;

struct Fixture {
    pdf: &'static [u8],
    size: LabelSize,
    dpi: u32,
}

/// Made by apps/web lib/pdf/print-documents.tsx, two labels each.
const FIXTURES: [Fixture; 3] = [
    Fixture {
        pdf: include_bytes!("fixtures/label-62x29-203.pdf"),
        size: LabelSize {
            width: 62.0,
            height: 29.0,
        },
        dpi: 203,
    },
    Fixture {
        pdf: include_bytes!("fixtures/label-57x32-300.pdf"),
        size: LabelSize {
            width: 57.0,
            height: 32.0,
        },
        dpi: 300,
    },
    Fixture {
        pdf: include_bytes!("fixtures/label-100x150-203.pdf"),
        size: LabelSize {
            width: 100.0,
            height: 150.0,
        },
        dpi: 203,
    },
];

fn is_black(bitmap: &Bitmap, x: usize, y: usize) -> bool {
    bitmap.data[y * bitmap.stride() + x / 8] & (0x80 >> (x % 8)) == 0
}

/// What the QR code says, and how many modules it is wide.
fn read_code(width: usize, height: usize, black: impl Fn(usize, usize) -> bool) -> (String, usize) {
    let mut image = rqrr::PreparedImage::prepare_from_bitmap(width, height, black);
    let grids = image.detect_grids();
    assert_eq!(grids.len(), 1, "one code on a label");
    let (meta, content) = grids[0].decode().expect("a code a phone reads");
    (content, meta.version.0 * 4 + 17)
}

fn bitmaps(fixture: &Fixture) -> Vec<Bitmap> {
    let document = Document::open(fixture.pdf.to_vec()).unwrap();
    (0..document.pages())
        .map(|page| {
            document
                .draw(page, (fixture.dpi, fixture.dpi), Ink::Mono)
                .unwrap()
                .into_bitmap()
        })
        .collect()
}

#[test]
fn a_label_is_drawn_dot_for_dot_and_its_code_reads() {
    for fixture in FIXTURES {
        let bitmaps = bitmaps(&fixture);
        assert_eq!(bitmaps.len(), 2);
        for (index, bitmap) in bitmaps.iter().enumerate() {
            let dots = |millimetres: f64| (millimetres * f64::from(fixture.dpi) / 25.4) as usize;
            assert_eq!(
                (bitmap.width, bitmap.height, bitmap.depth),
                (
                    dots(fixture.size.width),
                    dots(fixture.size.height),
                    Depth::Mono
                )
            );
            let black = |x, y| is_black(bitmap, x, y);
            let (content, modules) = read_code(bitmap.width, bitmap.height, black);
            assert_eq!(
                content,
                format!("https://store.example/u/ANH-000{}", index + 1)
            );

            // The code's upper edge begins with a finder, 7 modules of black.
            let (top, left) = (0..bitmap.height)
                .find_map(|y| (0..bitmap.width).find(|x| black(*x, y)).map(|x| (y, x)))
                .unwrap();
            let finder = (left..).take_while(|x| black(*x, top)).count();
            assert_eq!(finder % 7, 0, "modules of whole dots");
            let module = finder / 7;
            for y in 0..modules * module {
                for x in 0..modules * module {
                    let corner = (left + x / module * module, top + y / module * module);
                    assert_eq!(
                        black(left + x, top + y),
                        black(corner.0, corner.1),
                        "every dot of a module is as its first"
                    );
                }
            }
        }
    }
}

#[test]
fn the_label_language_gives_the_same_dots() {
    for fixture in FIXTURES {
        let bitmap = &bitmaps(&fixture)[0];
        let job = labels_in_tspl(fixture.pdf.to_vec(), fixture.dpi, fixture.size, 2).unwrap();
        let LabelSize { width, height } = fixture.size;
        assert!(job.starts_with(format!("SIZE {width} mm,{height} mm\r\n").as_bytes()));
        assert!(job.ends_with(b"\r\nPRINT 1,2\r\n"));

        let options = RenderOptions {
            language: Some(Language::Tspl),
            dpmm: (f64::from(fixture.dpi) / 25.4).round() as i32,
            antialias: false,
            ..RenderOptions::default()
        };
        let printed = render_png(&job, options).unwrap();
        let printed = Pixmap::from_png(std::io::Cursor::new(printed.bytes)).unwrap();
        let black = |x: usize, y: usize| printed.sample(x as u16, y as u16).r < 128;
        let (width, height) = (printed.width().into(), printed.height().into());
        assert!(width >= bitmap.width && height >= bitmap.height);
        for y in 0..bitmap.height {
            for x in 0..bitmap.width {
                assert_eq!(black(x, y), is_black(bitmap, x, y), "dot {x},{y}");
            }
        }
        assert_eq!(
            read_code(width, height, black).0,
            "https://store.example/u/ANH-0001"
        );
    }
}

#[test]
fn what_is_no_document_is_refused() {
    assert!(Document::open(b"%PDF-1.7 and nothing else".to_vec()).is_err());
}
