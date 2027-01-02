//! The printers installed on this computer, and printing on one of them.

use serde::Serialize;

use crate::store::{Job, Mode};

#[cfg(not(windows))]
mod cups;
#[cfg(windows)]
mod windows;

#[cfg(not(windows))]
use cups as system;
#[cfg(windows)]
use windows as system;

pub use system::open_page;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Printer {
    pub name: String,
    /// Dots per inch, so that the store draws a label on whole dots.
    pub dpi: u32,
}

#[derive(Debug, PartialEq, Eq)]
pub enum PrintError {
    PrinterMissing,
    InvalidDocument,
    /// The driver is set to a smaller paper than the label.
    PaperTooSmall,
    Failed(String),
}

impl std::fmt::Display for PrintError {
    /// What the store knows how to translate; the system's own words after a colon.
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::PrinterMissing => write!(formatter, "printer_missing"),
            Self::InvalidDocument => write!(formatter, "invalid_document"),
            Self::PaperTooSmall => write!(formatter, "paper_too_small"),
            Self::Failed(detail) if detail.is_empty() => write!(formatter, "print_failed"),
            Self::Failed(detail) => write!(formatter, "print_failed: {detail}"),
        }
    }
}

pub fn installed() -> Vec<Printer> {
    system::installed()
}

/// Hands the job to the printer's queue: without a dialog, in its real size. The
/// printer's name only picks one of the installed ones.
pub fn print(job: &Job, installed: &[Printer]) -> Result<(), PrintError> {
    let printer = installed
        .iter()
        .find(|printer| printer.name == job.printer)
        .ok_or(PrintError::PrinterMissing)?;
    let pdf = job.pdf().ok_or(PrintError::InvalidDocument)?;
    match (job.options.mode, job.options.label_size) {
        (Mode::Tspl, Some(size)) => {
            let labels = labels_in_tspl(pdf, printer.dpi, size, job.options.copies)?;
            system::send_raw(printer, &job.title, &labels)
        }
        _ => system::print(printer, &job.title, pdf, &job.options),
    }
}

pub fn labels_in_tspl(
    pdf: Vec<u8>,
    dpi: u32,
    size: crate::store::LabelSize,
    copies: u32,
) -> Result<Vec<u8>, PrintError> {
    use crate::render::{Document, Ink};
    let document = Document::open(pdf)?;
    let mut labels = Vec::new();
    for page in 0..document.pages() {
        let bitmap = document.draw(page, (dpi, dpi), Ink::Mono)?.into_bitmap();
        labels.extend(crate::tspl::label(&bitmap, size, copies));
    }
    Ok(labels)
}

#[derive(Debug, PartialEq, Eq)]
pub enum Fit {
    Upright,
    Turned,
}

/// How a label goes on the driver's paper, in dots; not at all on a smaller one. Two
/// millimetres are let pass: drivers round, and a label has an empty edge.
pub fn fit(label: (usize, usize), paper: (usize, usize), dpi: (u32, u32)) -> Option<Fit> {
    let slack = |dpi: u32| dpi as usize * 2 * 10 / 254;
    let holds = |width, height| width <= paper.0 + slack(dpi.0) && height <= paper.1 + slack(dpi.1);
    if holds(label.0, label.1) {
        Some(Fit::Upright)
    } else if holds(label.1, label.0) {
        Some(Fit::Turned)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_label_goes_upright_or_turned_and_never_cut() {
        let dpi = (203, 203);
        let label = (495, 231);
        assert_eq!(fit(label, (495, 231), dpi), Some(Fit::Upright));
        assert_eq!(fit(label, (483, 240), dpi), Some(Fit::Upright));
        assert_eq!(fit(label, (231, 495), dpi), Some(Fit::Turned));
        assert_eq!(fit(label, (400, 231), dpi), None);
    }
}
