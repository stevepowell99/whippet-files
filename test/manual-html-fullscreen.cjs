// A page's HTML full screen takes the whole doc window: gmist's Present then Full screen shows the deck edge to
// edge with no address bar, and Esc, or the page leaving full screen itself, brings back the bar and the window
// as they were. A window closed in full screen keeps the normal frame for the next one. A Google Workspace window
// goes through the same layout, on whatever page Google shows a signed-out profile.
// Along the way, the doc window's views: the address bar's Reload reaches the page, Present's speaker notes open
// in a window kept on top, and a closed window takes its page and its address bar with it.
//
// By hand only: it needs the local gmist on 5173 and, for the Google half, the network. It relaunches itself on a
// hidden desktop (hidden-desktop.cjs), so the full-screen window never reaches the screen or takes the focus;
// --here runs it on screen instead. Run: node test/manual-html-fullscreen.cjs
const path = require('path');
const fs = require('fs');
const os = require('os');

const LOG = path.join(os.tmpdir(), 'tagfox-manual-html-fullscreen.log');
if (!process.argv.includes('--here') && !process.argv.includes('--child')) {
  try { fs.unlinkSync(LOG); } catch (_) {}
  const code = require('./hidden-desktop.cjs').runOnHiddenDesktop(`"${process.execPath}" "${__filename}" --child`, 240000);
  try { process.stdout.write(fs.readFileSync(LOG, 'utf8')); } catch (_) { console.log('(the run on the hidden desktop left no log)'); }
  process.exit(code);
}
const out = (s) => {
  if (process.argv.includes('--child')) fs.appendFileSync(LOG, s + '\n');
  else console.log(s);
};

