# Keep the file readers current

Monthly, for Claude. Whippet's readers open any file a search finds, so a security fix in one of them is taken in the month it ships. When done, rename this file with `xh-` one month on; never delete it.

## The readers

| Package | Reads | Where |
|---|---|---|
| `pdfjs-dist` | PDFs, for search inside files | `content-snippet-worker.js`, a Node child process |
| `word-extractor` | `.doc` and `.docx` text | main |
| `@kenjiuno/msgreader` | Outlook `.msg` | main |
| `mammoth`, `xlsx`, `jszip` | Word, Excel and ODF previews | copied into `vendor/`, so an update means copying the new build there |

## Each month

- Compare installed with released:
  - `npm outdated pdfjs-dist word-extractor @kenjiuno/msgreader`
  - `vendor/` versions against `npm view mammoth version` (and the others)
- Read the release notes of anything behind for security fixes; PDF.js: [releases](https://github.com/mozilla/pdf.js/releases).
- Read the repo's open Dependabot alerts:
  - `gh api "repos/stevepowell99/whippet-files/dependabot/alerts?state=open&per_page=100" --jq '.[] | [.security_advisory.severity, .dependency.package.name] | @tsv'`
  - An alert on a reader: update now.
  - Alerts on `tar`, `glob` and `cross-spawn` come through `electron-builder`, which only builds the installer (10 December 2026): update `electron-builder` when a release clears them.
- After updating `pdfjs-dist`:
  - `node test/runner-keys.cjs` (its PDF checks) and `node test/manual-content-search.cjs`
  - A packaged check, since `build.files` names PDF.js's paths: `electron-builder --win --dir` into a scratch folder outside the Drive, then the asar still holds `legacy/build/pdf.mjs`, `pdf.worker.mjs`, `cmaps/` and `standard_fonts/`; `docs/DEVELOPING.md`, "Search inside files", has the method. Never `npm run dist`, which copies the installer to the Drive.
  - Keep `isEvalSupported: false` in `content-snippet-worker.js`.
- Commit and push; say what changed in the commit message.
