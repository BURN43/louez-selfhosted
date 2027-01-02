//! The program's page, in the browser of this computer: connect, start with the
//! computer, disconnect. It answers on 127.0.0.1 only, under an address nobody can
//! guess, so that neither another program nor a web page reaches it.

use std::collections::HashMap;
use std::fs;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::config::{self, Config, log};
use crate::store::{self, Refusal};
use crate::worker::{Contact, State};
use crate::{VERSION, autostart};

const RUNNING_FILE: &str = "laeuft.json";
const MAX_REQUEST_BYTES: u64 = 16 * 1024;
const PATIENCE: Duration = Duration::from_secs(5);

/// How a second start finds the program that runs.
#[derive(Clone, Serialize, Deserialize)]
pub struct Running {
    port: u16,
    secret: String,
    version: String,
}

impl Running {
    pub fn url(&self) -> String {
        format!("http://127.0.0.1:{}/{}/", self.port, self.secret)
    }

    pub fn is_current(&self) -> bool {
        self.version == VERSION
    }

    fn ask(&self, method: &str, action: &str) -> io::Result<String> {
        let address = (Ipv4Addr::LOCALHOST, self.port).into();
        let mut stream = TcpStream::connect_timeout(&address, PATIENCE)?;
        stream.set_read_timeout(Some(PATIENCE))?;
        write!(
            stream,
            "{method} /{}/{action} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Length: 0\r\n\r\n",
            self.secret, self.port
        )?;
        let mut answer = String::new();
        stream.read_to_string(&mut answer)?;
        Ok(answer)
    }

    pub fn quit(&self) {
        let _ = self.ask("POST", "quit");
        // Until it has let go of its file, for the copy that follows.
        std::thread::sleep(Duration::from_millis(500));
    }
}

/// The program that already runs for this user, if it answers.
pub fn running_instance() -> Option<Running> {
    let file = fs::read(config::folder().join(RUNNING_FILE)).ok()?;
    let running: Running = serde_json::from_slice(&file).ok()?;
    let answer = running.ask("GET", "ping").ok()?;
    answer.ends_with("louez-druck").then_some(running)
}

pub struct Page {
    listener: TcpListener,
    running: Running,
    state: Arc<Mutex<State>>,
}

struct Request {
    method: String,
    action: String,
    german: bool,
    form: HashMap<String, String>,
}

enum Reply {
    Html(String),
    Text(&'static str),
    /// Back to the page, so that a reload sends nothing again.
    Home,
    NotFound,
}

impl Page {
    pub fn open(state: Arc<Mutex<State>>) -> io::Result<Self> {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
        let mut random = [0u8; 24];
        getrandom::fill(&mut random).map_err(|error| io::Error::other(error.to_string()))?;
        let running = Running {
            port: listener.local_addr()?.port(),
            secret: random.iter().map(|byte| format!("{byte:02x}")).collect(),
            version: VERSION.into(),
        };
        config::write_private(RUNNING_FILE, &serde_json::to_vec(&running)?)?;
        Ok(Self {
            listener,
            running,
            state,
        })
    }

    pub fn url(&self) -> String {
        self.running.url()
    }

    /// Until the user ends the program.
    pub fn serve(&self) {
        for stream in self.listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let _ = stream.set_read_timeout(Some(PATIENCE));
            let _ = stream.set_write_timeout(Some(PATIENCE));
            let request = self.read(&stream);
            let quits = request
                .as_ref()
                .is_some_and(|request| request.method == "POST" && request.action == "quit");
            let reply = request.map_or(Reply::NotFound, |request| self.answer(&request));
            let _ = self.send(&mut stream, reply);
            if quits {
                let _ = fs::remove_file(config::folder().join(RUNNING_FILE));
                return;
            }
        }
    }