const { connect, sleep, makeCdp, httpGet } = require('./harness.cjs');
const koffi = require('koffi');
const user32 = koffi.load('user32.dll');
const RECT = koffi.struct('HtmlFsRect', { left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
const MONITORINFO = koffi.struct('HtmlFsMonitorInfo', { cbSize: 'uint32_t', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32_t' });
koffi.pointer('HtmlFsHWND', koffi.opaque());
const FindWindowW = user32.func('HtmlFsHWND __stdcall FindWindowW(str16 cls, str16 title)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(HtmlFsHWND h)');
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(HtmlFsHWND h, _Out_ HtmlFsRect *r)');
const MonitorFromWindow = user32.func('void * __stdcall MonitorFromWindow(HtmlFsHWND h, uint32_t flags)');
const GetMonitorInfoW = user32.func('bool __stdcall GetMonitorInfoW(void *m, _Inout_ HtmlFsMonitorInfo *mi)');
const PostMessageW = user32.func('bool __stdcall PostMessageW(HtmlFsHWND h, uint32_t msg, uintptr_t w, intptr_t l)');
const GetWindowLongW = user32.func('int32_t __stdcall GetWindowLongW(HtmlFsHWND h, int32_t idx)');
const GWL_EXSTYLE = -20;
const WS_EX_TOPMOST = 0x8;
// Physical pixels for the window and monitor rects, to set against the page's CSS size times its devicePixelRatio.
try { user32.func('bool __stdcall SetProcessDpiAwarenessContext(intptr_t v)')(-4); } catch (_) {}
const WM_CLOSE = 0x0010;
const MONITOR_DEFAULTTONEAREST = 2;

const DECK_DIR = path.join(os.tmpdir(), 'tagfox-html-fullscreen');
const DECK_LABEL = 'html fullscreen deck.md';
const DECK = path.join(DECK_DIR, DECK_LABEL);
const GOOGLE_LABEL = 'html fullscreen google';
const PRESENT = `button[title^="Present ("]`;
const FULL_SCREEN = `button[title^="Full screen, for a projector"]`;
const SPEAKER_NOTES = `button[title^="Speaker notes, next slide and timer"]`;
const SPEAKER_TITLE = 'Speaker notes';

(async () => {
  const failures = [];
  const check = (ok, label) => {
    out(`  ${ok ? 'PASS' : 'FAIL'} ${label}`);
    if (!ok) failures.push(label);
  };
  const waitFor = async (fn, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await fn();
      if (v) return v;
      await sleep(150);
    }
    return fn();
  };
  let drv;
  const views = [];
  try {
    fs.mkdirSync(DECK_DIR, { recursive: true });
    fs.writeFileSync(DECK, '---\ntitle: Full screen check\nformat: slides\n---\n\n## First slide\n\nHello.\n\n## Second slide\n\nWorld.\n', 'utf8');
    drv = await connect({ profile: 'tagfox-test-html-fullscreen' });
    await drv.settle('startup');
    const targets = async () => JSON.parse(await httpGet(`http://localhost:${drv.port}/json`));

    /** The window titled `title`, its content view (the page whose URL matches) and its address bar view. */
    const openViews = async (title, urlRe) => {
      const hwnd = await waitFor(() => {
        const h = FindWindowW(null, title);
        return h && IsWindowVisible(h) ? h : null;
      });
      const contentT = await waitFor(async () => (await targets()).find((t) => t.type === 'page' && urlRe.test(t.url)));
      const toolbarTs = (await targets()).filter((t) => /web-editor-toolbar\.html/.test(t.url));
      if (!hwnd || !contentT || toolbarTs.length !== 1) return null;
      const wrap = (t) => {
        const c = makeCdp(t.webSocketDebuggerUrl);
        views.push(c);
        const ev = async (expression, userGesture = false) => {
          const r = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
          return r.result && r.result.value;
        };
        return { ...c, ev };
      };
      const content = wrap(contentT);
      const toolbar = wrap(toolbarTs[0]);
      await content.ready;
      await toolbar.ready;
      return { hwnd, content, toolbar };
    };

    // The toolbar page's own height is no witness: Chromium does not pass an empty size to a renderer, so a view
    // given no height keeps reporting its last one. Its visibility follows what is drawn (checked against a
    // DWM capture of the window, 1 December 2026).
    const measure = async (v) => {
      const win = {};
      GetWindowRect(v.hwnd, win);
      const mi = { cbSize: koffi.sizeof(MONITORINFO), rcMonitor: {}, rcWork: {}, dwFlags: 0 };
      GetMonitorInfoW(MonitorFromWindow(v.hwnd, MONITOR_DEFAULTTONEAREST), mi);
      const page = await v.content.ev(`({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio, fs: !!document.fullscreenElement })`);
      const bar = await v.toolbar.ev(`({ h: innerHeight, vis: document.visibilityState })`);
      return { win, mon: mi.rcMonitor, page, bar };
    };
    const size = (r) => `${r.right - r.left}x${r.bottom - r.top}`;
    const sameRect = (a, b) => ['left', 'top', 'right', 'bottom'].every((k) => a[k] === b[k]);

    const expectFull = (m, what) => {
      const monW = m.mon.right - m.mon.left;
      const monH = m.mon.bottom - m.mon.top;
      check(m.page.fs, `${what}: the page is in full screen`);
      check(sameRect(m.win, m.mon), `${what}: the window covers its monitor (${size(m.win)} on ${size(m.mon)})`);
      check(
        Math.abs(m.page.w * m.page.dpr - monW) <= 2 && Math.abs(m.page.h * m.page.dpr - monH) <= 2,
        `${what}: the page fills the monitor (${m.page.w}x${m.page.h} CSS px at ${m.page.dpr})`
      );
      check(m.bar.vis === 'hidden', `${what}: the address bar is out of view (${m.bar.vis})`);
    };
    const expectNormal = (m, before, what) => {
      check(!m.page.fs, `${what}: the page has left full screen`);
      check(sameRect(m.win, before.win), `${what}: the window is back where it was (${JSON.stringify(m.win)})`);
      check(m.bar.vis === 'visible' && m.bar.h === before.bar.h, `${what}: the address bar is back (${m.bar.vis}, ${m.bar.h} CSS px)`);
      check(m.page.w === before.page.w && m.page.h === before.page.h, `${what}: the page is back below it (${m.page.w}x${m.page.h})`);
    };
    const pressEsc = async (v) => {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await v.content.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      }
    };
    const fullScreenIs = (v, on) => waitFor(async () => (await v.content.ev(`!!document.fullscreenElement`)) === on, 8000);
    // The window's resize and the view layout land a moment after the page's fullscreenchange.
    const settleLayout = () => sleep(1000);

    // gmist: Present, then Full screen, as the presenter clicks them.
    const deckUrl = 'http://localhost:5173/open?path=' + encodeURIComponent(DECK);
    const opened = await drv.ev(`window.tagBrowser.openGmistWindow({ url: ${JSON.stringify(deckUrl)}, label: ${JSON.stringify(DECK_LABEL)} })`);
    check(opened && opened.ok, `set up: a gmist doc window opens (${JSON.stringify(opened)})`);
    const g = await openViews(DECK_LABEL + ' — gmist', /^http:\/\/localhost:5173\//);
    check(!!g, 'set up: the gmist window, its page and its address bar are found');
    if (!g) throw new Error('no gmist window');
    check(await waitFor(() => g.content.ev(`!!document.querySelector(${JSON.stringify(PRESENT)})`), 30000), 'set up: gmist shows Present');
    // The address bar finds its window's page from its own webContents: its Reload must reach the deck.
    await g.content.ev(`window.__tagfoxReloadMark = 1`);
    await g.toolbar.ev(`window.webEditorToolbar.reload()`);
    check(
      await waitFor(async () => {
        try {
          return (await g.content.ev(`document.readyState === 'complete' && !window.__tagfoxReloadMark`)) === true;
        } catch (_) {
          return false;
        }
      }),
      "the address bar's Reload reloads the page"
    );
    check(await waitFor(() => g.content.ev(`!!document.querySelector(${JSON.stringify(PRESENT)})`), 30000), 'set up: gmist shows Present again');
    const before = await measure(g);
    // The positive control: this probe can see an address bar when there is one.
    check(before.bar.vis === 'visible' && before.bar.h > 0 && !before.page.fs, `before: the address bar shows (${before.bar.vis}, ${before.bar.h} CSS px)`);

    const enterGmistFullScreen = async () => {
      if (!(await g.content.ev(`!!document.querySelector(${JSON.stringify(FULL_SCREEN)})`))) {
        await g.content.ev(`document.querySelector(${JSON.stringify(PRESENT)}).click()`, true);
      }
      await waitFor(() => g.content.ev(`!!document.querySelector(${JSON.stringify(FULL_SCREEN)})`));
      await g.content.ev(`document.querySelector(${JSON.stringify(FULL_SCREEN)}).click()`, true);
      await fullScreenIs(g, true);
      await settleLayout();
    };
    await enterGmistFullScreen();
    expectFull(await measure(g), 'gmist Full screen');
    await pressEsc(g);
    await fullScreenIs(g, false);
    await settleLayout();
    expectNormal(await measure(g), before, 'gmist, after Esc');

    // Left by the page itself: gmist's Full screen button toggles it off with exitFullscreen.
    await enterGmistFullScreen();
    expectFull(await measure(g), 'gmist Full screen again');
    await g.content.ev(`document.querySelector(${JSON.stringify(FULL_SCREEN)}).click()`, true);
    await fullScreenIs(g, false);
    await settleLayout();
    expectNormal(await measure(g), before, 'gmist, after its own Full screen button');

    // Still presenting: the speaker notes open in a popup of their own, kept over the deck window being shared.
    const speakerHwnd = () => {
      const h = FindWindowW(null, SPEAKER_TITLE);
      return h && IsWindowVisible(h) ? h : null;
    };
    check(!speakerHwnd(), 'set up: no speaker notes window yet');
    await g.content.ev(`document.querySelector(${JSON.stringify(SPEAKER_NOTES)}).click()`, true);
    const sh = await waitFor(speakerHwnd, 10000);
    check(!!sh, `the speaker notes open in a window of their own ("${SPEAKER_TITLE}")`);
    check(!!sh && (GetWindowLongW(sh, GWL_EXSTYLE) & WS_EX_TOPMOST) !== 0, 'and that window is kept on top');
    await g.content.ev(`document.querySelector(${JSON.stringify(SPEAKER_NOTES)}).click()`, true);
    check(await waitFor(() => !speakerHwnd(), 10000), 'the same button closes them again');

    /** The pages still open for this window: its page (by URL) and the address bar (one per doc window). Pages
        only: a site's service worker outlives its page by design. */
    const pagesLeft = async (urlRe) =>
      (await targets())
        .filter((t) => t.type === 'page' && (urlRe.test(t.url) || /web-editor-toolbar\.html/.test(t.url)))
        .map((t) => t.url);

    // Closed in full screen: the frame remembered for the next window must be the normal one.
    const boundsFile = path.join(drv.userData, 'tagBrowser-gmist-local-bounds.json');
    await sleep(600); // the bounds save is debounced 400ms
    const savedNormal = fs.existsSync(boundsFile) ? fs.readFileSync(boundsFile, 'utf8') : null;
    check(!!savedNormal, `set up: the normal frame was saved (${savedNormal})`);
    await enterGmistFullScreen();
    const gmistRe = /^http:\/\/localhost:5173\//;
    // The positive control for the check after the close: both pages are listed while the window is open.
    const gmistOpen = await pagesLeft(gmistRe);
    check(gmistOpen.length === 2, `set up: the gmist window's page and address bar are listed (${JSON.stringify(gmistOpen)})`);
    PostMessageW(g.hwnd, WM_CLOSE, 0, 0);
    await sleep(1500);
    const savedAfter = fs.existsSync(boundsFile) ? fs.readFileSync(boundsFile, 'utf8') : null;
    check(savedAfter === savedNormal, `closed in full screen, the saved frame is still the normal one (${savedAfter})`);
    const gmistLeft = await waitFor(async () => {
      const left = await pagesLeft(gmistRe);
      return left.length ? null : left;
    }, 8000);
    check(!!gmistLeft, `closed, the gmist window's page and address bar close with it (${JSON.stringify(gmistLeft || (await pagesLeft(gmistRe)))})`);

    // Google Workspace: the same layout, on the page Google shows a signed-out profile.
    const gOpened = await drv.ev(
      `window.tagBrowser.openGoogleWorkspaceWindow({ url: 'https://docs.google.com/document/u/0/', label: ${JSON.stringify(GOOGLE_LABEL)} })`
    );
    const w = gOpened && gOpened.ok ? await openViews(GOOGLE_LABEL + ' — Google Workspace', /^https:\/\/[^/]*google\.com\//) : null;
    // Signed out, Google redirects to its sign-in page and on within it: wait until the page has stayed put.
    let lastHref = null;
    let stableSince = 0;
    const loaded =
      w &&
      (await waitFor(async () => {
        let href = null;
        try {
          href = await w.content.ev(`document.readyState === 'complete' ? location.href : null`);
        } catch (_) {}
        if (!href || href !== lastHref) {
          lastHref = href;
          stableSince = Date.now();
          return false;
        }
        return Date.now() - stableSince > 2500;
      }, 45000));
    if (!loaded) {
      out(`  NOT RUN the Google Workspace half: no Google page loaded (${JSON.stringify(gOpened)}); is the network up?`);
    } else {
      const gBefore = await measure(w);
      check(gBefore.bar.vis === 'visible' && !gBefore.page.fs, `Google, before: the address bar shows (${gBefore.bar.vis})`);
      await w.content.ev(`document.documentElement.requestFullscreen().then(() => true, (e) => String(e))`, true);
      await fullScreenIs(w, true);
      await settleLayout();
      expectFull(await measure(w), 'Google full screen');
      await pressEsc(w);
      await fullScreenIs(w, false);
      await settleLayout();
      expectNormal(await measure(w), gBefore, 'Google, after Esc');
      const googleRe = /^https:\/\/[^/]*google\.com\//;
      const googleOpen = await pagesLeft(googleRe);
      check(googleOpen.length === 2, `set up: the Google window's page and address bar are listed (${JSON.stringify(googleOpen)})`);
      PostMessageW(w.hwnd, WM_CLOSE, 0, 0);
      const googleLeft = await waitFor(async () => {
        const left = await pagesLeft(googleRe);
        return left.length ? null : left;
      }, 8000);
      check(!!googleLeft, `closed, the Google window's page and address bar close with it (${JSON.stringify(googleLeft || (await pagesLeft(googleRe)))})`);
    }
  } catch (e) {
    failures.push('threw: ' + (e && e.stack ? e.stack : e));
    out(String(e && e.stack ? e.stack : e));
  } finally {
    for (const v of views) v.close();
    if (drv) await drv.close();
    try { fs.rmSync(DECK_DIR, { recursive: true, force: true }); } catch (_) {}
  }
  out(failures.length ? `\nhtml-fullscreen: ${failures.length} failure(s)` : '\nhtml-fullscreen: all checks passed');
  process.exit(failures.length ? 1 : 0);
})();
