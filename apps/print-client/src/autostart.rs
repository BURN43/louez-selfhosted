//! Starting with the computer, for this user only: no administrator needed.

use std::path::PathBuf;
use std::{fs, io};

use crate::config::folder;

pub const BACKGROUND_FLAG: &str = "--hintergrund";

/// The program's own copy: the one in the downloads folder may be tidied away.
fn program() -> PathBuf {
    folder().join(if cfg!(windows) {
        "Louez-Druck.exe"
    } else {
        "louez-druck"
    })
}

fn copy_program() -> io::Result<PathBuf> {
    let (running, program) = (std::env::current_exe()?, program());
    if running != program {
        fs::create_dir_all(folder())?;
        fs::copy(running, &program)?;
    }
    Ok(program)
}

pub fn enable() -> io::Result<()> {
    system::enable(&copy_program()?)
}

pub fn disable() -> io::Result<()> {
    system::disable()
}

pub fn is_enabled() -> bool {
    system::is_enabled()
}

/// A newer program replaces the copy that starts with the computer.
pub fn refresh() {
    if is_enabled() {
        let _ = copy_program();
    }
}

#[cfg(windows)]
mod system {
    use std::io;
    use std::path::Path;
    use std::ptr::null_mut;

    use windows_sys::Win32::Foundation::ERROR_FILE_NOT_FOUND;
    use windows_sys::Win32::System::Registry::{
        HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ, RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW,
    };

    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const NAME: &str = "Louez-Druck";

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain([0]).collect()
    }

    fn check(code: u32) -> io::Result<()> {
        if code == 0 {
            Ok(())
        } else {
            Err(io::Error::from_raw_os_error(code as i32))
        }
    }

    pub fn enable(program: &Path) -> io::Result<()> {
        let command = wide(&format!(
            "\"{}\" {}",
            program.display(),
            super::BACKGROUND_FLAG
        ));
        // SAFETY: the value is as long as said, its closing zero included.
        check(unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                wide(RUN).as_ptr(),
                wide(NAME).as_ptr(),
                REG_SZ,
                command.as_ptr().cast(),
                (command.len() * 2) as u32,
            )
        })
    }

    pub fn disable() -> io::Result<()> {
        // SAFETY: both names end in a zero.
        let code = unsafe {
            RegDeleteKeyValueW(HKEY_CURRENT_USER, wide(RUN).as_ptr(), wide(NAME).as_ptr())
        };
        check(if code == ERROR_FILE_NOT_FOUND {
            0
        } else {
            code
        })
    }

    pub fn is_enabled() -> bool {
        // SAFETY: asks only whether the value is there.
        unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                wide(RUN).as_ptr(),
                wide(NAME).as_ptr(),
                RRF_RT_REG_SZ,
                null_mut(),
                null_mut(),
                null_mut(),
            ) == 0
        }
    }
}

#[cfg(not(windows))]
mod system {
    use std::path::{Path, PathBuf};
    use std::{fs, io};

    fn entry() -> PathBuf {
        let home = PathBuf::from(std::env::var_os("HOME").unwrap_or_default());
        home.join(if cfg!(target_os = "macos") {
            "Library/LaunchAgents/louez-druck.plist"
        } else {
            ".config/autostart/louez-druck.desktop"
        })
    }

    fn content(program: &str, flag: &str) -> String {
        if cfg!(target_os = "macos") {
            let program = program.replace('&', "&amp;").replace('<', "&lt;");
            format!(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<plist version=\"1.0\"><dict>\
                 <key>Label</key><string>louez-druck</string><key>RunAtLoad</key><true/>\
                 <key>ProgramArguments</key><array><string>{program}</string>\
                 <string>{flag}</string></array></dict></plist>\n"
            )
        } else {
            format!(
                "[Desktop Entry]\nType=Application\nName=Louez-Druck\nExec=\"{program}\" {flag}\n"
            )
        }
    }

    pub fn enable(program: &Path) -> io::Result<()> {
        let entry = entry();
        fs::create_dir_all(entry.parent().expect("a folder in the home folder"))?;
        fs::write(
            entry,
            content(&program.display().to_string(), super::BACKGROUND_FLAG),
        )
    }

    pub fn disable() -> io::Result<()> {
        match fs::remove_file(entry()) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
            _ => Ok(()),
        }
    }

    pub fn is_enabled() -> bool {
        entry().exists()
    }
}