    /// The request, when it is for this very page.
    fn read(&self, stream: &TcpStream) -> Option<Request> {
        let mut reader = BufReader::new(stream.take(MAX_REQUEST_BYTES));
        let mut line = String::new();
        reader.read_line(&mut line).ok()?;
        let mut words = line.split(' ');
        let (method, path) = (words.next()?.to_owned(), words.next()?.to_owned());
        let mut headers = HashMap::new();
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).ok()?;
            let Some((name, value)) = line.trim_end().split_once(':') else {
                break;
            };
            headers.insert(name.to_ascii_lowercase(), value.trim().to_owned());
        }
        // A web page that points a name of its own at this computer does not get in.
        let host = format!("127.0.0.1:{}", self.running.port);
        let (secret, action) = path.strip_prefix('/')?.split_once('/')?;
        if headers.get("host")? != &host || secret != self.running.secret {
            return None;
        }
        let length = headers
            .get("content-length")
            .and_then(|length| length.parse().ok());
        let mut body = vec![0; length.unwrap_or(0usize).min(MAX_REQUEST_BYTES as usize)];
        reader.read_exact(&mut body).ok()?;
        let form = String::from_utf8_lossy(&body)
            .split('&')
            .filter_map(|field| field.split_once('='))
            .map(|(name, value)| (name.to_owned(), decode(value)))
            .collect();
        let german = headers.get("accept-language").is_none_or(|languages| {
            languages
                .trim_start()
                .to_ascii_lowercase()
                .starts_with("de")
        });
        Some(Request {
            method,
            action: action.to_owned(),
            german,
            form,
        })
    }

    fn answer(&self, request: &Request) -> Reply {
        let text = Text {
            german: request.german,
        };
        match (request.method.as_str(), request.action.as_str()) {
            ("GET", "") => Reply::Html(self.html(text, None)),
            ("GET", "ping") => Reply::Text("louez-druck"),
            ("POST", "connect") => {
                let field = |name| request.form.get(name).map_or("", String::as_str);
                match connect(&self.state, field("address"), field("code")) {
                    Ok(()) => Reply::Home,
                    Err(refusal) => {
                        Reply::Html(self.html(text, Some((&refusal, field("address")))))
                    }
                }
            }
            ("POST", "disconnect") => {
                Config::forget();
                let mut state = self.state.lock().unwrap();
                state.config = None;
                state.contact = Contact::NotYet;
                Reply::Home
            }
            ("POST", action @ ("autostart" | "manual")) => {
                let change = if action == "autostart" {
                    autostart::enable()
                } else {
                    autostart::disable()
                };
                if let Err(error) = change {
                    log(&format!("autostart: {error}"));
                }
                Reply::Home
            }
            ("POST", "quit") => Reply::Html(frame(text, &format!("<p>{}</p>", text.ended()))),
            _ => Reply::NotFound,
        }
    }

    fn send(&self, stream: &mut TcpStream, reply: Reply) -> io::Result<()> {
        let (status, kind, body) = match &reply {
            Reply::Html(html) => ("200 OK", "text/html", html.as_str()),
            Reply::Text(text) => ("200 OK", "text/plain", *text),
            Reply::Home => ("303 See Other", "text/plain", ""),
            Reply::NotFound => ("404 Not Found", "text/plain", ""),
        };
        write!(
            stream,
            "HTTP/1.1 {status}\r\nContent-Type: {kind}; charset=utf-8\r\nContent-Length: {}\r\n\
             Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n\
             X-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; \
             style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'\r\n\
             Connection: close\r\n",
            body.len()
        )?;
        if matches!(reply, Reply::Home) {
            write!(stream, "Location: /{}/\r\n", self.running.secret)?;
        }
        write!(stream, "\r\n{body}")
    }

    fn html(&self, text: Text, refused: Option<(&Refusal, &str)>) -> String {
        let state = self.state.lock().unwrap();
        let body = match &state.config {
            Some(config) => connected(text, config, &state),
            None => unconnected(text, refused, state.contact == Contact::Blocked),
        };
        frame(text, &body)
    }
}

fn connect(state: &Mutex<State>, address: &str, code: &str) -> Result<(), Refusal> {
    let config = store::connect(address, code)?;
    config
        .save()
        .map_err(|error| Refusal::Unreachable(error.to_string()))?;
    log("connected");
    let mut state = state.lock().unwrap();
    state.config = Some(config);
    state.contact = Contact::NotYet;
    Ok(())
}

/// A form's value: `+` and `%2F` read back.
fn decode(value: &str) -> String {
    let mut bytes = Vec::new();
    let mut rest = value.bytes();
    while let Some(byte) = rest.next() {
        bytes.push(match byte {
            b'+' => b' ',
            b'%' => {
                let hex = [rest.next().unwrap_or(b'0'), rest.next().unwrap_or(b'0')];
                u8::from_str_radix(&String::from_utf8_lossy(&hex), 16).unwrap_or(b'?')
            }
            byte => byte,
        });
    }
    String::from_utf8_lossy(&bytes).into_owned()
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('"', "&quot;")
}

