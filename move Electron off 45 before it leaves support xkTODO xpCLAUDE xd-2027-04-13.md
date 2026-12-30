Electron 45 stops getting fixes on 27 April 2027, when 48 is due stable ([releases.electronjs.org/schedule](https://releases.electronjs.org/schedule), read 30 December 2026). Electron 46 is due stable on 5 January 2027 (supported until 22 June 2027) and 47 about 2 March 2027.

- **What is already done**
  - The doc windows have used `WebContentsView` since 30 December 2026, so 47's removal of `BrowserView` does not touch Whippet
  - `watchPageHealth` already takes `console-message`'s event object, which 47 requires
- **What 46 and 47 break here:** nothing else found on 30 December 2026 (no `safeStorage`, `capturePage`, `utilityProcess` or `enableDeprecatedPaste` in the code)
  - Read the [breaking-changes page](https://www.electronjs.org/docs/latest/breaking-changes) again for whatever has been added since
- **How**
  - In a worktree beside the repo (`git worktree add --detach ../TagFox-eNN main`, then its own `npm install`): Steve's Whippet runs from `C:\dev\TagFox\node_modules\electron`, whose files are locked while it runs
  - Prove it there: `npm test`, `node test/manual-html-fullscreen.cjs` (hidden desktop, needs local gmist) and `test/manual-doc-tray.cjs` (shows a window unless run on a hidden desktop)
  - Merge into `main` by fast-forward; his next Restart or `npm start` then runs `npm install` itself (`updateIfStale` in `scripts/start.js`), so say which he needs
- **The `tar` Dependabot alerts** inside `electron-builder` are tracked by the monthly "keep the file readers current" task
