# Search inside files

For Steve: what a search of file contents (not just names) would take in Whippet, measured on SILVER on 10 December 2026. Waiting on his choice of option.

## What is there now

- Whippet searches names and paths only; no command, switch or Help entry offers file contents.
- Typing `content:word` in the box goes to Everything almost untouched, but:
  - Everything's HTTP server returns 0 matches for it (`content:whippet` over the repo's own markdown, which uses the word 16 times in the README).
  - The HTTP plugin's settings carry `allow_read_access=0` and `allow_query_access=0` (`%APPDATA%\Everything\Plugins-1.5a.ini`); probably what blocks it, not confirmed.
  - Runner sends several queries per keystroke, so if it did work, every letter typed would start a fresh read of every file in scope.
- Everything 1.5 alpha: content indexing is off (`content_indexing_enabled=0`); its default type list is doc, docx, pdf, txt, xls, xlsx, without `.md` or `.qmd`.

## Measurements

Time to read every file in a set and find one word in it (Node, `_tmp/content-read-timing.js`; second run, so mostly from the disk cache):

| Files in scope | Files | Text | Read and match |
|---|---|---|---|
| `pkm-steve`, `.md` | 1,677 | 10.5 MB | 0.14 s (0.31 s first run) |
| `C:\dev`, `.md .qmd .txt`, without `node_modules` and `.git` | 54,436 | 659 MB | 61 s |
| Every drive, the same types, without `node_modules`, `.git` and AppData | 135,862 | 1,364 MB | 115 s |

- Listing a scope from Everything takes 0.05 to 0.7 s; reading is the cost.
- Office and PDF files: 22,659 outside AppData; not timed, since each needs its text extracted first.

So: inside one folder of a few thousand text files, fast enough to search as you type; everywhere, not without an index.

## Options

- **A. A "Search inside files" switch, current folder only** (recommended)
  - A Match switch with its own chip; the typed words are looked for in the text of files under the current folder.
  - Under each row, the line that matched; the Viewer opens at the first match.
  - A ceiling on what it will read (by files or MB, chosen by Steve), with a line saying how many files the folder holds and asking for a smaller one, rather than a silent sample.
  - Who reads: Everything, if allowing read access over HTTP works (one setting, then a restart of Everything); otherwise Whippet itself. Whippet reads the shown rows anyway, for the matching line, which Everything does not return.
  - Text formats first (md, qmd, txt, code); Word next, through the code the Viewer already uses for its Word preview; PDF unmeasured.
  - Cost: a few sessions. Risk: typing speed; reads are debounced and cancelled by the next keystroke.
- **B. Everywhere, through Everything's content index**
  - Switch on content indexing for chosen folders and types (add md and qmd); `content:` then answers from the index.
  - Unmeasured: index size, Everything's memory, build time, and re-indexing churn on the Drive mirrors. One experiment would answer it: index `pkm-steve` and the hello@ Drive, compare Everything's memory before and after.
  - Builds on A: the same switch, without the folder ceiling.
- **C. Leave it**
  - Obsidian already searches the vault, and VS Code the repos. The real gap is Word and PDF documents in Drive folders, which neither covers.

## Rules it must keep

- Matching must work in any language: case and accent folding through the locale-aware comparison, never English word lists; the existing Match case and Accents must match switches apply.
- Never a capped result that looks complete: a folder over the ceiling says so.
