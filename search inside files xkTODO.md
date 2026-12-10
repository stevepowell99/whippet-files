# Search inside files: what is left

For Steve and Claude. Search inside files works (`Ctrl`+`Shift`+`F`, the `/` command, the chip; how it works and its measurements: `docs/DEVELOPING.md`, "Search inside files"). These are the follow-ups.

## Widen the index (Steve's call, after some use)

- PDFs in the two Drive mirrors: 7,586 files, 9 GB on disk.
  - Unmeasured: Everything's memory and build time with them; text-only files cost about 860 MB for 55,000.
  - The change: add `*.pdf` to Everything's content file types (Tools, Options, Indexes, Content), then watch Everything's private memory as on 10 December 2026.
- `C:\dev` markdown, without `node_modules`, `.git` and `_tmp`.

## In Whippet

- The Viewer opens a matched file at its first match, with the words marked (today it opens at the top).
- Unmeasured: whether Everything rebuilds the content index at every start (about 2 minutes of CPU at logon), and how much Drive syncing makes it re-index.

## Per machine

- The 7320: the same Everything content settings; the hub's `machine-parity.ps1` warns until they are there.