// ── The page ────────────────────────────────────────────────────────────────

/// German first, English for everybody else.
#[derive(Clone, Copy)]
struct Text {
    german: bool,
}

impl Text {
    fn of(self, german: &'static str, english: &'static str) -> &'static str {
        if self.german { german } else { english }
    }

    fn ended(self) -> &'static str {
        self.of(
            "Louez-Druck ist beendet. Sie können dieses Fenster schließen.",
            "Louez-Druck has ended. You can close this window.",
        )
    }

    fn refusal(self, refusal: &Refusal) -> &'static str {
        match refusal {
            Refusal::CodeInvalid | Refusal::Blocked => self.of(
                "Dieser Code gilt nicht oder nicht mehr. Holen Sie sich im Shop einen neuen.",
                "This code is not valid, or no longer. Get a new one in the store.",
            ),
            Refusal::TooManyAttempts => self.of(
                "Zu viele Versuche. Warten Sie zehn Minuten.",
                "Too many attempts. Wait ten minutes.",
            ),
            Refusal::Insecure => self.of(
                "Die Adresse muss mit https:// beginnen.",
                "The address must begin with https://.",
            ),
            Refusal::Unreachable(_) => self.of(
                "Unter dieser Adresse antwortet kein Shop. Prüfen Sie Adresse und Internet.",
                "No store answers at this address. Check the address and the internet.",
            ),
        }
    }
}

fn frame(text: Text, body: &str) -> String {
    format!(
        "<!doctype html><html lang=\"{}\"><meta charset=\"utf-8\">\
         <meta name=\"viewport\" content=\"width=device-width\"><title>Louez-Druck</title>\
         <style>{STYLE}</style><main><h1>Louez-Druck</h1>{body}</main></html>",
        text.of("de", "en")
    )
}

const STYLE: &str = "\
:root{color-scheme:light dark;font:16px/1.5 system-ui,sans-serif}\
body{margin:0;background:light-dark(#f5f5f4,#1c1b1a);color:light-dark(#1c1b1a,#f5f5f4)}\
main{max-width:26rem;margin:8vh auto;padding:1.5rem;border-radius:1rem;\
background:light-dark(#fff,#292827)}\
h1{font-size:1.25rem;margin:0 0 1rem}label{display:block;margin:1rem 0 .25rem}\
input,button{box-sizing:border-box;width:100%;min-height:2.75rem;font:inherit;\
border-radius:.6rem;border:1px solid light-dark(#a8a5a0,#6b6862)}\
input{padding:0 .75rem;background:transparent;color:inherit}\
button{margin-top:1rem;background:transparent;color:inherit;cursor:pointer}\
.main{background:light-dark(#1c1b1a,#f5f5f4);color:light-dark(#fff,#1c1b1a)}\
.bad{color:light-dark(#b42318,#ff9c8f)}.good{color:light-dark(#137a3f,#7ddba0)}\
small{opacity:.75}ul{padding-left:1.25rem}";

fn button(action: &str, label: &str, class: &str) -> String {
    format!(
        "<form method=\"post\" action=\"{action}\"><button class=\"{class}\">{label}</button></form>"
    )
}

fn unconnected(text: Text, refused: Option<(&Refusal, &str)>, blocked: bool) -> String {
    let notice = match refused {
        Some((refusal, _)) => text.refusal(refusal),
        None if blocked => text.of(
            "Der Shop hat diesen Computer getrennt. Verbinden Sie ihn mit einem neuen Code.",
            "The store has disconnected this computer. Connect it with a new code.",
        ),
        None => "",
    };
    format!(
        "<p>{}</p><p class=\"bad\" role=\"alert\">{notice}</p>\
         <form method=\"post\" action=\"connect\">\
         <label for=\"address\">{}</label>\
         <input id=\"address\" name=\"address\" required autocomplete=\"off\" \
         placeholder=\"https://…\" value=\"{}\">\
         <label for=\"code\">{}</label>\
         <input id=\"code\" name=\"code\" required autocomplete=\"off\" placeholder=\"XXXX-XXXX\">\
         <button class=\"main\">{}</button></form>{}",
        text.of(
            "Beides steht im Shop unter Einstellungen → Drucker.",
            "Both are in the store, under Settings → Printers.",
        ),
        text.of("Shop-Adresse", "Store address"),
        escape(refused.map_or("", |(_, address)| address)),
        text.of("Code", "Code"),
        text.of("Verbinden", "Connect"),
        button("quit", text.of("Programm beenden", "End the program"), ""),
    )
}

