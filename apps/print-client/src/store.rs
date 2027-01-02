//! Talking to the store: connecting once, then asking for jobs.

use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde::{Deserialize, Serialize};
use ureq::tls::{RootCerts, TlsConfig};

use crate::VERSION;
use crate::config::Config;
use crate::printers::Printer;

/// A job's PDF is 8 MB at most, a third more as text.
const MAX_ANSWER_BYTES: u64 = 12 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum Refusal {
    /// The store does not know the key any more.
    Blocked,
    CodeInvalid,
    TooManyAttempts,
    /// Neither https nor this computer itself.
    Insecure,
    /// No answer, or none a store gives.
    Unreachable(String),
}

#[derive(Clone, Copy, Debug, Deserialize)]
pub struct LabelSize {
    pub width: f64,
    pub height: f64,
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Driver,
    Tspl,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintOptions {
    pub copies: u32,
    pub duplex: bool,
    pub grayscale: bool,
    /// Millimetres; none is A4.
    pub label_size: Option<LabelSize>,
    pub mode: Mode,
}

#[derive(Deserialize)]
pub struct Job {
    pub id: String,
    pub printer: String,
    pub title: String,
    pub options: PrintOptions,
    /// Base64.
    pdf: String,
}

impl Job {
    pub fn pdf(&self) -> Option<Vec<u8>> {
        let pdf = STANDARD.decode(&self.pdf).ok()?;
        pdf.starts_with(b"%PDF-").then_some(pdf)
    }
}

/// How a job went, told to the store until it has heard it.
#[derive(Clone, Serialize)]
pub struct Done {
    pub id: String,
    pub error: Option<String>,
}

#[derive(Serialize)]
struct Visit<'a> {
    printers: &'a [Printer],
    done: Option<&'a Done>,
}

#[derive(Deserialize)]
struct Answer {
    job: Option<Job>,
}

fn is_this_computer(host: &str) -> bool {
    let name = host.rsplit_once(':').map_or(host, |(name, _)| name);
    matches!(name, "localhost" | "127.0.0.1")
}

/// The address as typed or pasted, to the store's origin. Only https, but for a
/// store on this very computer.
pub fn origin(typed: &str) -> Result<String, Refusal> {
    let typed = typed.trim();
    let (scheme, rest) = typed.split_once("://").unwrap_or(("https", typed));
    let host = rest.split(['/', '?', '#']).next().unwrap_or_default();
    let is_host = !host.is_empty()
        && host
            .chars()
            .all(|char| char.is_ascii_alphanumeric() || ".-:".contains(char));
    if !is_host {
        return Err(Refusal::Unreachable("address".into()));
    }
    match scheme.to_ascii_lowercase().as_str() {
        "https" => Ok(format!("https://{host}")),
        "http" if is_this_computer(host) => Ok(format!("http://{host}")),
        _ => Err(Refusal::Insecure),
    }
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(60)))
        // The key goes to the address entered and to no other.
        .max_redirects(0)
        .http_status_as_error(false)
        // The computer's own certificates: virus scanners and offices add theirs.
        .tls_config(
            TlsConfig::builder()
                .root_certs(RootCerts::PlatformVerifier)
                .build(),
        )
        .user_agent(format!("louez-print/{VERSION}"))
        .build()
        .into()
}

fn post<T: for<'de> Deserialize<'de>>(
    address: &str,
    path: &str,
    key: Option<&str>,
    body: &impl Serialize,
) -> Result<T, Refusal> {
    let unreachable = |error: ureq::Error| Refusal::Unreachable(error.to_string());
    let mut request = agent().post(format!("{address}{path}"));
    if let Some(key) = key {
        request = request.header("Authorization", format!("Bearer {key}"));
    }
    let mut response = request.send_json(body).map_err(unreachable)?;
    match response.status().as_u16() {
        200 => response
            .body_mut()
            .with_config()
            .limit(MAX_ANSWER_BYTES)
            .read_json()
            .map_err(unreachable),
        401 => Err(Refusal::Blocked),
        403 => Err(Refusal::CodeInvalid),
        429 => Err(Refusal::TooManyAttempts),
        status => Err(Refusal::Unreachable(format!("HTTP {status}"))),
    }
}

/// Trades the code shown in the store's settings for this computer's key.
pub fn connect(address: &str, code: &str) -> Result<Config, Refusal> {
    #[derive(Serialize)]
    struct Code<'a> {
        code: &'a str,
    }
    #[derive(Deserialize)]
    struct Connected {
        key: String,
        name: String,
    }
    let address = origin(address)?;
    let Connected { key, name } = post(&address, "/api/print/pair", None, &Code { code })?;
    Ok(Config { address, name, key })
}

/// Names the printers, says how the last job went, and takes the next one.
pub fn visit(
    config: &Config,
    printers: &[Printer],
    done: Option<&Done>,
) -> Result<Option<Job>, Refusal> {
    let answer: Answer = post(
        &config.address,
        "/api/print/poll",
        Some(&config.key),
        &Visit { printers, done },
    )?;
    Ok(answer.job)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_address_is_an_https_origin() {
        let ok = |typed: &str| origin(typed).unwrap();
        assert_eq!(
            ok(" https://store.example/dashboard?x "),
            "https://store.example"
        );
        assert_eq!(ok("store.example"), "https://store.example");
        assert_eq!(ok("http://localhost:3000/"), "http://localhost:3000");
        assert_eq!(origin("http://store.example"), Err(Refusal::Insecure));
        assert_eq!(
            origin("http://localhost.evil.example"),
            Err(Refusal::Insecure)
        );
        assert!(origin("file:///etc/passwd").is_err());
        assert!(origin("https://user@store.example").is_err());
        assert!(origin("").is_err());
    }
}
