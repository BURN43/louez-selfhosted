//! A label in TSPL, the language of most label printers, sent past the driver:
//! no scaling, no margin, one dot of the picture for one dot of the printer.

use crate::render::{Bitmap, Depth};
use crate::store::LabelSize;

/// The gap between labels and the darkness stay as the printer has them set.
pub fn label(bitmap: &Bitmap, size: LabelSize, copies: u32) -> Vec<u8> {
    debug_assert_eq!(bitmap.depth, Depth::Mono);
    let row_bytes = bitmap.width.div_ceil(8);
    let mut job = format!(
        "SIZE {} mm,{} mm\r\nCLS\r\nBITMAP 0,0,{row_bytes},{},0,",
        size.width, size.height, bitmap.height
    )
    .into_bytes();
    // TSPL prints the zeros, as the bitmap has them.
    for row in bitmap.data.chunks_exact(bitmap.stride()) {
        job.extend_from_slice(&row[..row_bytes]);
    }
    job.extend_from_slice(format!("\r\nPRINT 1,{copies}\r\n").as_bytes());
    job
}
