# Search inside files: what is left

For Steve and Claude. Search inside files works (`Ctrl`+`Shift`+`F`, the `/` command, the chip), PDFs included since 10 December 2026; how it works and its measurements: `docs/DEVELOPING.md`, "Search inside files".

## Decision waiting on Steve

- A matched line under PDF rows. Today a PDF row shows its name only, because Whippet cannot read PDF text.
  - Recommended: Mozilla's PDF.js (`pdfjs-dist`) in main, reading page by page until the first matching line.
    - Gain: PDF rows look like the rest.
    - Cost: a new dependency of a few MB in the installer, to keep up to date.
  - Alternative: Windows' own PDF filter, the one Everything uses, called through `koffi`. No new dependency, but COM by hand is fragile.

## In Whippet

- The Viewer opens a matched file at its first match, with the words marked (today it opens at the top).

## Widen the index later

- `C:\dev` markdown, without `node_modules`, `.git` and `_tmp`.

## Per machine

- The 7320: the same Everything content settings, PDFs included; the hub's `machine-parity.ps1` warns until they are there.
