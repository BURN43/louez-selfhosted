//! macOS and Linux: CUPS prints PDFs itself.

use std::io::Write;
use std::process::{Command, Stdio};

use super::{PrintError, Printer};
use crate::store::PrintOptions;

/// Most label printers; CUPS has no short way to ask.
const USUAL_DPI: u32 = 203;

pub fn installed() -> Vec<Printer> {
    let Ok(answer) = Command::new("lpstat").arg("-e").output() else {
        return Vec::new();
    };
    String::from_utf8_lossy(&answer.stdout)
        .lines()
        .filter(|name| !name.is_empty() && !name.starts_with('-'))
        .map(|name| Printer {
            name: name.into(),
            dpi: USUAL_DPI,
        })
        .collect()
}

/// The document goes in through a pipe: it never lies on the disk.
fn lp(args: &[String], document: &[u8]) -> Result<(), PrintError> {
    let failed = |error: std::io::Error| PrintError::Failed(error.to_string());
    let mut lp = Command::new("lp")
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    lp.stdin
        .take()
        .expect("a pipe was asked for")
        .write_all(document)
        .map_err(failed)?;
    let end = lp.wait_with_output().map_err(failed)?;
    if end.status.success() {
        return Ok(());
    }
    let words = String::from_utf8_lossy(&end.stderr);
    Err(PrintError::Failed(words.trim().into()))
}

fn named(printer: &Printer, title: &str) -> Vec<String> {
    vec!["-d".into(), printer.name.clone(), "-t".into(), title.into()]
}

pub fn print(
    printer: &Printer,
    title: &str,
    pdf: Vec<u8>,
    options: &PrintOptions,
) -> Result<(), PrintError> {
    let media = options
        .label_size
        .map_or("iso_a4_210x297mm".into(), |size| {
            format!("Custom.{}x{}mm", size.width, size.height)
        });
    let sides = if options.duplex {
        "two-sided-long-edge"
    } else {
        "one-sided"
    };
    let mut args = named(printer, title);
    args.extend(["-n".into(), options.copies.to_string()]);
    let mut set = |option: &str| args.extend(["-o".into(), option.into()]);
    set(&format!("media={media}"));
    set("print-scaling=none");
    set(&format!("sides={sides}"));
    if options.grayscale {
        set("print-color-mode=monochrome");
    }
    lp(&args, &pdf)
}

pub fn send_raw(printer: &Printer, title: &str, data: &[u8]) -> Result<(), PrintError> {
    let mut args = named(printer, title);
    args.extend(["-o".into(), "raw".into()]);
    lp(&args, data)
}

pub fn open_page(url: &str) {
    let opener = if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    let _ = Command::new(opener)
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}
