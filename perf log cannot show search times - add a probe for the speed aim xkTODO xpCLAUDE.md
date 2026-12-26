# The perf log cannot show search times: add a probe for the speed aim

Found by the Delivery manager on 11 December 2026, while drafting Whippet's credo.

- **The gap:** the charter's aim "search times in `%TEMP%\tagfox-mainperf.log` hold or fall from release to release" cannot be read from that log.
  - It records only slow events (`IPC_SLOW_MS = 500`; some queries 1,000 ms), so a fast search is never logged.
  - What it holds, 16 November to 11 December 2026: 4,774 slow `everything-search` lines, median 1,063 ms, floor 800 ms; the median is the typical stall, not a search time.
- **Also seen, 26 December 2026:** the `.git file: wfn:.git` search took 45 s (11:43 UTC; 15.6 s on 12 December). Find what runs it and why it is that slow.
- **Done when:** every search (or a sample) logs its time with the release version, a baseline exists for the current release, and the charter's evidence line names where to read it.
