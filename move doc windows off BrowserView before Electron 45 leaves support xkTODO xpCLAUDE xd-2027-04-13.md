Whippet moved from Electron 43 to 45.8.3 on 30 December 2026. Electron 45 stops getting fixes on 27 April 2027, when 48 is due stable ([releases.electronjs.org/schedule](https://releases.electronjs.org/schedule), read 30 December 2026). Electron 46 is due stable on 5 January 2027 and 47 about 2 March 2027.

- **What 47 breaks here**
  - `BrowserView` is removed, with `addBrowserView`, `removeBrowserView`, `getBrowserViews` and the rest
    - `main.js`: `mountWebEditorBrowserViews` (a content view and a toolbar view in each doc window), `win.webEditContentBV` and `win.webEditToolbarBV`, `layoutWebEditorBrowserViews`
    - Replacement: `WebContentsView`, added with `win.contentView.addChildView(view)`
    - Differences to handle
      - Closing the window does not close a `WebContentsView`: close `view.webContents` on the window's `closed`
      - The background is opaque white instead of transparent
      - There is no `setAutoResize`
    - Prove it in the running app on the doc tray, full screen (`test/manual-html-fullscreen.cjs`), the gmist speaker-notes popup and Google Docs windows
  - The `console-message` event loses its positional arguments: `watchPageHealth` already takes the event object
  - `enableDeprecatedPaste` is removed: not used here
- **What 46 breaks here:** nothing found on 30 December 2026 (no `safeStorage`, `capturePage` or `utilityProcess` in the code)
- **Moving to 46 alone** would avoid the `BrowserView` work, and 46 is supported until 22 June 2027
- **Left from the move to 45:** the Dependabot alerts on `tar` below 8, all build time only, inside `electron-builder` 26.18.1 (the latest on 30 December 2026), which still depends on `tar` 7 through `app-builder-lib` and `node-gyp`; check whether a newer `electron-builder` takes `tar` 8
- **How the move to 45 was done**
  - In a worktree beside the repo (`C:\dev\TagFox-e45`): Steve's Whippet runs from `C:\dev\TagFox\node_modules\electron`, whose files are locked while it runs
  - Merged into `main` by fast-forward; his checkout then needs `npm install` with Whippet quit
- **Source:** the Electron breaking-changes page, https://www.electronjs.org/docs/latest/breaking-changes
