//! Asks the store every few seconds, and prints what it has.

use std::sync::Mutex;
use std::thread::sleep;
use std::time::Duration;

use crate::config::{Config, log};
use crate::printers::{self, Printer};
use crate::store::{self, Done, Refusal};

const PAUSE: Duration = Duration::from_secs(3);
/// After failures the pauses grow up to this.
const LONGEST_PAUSE: Duration = Duration::from_secs(30);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Contact {
    NotYet,
    Fine,
    Lost,
    /// The store has blocked the key: it is gone, and a new code is needed.
    Blocked,
}

/// What the page shows and changes.
pub struct State {
    pub config: Option<Config>,
    pub contact: Contact,
    pub printers: Vec<Printer>,
}

impl State {
    pub fn load() -> Self {
        Self {
            config: Config::load(),
            contact: Contact::NotYet,
            printers: Vec::new(),
        }
    }
}

/// One visit to the store, and the job it gave, printed. None: nothing to print.
fn work(config: &Config, installed: &[Printer], done: &mut Option<Done>) -> Result<bool, Refusal> {
    let job = store::visit(config, installed, done.as_ref())?;
    *done = None;
    let Some(job) = job else { return Ok(false) };
    let result = printers::print(&job, installed);
    let outcome = match &result {
        Ok(()) => "ok".into(),
        Err(error) => error.to_string(),
    };
    log(&format!("{} {}: {outcome}", job.id, job.printer));
    *done = Some(Done {
        id: job.id,
        error: result.err().map(|error| error.to_string()),
    });
    Ok(true)
}

/// For ever, in the background.
pub fn run(state: &Mutex<State>) {
    let mut done = None;
    let mut pause = PAUSE;
    loop {
        let config = state.lock().unwrap().config.clone();
        let Some(config) = config else {
            done = None;
            sleep(Duration::from_secs(1));
            continue;
        };
        let installed = printers::installed();
        let result = work(&config, &installed, &mut done);

        let mut state = state.lock().unwrap();
        state.printers = installed;
        // Connected anew in the meantime: this answer was for the key before.
        if state
            .config
            .as_ref()
            .is_none_or(|current| current.key != config.key)
        {
            continue;
        }
        let contact = match &result {
            Ok(_) => Contact::Fine,
            Err(Refusal::Blocked) => Contact::Blocked,
            Err(_) => Contact::Lost,
        };
        if contact != state.contact {
            match &result {
                Err(Refusal::Unreachable(reason)) => log(&format!("store unreachable: {reason}")),
                _ => log(&format!("store: {contact:?}")),
            }
            state.contact = contact;
        }
        if contact == Contact::Blocked {
            Config::forget();
            state.config = None;
        }
        drop(state);

        pause = match result {
            // How it went is told at once, and the next job may be waiting.
            Ok(true) => continue,
            Ok(false) => PAUSE,
            Err(_) => (pause * 2).min(LONGEST_PAUSE),
        };
        sleep(pause);
    }
}

/// Everything that waits, one after the other, then the end.
pub fn once() -> Result<String, String> {
    let config = Config::load().ok_or("nicht verbunden / not connected")?;
    let installed = printers::installed();
    let (mut done, mut errors, mut count) = (None::<Done>, Vec::new(), 0);
    while work(&config, &installed, &mut done).map_err(|refusal| format!("{refusal:?}"))? {
        count += 1;
        errors.extend(done.as_ref().and_then(|done| done.error.clone()));
    }
    if errors.is_empty() {
        Ok(format!("gedruckt / printed: {count}"))
    } else {
        Err(errors.join("\n"))
    }
}
