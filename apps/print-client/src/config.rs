//! What the program keeps on this computer: the store's address, the key, a short log.

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

const MAX_LOG_BYTES: u64 = 200 * 1024;

#[derive(Clone, Serialize, Deserialize)]
pub struct Config {
    /// `https://store.example`, without a slash at the end.
    pub address: String,
    /// What the store calls this computer.
    pub name: String,
    pub key: String,
}

/// The user's own folder for the program; nobody else on the computer reads it.
pub fn folder() -> PathBuf {
    if let Some(folder) = std::env::var_os("LOUEZ_DRUCK_ORDNER") {
        return folder.into();
    }
    let home = PathBuf::from(std::env::var_os("HOME").unwrap_or_default());
    if cfg!(windows) {
        PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Louez-Druck")
    } else if cfg!(target_os = "macos") {
        home.join("Library/Application Support/Louez-Druck")
    } else {
        home.join(".config/louez-druck")
    }
}

fn options() -> OpenOptions {
    let mut options = OpenOptions::new();
    options.write(true).create(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options
}

fn create_folder() -> io::Result<PathBuf> {
    let folder = folder();
    fs::create_dir_all(&folder)?;
    #[cfg(unix)]
    fs::set_permissions(&folder, std::os::unix::fs::PermissionsExt::from_mode(0o700))?;
    Ok(folder)
}

/// Written whole or not at all: a computer switched off halfway keeps the old file.
pub fn write_private(name: &str, content: &[u8]) -> io::Result<()> {
    let folder = create_folder()?;
    let draft = folder.join(format!("{name}.neu"));
    // Never written into a file that was there, with the rights it had.
    let _ = fs::remove_file(&draft);
    let mut file = options().create_new(true).open(&draft)?;
    file.write_all(content)?;
    file.sync_all()?;
    drop(file);
    fs::rename(draft, folder.join(name))
}

impl Config {
    const FILE: &str = "verbindung.json";

    pub fn load() -> Option<Self> {
        serde_json::from_slice(&fs::read(folder().join(Self::FILE)).ok()?).ok()
    }

    pub fn save(&self) -> io::Result<()> {
        write_private(Self::FILE, &serde_json::to_vec_pretty(self)?)
    }

    pub fn forget() {
        let _ = fs::remove_file(folder().join(Self::FILE));
    }
}

/// "2027-01-02 09:30:05", in UTC.
fn timestamp() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |duration| duration.as_secs());
    let (days, time) = (seconds / 86_400, seconds % 86_400);
    // Days since 1970 to a date: years counted from March, so that a leap day comes last.
    let shifted = days + 719_468;
    let era_day = shifted % 146_097;
    let era_year = (era_day - era_day / 1460 + era_day / 36_524 - era_day / 146_096) / 365;
    let year_day = era_day - (365 * era_year + era_year / 4 - era_year / 100);
    let shifted_month = (5 * year_day + 2) / 153;
    let day = year_day - (153 * shifted_month + 2) / 5 + 1;
    let month = if shifted_month < 10 {
        shifted_month + 3
    } else {
        shifted_month - 9
    };
    let year = era_year + shifted / 146_097 * 400 + u64::from(month <= 2);
    format!(
        "{year}-{month:02}-{day:02} {:02}:{:02}:{:02}",
        time / 3600,
        time / 60 % 60,
        time % 60
    )
}

/// A line in the log. Never the key, a document's name or what it says.
pub fn log(line: &str) {
    let Ok(folder) = create_folder() else { return };
    let path: &Path = &folder.join("protokoll.txt");
    if fs::metadata(path).is_ok_and(|file| file.len() > MAX_LOG_BYTES) {
        let _ = fs::rename(path, folder.join("protokoll-alt.txt"));
    }
    if let Ok(mut file) = options().append(true).open(path) {
        let _ = writeln!(File::by_ref(&mut file), "{} {line}", timestamp());
    }
}
