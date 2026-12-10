# Search inside files

For Steve: a search of file contents (not just names) everywhere, for a word fragment whose file and folder he cannot remember. The route is Everything's own content index, answered over its HTTP server. Measured on SILVER, 10 December 2026.

## Everything's content index on SILVER

- Settings (`%APPDATA%\Everything\Everything-1.5a.ini`):
  - `content_indexing_enabled=1`
  - `content_indexing_include_only_folders=` both `My Drive` mirrors (pogol and hello@)
  - `content_indexing_include_only_files=*.md;*.qmd;*.txt;*.docx`
  - The settings before the change: `Everything-1.5a.ini.before-content-index-2026-12-10` beside it.
- In scope: about 55,000 files (6,840 md, 43,680 txt, 4,460 docx, 54 qmd).
- `content:` answers over HTTP from the index only: a folder outside it returns 0 at once, without reading the disk.
  - So a 0 does not prove absence: Whippet must say when the current folder or file type lies outside the index.

## Measurements

| What | Before | With the index |
|---|---|---|
| Everything's private memory | 159 MB | 1,021 MB |
| Database file | 54.8 MB | 54.4 MB (the content index is not in it yet; written at exit?) |
| Time to build the index | | about 2 minutes, then idle |

Searches without a folder, over HTTP (ms, then the number of files matched):

| Query | Time | Files |
|---|---|---|
| `content:valuati` (a fragment from inside a word) | 160–190 ms | 9,226 |
| `ext:docx content:valuati` | 160 ms | 2,051 |
| `content:xyzzyqq` (no match anywhere) | 460 ms | 0 |
| `pkm-steve` md, `content:evaluation` | 3–24 ms | 251, the same as reading every file directly |

Reading the files directly instead, without an index: 1,677 vault files in 0.14 s, but 54,000 in `C:\dev` in 61 s and every text file on the machine in 115 s.

## Next

- Build the switch in Whippet:
  - A "Search inside files" Match switch, with its chip; the typed words go to Everything as `content:` terms, one query per pause in typing.
  - Under each row, the line that matched, read by Whippet for the shown rows only (Everything does not return it); the Viewer opens at the first match.
  - Whippet reads the content settings from Everything's ini and says, rather than shows an empty list, when the search lies outside the index or the index is off.
- Widen the index, once the switch is in use:
  - PDFs: 7,586 in the two Drives, 9 GB on disk; memory and build time unmeasured.
  - `C:\dev` markdown, without `node_modules`, `.git` and `_tmp`.
- Unmeasured: whether the content index is rebuilt at every start of Everything (about 2 minutes of CPU at logon), and how much Drive syncing re-indexes.
- Per machine: the same settings on the 7320, asserted by a check in the hub's `machine-parity.ps1` once the switch exists.

## Rules it must keep

- Matching works in any language: Everything does the matching; the line shown under a row is found with locale-aware case and accent folding, never English word lists; the Match case and Accents must match switches apply.
- An empty result outside the index says so; never a silent 0.
