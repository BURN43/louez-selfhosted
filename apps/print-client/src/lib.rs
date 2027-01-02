//! Prints what a Louez store sends, on the printers of this computer.
//!
//! The program asks the store over HTTPS whether there is something to print;
//! nothing reaches into the computer. The store sends finished PDFs and the name
//! of an installed printer: no command, no path, nothing to run.

pub mod autostart;
pub mod config;
pub mod printers;
pub mod render;
pub mod setup;
pub mod store;
pub mod tspl;
pub mod worker;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
