# Louez-Druck

A small Windows program that prints what a store sends, without a print window.

It asks the store over HTTPS every 3 seconds whether something waits; nothing
reaches into the computer. It is connected with a code from Settings → Printers,
which it trades for a key that opens this store's print jobs and nothing else.
The store sends finished PDFs, which are drawn in memory (`hayro`) and never
written to the disk.

- `src/printers/windows.rs` prints through the printer's driver, dot for dot on
  labels; `src/tspl.rs` is the way past it, for label printers only.
- `src/printers/cups.rs` is the same for macOS and Linux. It is not published.
- `Louez-Druck.exe --hintergrund` starts without the page (the autostart does),
  `--einmal` prints what waits and ends.
- Its files: `%LOCALAPPDATA%\Louez-Druck` (key, log of results, its own copy), or
  the folder in `LOUEZ_DRUCK_ORDNER`.

`cargo test` needs no printer: it reads the QR codes back out of the dots, and out
of the label language with `labelize`. `.github/workflows/print-client.yml` builds
and publishes the program. It is not signed yet, so Windows warns on the first start.

Without GitHub, `./build-windows.sh <work folder>` builds the same program on x86_64
Linux into `<work folder>/out`, with `Lizenzen.txt` and checksums. Its tools are pinned
and stay in that folder; the same source gives the same bytes.