fn connected(text: Text, config: &Config, state: &State) -> String {
    let (class, contact) = match state.contact {
        Contact::Fine => (
            "good",
            text.of("Verbunden und bereit.", "Connected and ready."),
        ),
        Contact::Lost => (
            "bad",
            text.of(
                "Der Shop antwortet gerade nicht. Das Programm versucht es weiter.",
                "The store does not answer right now. The program keeps trying.",
            ),
        ),
        Contact::NotYet | Contact::Blocked => ("", text.of("Verbindet …", "Connecting…")),
    };
    let printers: String = state
        .printers
        .iter()
        .map(|printer| format!("<li>{}</li>", escape(&printer.name)))
        .collect();
    let printers = if printers.is_empty() && state.contact == Contact::Fine {
        let none = text.of(
            "Kein Drucker gefunden. Richten Sie am Computer einen Drucker ein.",
            "No printer found. Set up a printer on this computer.",
        );
        format!("<p class=\"bad\">{none}</p>")
    } else {
        format!("<ul>{printers}</ul>")
    };
    let autostart = if autostart::is_enabled() {
        let on = text.of("Startet mit dem Computer.", "Starts with the computer.");
        let off = text.of(
            "Nicht mehr automatisch starten",
            "No longer start by itself",
        );
        format!("<p>{on}</p>{}", button("manual", off, ""))
    } else {
        let on = text.of("Mit dem Computer starten", "Start with the computer");
        button("autostart", on, "main")
    };
    format!(
        "<meta http-equiv=\"refresh\" content=\"{}\">\
         <p><strong>{}</strong><br><small>{}</small></p><p class=\"{class}\">{contact}</p>\
         {printers}<p><small>{}</small></p>{autostart}{}{}",
        if state.contact == Contact::Fine {
            15
        } else {
            2
        },
        escape(&config.name),
        escape(&config.address),
        text.of(
            "Dieses Fenster können Sie schließen. Das Programm druckt im Hintergrund weiter.",
            "You can close this window. The program keeps printing in the background.",
        ),
        button("disconnect", text.of("Trennen", "Disconnect"), ""),
        button("quit", text.of("Programm beenden", "End the program"), ""),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_form_reads_back() {
        assert_eq!(
            decode("https%3A%2F%2Fstore.example+%C3%BC"),
            "https://store.example ü"
        );
        assert_eq!(decode("%"), "\0");
        assert_eq!(escape("<a href=\"x\">&"), "&lt;a href=&quot;x&quot;>&amp;");
    }

    #[test]
    fn only_the_page_itself_is_answered() {
        // SAFETY: the only test that reads the folder.
        unsafe {
            std::env::set_var(
                "LOUEZ_DRUCK_ORDNER",
                std::env::temp_dir().join("louez-druck-test"),
            )
        };
        let state = Arc::new(Mutex::new(State {
            config: None,
            contact: Contact::NotYet,
            printers: Vec::new(),
        }));
        let page = Page::open(state).unwrap();
        let running = page.running.clone();
        let server = std::thread::spawn(move || page.serve());
        let raw = |path: &str, host: &str| {
            let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, running.port)).unwrap();
            write!(stream, "GET {path} HTTP/1.1\r\nHost: {host}\r\n\r\n").unwrap();
            let mut answer = String::new();
            stream.read_to_string(&mut answer).unwrap();
            answer.lines().next().unwrap().to_owned()
        };
        let here = format!("127.0.0.1:{}", running.port);
        let path = format!("/{}/", running.secret);
        assert_eq!(raw(&path, &here), "HTTP/1.1 200 OK");
        assert_eq!(raw("/", &here), "HTTP/1.1 404 Not Found");
        assert_eq!(raw("/guess/", &here), "HTTP/1.1 404 Not Found");
        assert_eq!(raw(&path, "evil.example"), "HTTP/1.1 404 Not Found");
        assert!(running_instance().is_some_and(|found| found.is_current()));
        running.quit();
        server.join().unwrap();
        assert!(running_instance().is_none());
    }
}
