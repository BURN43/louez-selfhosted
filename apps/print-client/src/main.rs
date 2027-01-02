// No console window behind the program.
#![windows_subsystem = "windows"]

use std::process::ExitCode;
use std::sync::{Arc, Mutex};
use std::thread;

use louez_print::{autostart, config, printers, setup, worker};

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let has = |flag: &str| args.iter().any(|arg| arg == flag);

    // Prints what waits, then ends: for a test.
    if has("--einmal") {
        return match worker::once() {
            Ok(outcome) => {
                println!("{outcome}");
                ExitCode::SUCCESS
            }
            Err(error) => {
                eprintln!("{error}");
                ExitCode::FAILURE
            }
        };
    }

    // Started at login, it stays in the background; opened by hand, it shows its page.
    let in_background = has(autostart::BACKGROUND_FLAG);
    if let Some(running) = setup::running_instance() {
        if in_background || running.is_current() {
            if !in_background {
                printers::open_page(&running.url());
            }
            return ExitCode::SUCCESS;
        }
        // A newer program takes over from the one that runs.
        running.quit();
    }

    let state = Arc::new(Mutex::new(worker::State::load()));
    let page = match setup::Page::open(state.clone()) {
        Ok(page) => page,
        Err(error) => {
            config::log(&format!("start: {error}"));
            return ExitCode::FAILURE;
        }
    };
    autostart::refresh();
    thread::spawn(move || worker::run(&state));
    if !in_background {
        printers::open_page(&page.url());
    }
    page.serve();
    ExitCode::SUCCESS
}
