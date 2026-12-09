# gmist inside Whippet: ship the local gmist in the installer

So anyone with Whippet can edit markdown in a local gmist, without a mist checkout, Node or the GmistLocal task. Local mode only.

## Start only when

- Steve names a first user who wants a local markdown editor. As of 9 December 2026 no CRM card shows one.
- Ask who would co-create it, by name, before starting.

## What exists

- Whippet opens a local gmist in its own window: the `gmistLocal` window kind in `main.js`.
- Whippet does not start a server. It assumes one is answering on port 5173, which on SILVER is the GmistLocal task (`vite preview` from `C:\dev\mist`).
- Both repos are public and MIT; gmist keeps Matt Webb's licence notice.

## The work, estimated at two to four sessions in all

| Piece | Repo | Sessions | Notes |
|---|---|---|---|
| Packaged local build | mist | 1 to 2 | Built client and server (18 MB), the localfs sidecar, and a launcher running the server in workerd through Miniflare (about 95 MB) without Vite |
| Start and stop from Whippet | TagFox | about 1 | Bundle shipped as `extraResources` and run with Whippet's own exe in Node mode (`ELECTRON_RUN_AS_NODE`) |
| Release plumbing | both | about 0.5 | mist CI publishes the bundle as a release asset; Whippet's `dist` fetches a pinned version |
| Test on a fresh Windows install | both | part of the above | Windows Sandbox |

- The hard part is the launcher: configure Miniflare by hand as the Vite plugin does now.
  - The `DocumentAgent` Durable Object.
  - The static assets.
  - The `BROWSER` binding for PDFs.
- Whippet's side:
  - It picks a free port and passes the sidecar token in memory, never through `.dev.vars`.
  - It stops both processes on quit.
  - It uses an existing gmist on 5173 when one is up, so Steve's dev loop is unchanged.
- The release step never builds from `../mist`, because that works only on this machine.

## Catches

- The installer grows by about 110 MB before compression (workerd alone is 81 MB).
- PDF printing: Miniflare downloads a headless Chrome on first print.
  - Its size and whether it works offline are not yet measured.
  - Printing through Whippet's Chromium would be a second print route beside `printPdf`.
- Missing for other users:
  - The local helper, which needs Claude Code (`claude -p`).
  - `drive:` library images, which need Drive for Desktop.
- gmist updates ship only with Whippet releases.
- Not worth doing: porting gmist's server to plain Node to drop workerd, since the server is built around Cloudflare's runtime.
