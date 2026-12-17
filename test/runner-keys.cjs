// Runner's keys and what they show, driven with real key and mouse events over CDP:
//   - a setting that differs from Runner's defaults shows as a chip under the box, and its x (or Reset all)
//     puts the default back; with the defaults there are no chips; a click on the sort chip lists the other
//     sort orders, and a pick switches to it; a click on an on/off chip lists the switches of its kind and
//     stays open while they are set;
//   - Ctrl+Shift+F searches inside files: the words go to Everything as content terms, the chip says when the
//     folder is outside the content index, and the matching line folds case and accents in any script; with the
//     switch off, a word that few names match is looked for inside files too, and one that many match is not;
//   - checkboxes come back once two or more rows are checked (Shift+Down), and Esc drops them again;
//   - Enter straight after typing, inside the search's wait, acts on the new search's top row, not on the
//     row that was selected before;
//   - typing with the focus off the box goes into the box;
//   - a held Backspace that runs past the text keeps the folder, while a fresh press drops it;
//   - Ctrl held alone numbers the rows on screen and Ctrl+2 opens the second;
//   - PageDown, Ctrl+End and Ctrl+Home move by a page, to the end and back;
//   - Tab and Shift+Tab move between the box and the list, as in Everything, and Space in the list toggles
//     the row's check; Right and Left still go into a folder and back, and Right on a file pressed straight after
//     typing goes to the folder holding the new search's top row, with that file selected;
//   - Alt+P, the Viewer button and the options panel's The Viewer hide and show the Viewer; ? in an empty box opens Help at Runner's keys, drawn from the table;
//   - the back and forward arrows in the box go through earlier searches as Alt+Left and Alt+Right do, each live only where there is somewhere to go;
//   - Alt+Home clears the text, the folder and every filter; Ctrl+Shift+Home clears the folder and every filter but keeps the text;
//   - Ctrl+M sorts by date and again back to smart;
//   - F1 and the / command Help open Help on Get started, ? on the Keys tab, the Settings link on Setting up;
//   - an AppData or ProgramData file ranks below an equally named file elsewhere;
//   - Esc steps through the selection, the text and the folder, then hides TagFox.
//
// Run: node test/runner-keys.cjs

const fs = require('fs');
const path = require('path');
const { connect, APP_DIR, sleep, makeCdp, httpGet } = require('./harness.cjs');

/** A small valid PDF: one array of Latin-1 lines per page, in Helvetica. */
function tinyPdf(pages) {
  const n = pages.length;
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  pages.forEach((lines, i) => {
    const text = 'BT /F1 12 Tf 72 720 Td 14 TL ' + lines.map((l) => '(' + l.replace(/[\\()]/g, '\\$&') + ') Tj T*').join(' ') + ' ET';
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${Buffer.byteLength(text, 'latin1')} >>\nstream\n${text}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const at = [];
  objs.forEach((o, i) => {
    at.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function main() {
  const failures = [];
  const check = (ok, label) => {
    console.log(`  ${ok ? 'PASS' : 'FAIL'} ${label}`);
    if (!ok) failures.push(label);
  };
  const tag = 'rk' + process.pid;
  const root = path.join(APP_DIR, '_tmp', 'runner-keys-' + process.pid);
  const many = path.join(root, 'many');
  const race = path.join(root, 'racefolder' + tag);
  const alpha = path.join(root, 'alphadir');
  fs.mkdirSync(alpha, { recursive: true });
  fs.mkdirSync(race, { recursive: true });
  for (let i = 1; i <= 40; i++) fs.mkdirSync(path.join(many, 'n' + String(i).padStart(2, '0')), { recursive: true });
  fs.writeFileSync(path.join(root, 'zeta.txt'), 'zeta\n');
  const rightFile = path.join(alpha, 'rightfile' + tag + '.txt');
  fs.writeFileSync(rightFile, 'right\n');
  // Same words in all three names; the AppData and ProgramData ones are the exact name, so only the penalty
  // puts them below the plain one.
  const appDir = path.join(process.env.LOCALAPPDATA || path.join(require('os').homedir(), 'AppData', 'Local'), 'TagFoxTest-' + process.pid);
  const progDir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'TagFoxTest-' + process.pid);
  fs.mkdirSync(appDir, { recursive: true });
  fs.mkdirSync(progDir, { recursive: true });
  const appFile = path.join(appDir, 'apdx' + tag + '.txt');
  const progFile = path.join(progDir, 'apdx' + tag + '.txt');
  const plainFile = path.join(root, 'apdx' + tag + ' notes.txt');
  fs.writeFileSync(appFile, 'app\n');
  fs.writeFileSync(progFile, 'prog\n');
  fs.writeFileSync(plainFile, 'plain\n');

  let drv;
  try {
    drv = await connect({ profile: 'tagfox-test-runner-keys', scope: root });
    console.log('Hook ready.');
    await drv.settle('startup');
    const key = async (k, code, vk, mods = 0, text, extra = {}) => {
      await drv.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods, text, ...extra });
      await drv.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
      await sleep(120);
    };
    const letter = (ch, mods = 0) => key(ch, 'Key' + ch.toUpperCase(), ch.toUpperCase().charCodeAt(0), mods, mods ? undefined : ch);
    const R = () => drv.T('runnerState');
    const norm = (p) => String(p || '').replace(/[\\/]+$/, '').toLowerCase();
    const focusBox = () => drv.ev(`(() => { const q = document.getElementById('query'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return 1; })()`);
    const click = async (selector) => {
      const c = await drv.ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      if (!c) return false;
      await drv.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c.x, y: c.y, button: 'left', clickCount: 1 });
      await drv.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c.x, y: c.y, button: 'left', clickCount: 1 });
      await sleep(150);
      return true;
    };
    const go = async (folder, query = '') => {
      await drv.T('configure', { rootFolder: folder });
      await drv.T('setQuery', query);
      await drv.T('runSearchNow');
      await drv.settle('go ' + path.basename(folder) + ' ' + query);
    };
    const waitRows = async (pred, label) => {
      for (let i = 0; i < 20; i++) {
        await drv.T('runSearchNow');
        await drv.settle(label);
        const s = await R();
        if (pred(s)) return s;
        await sleep(400);
      }
      return R();
    };

    await key('Shift', 'ShiftLeft', 16); // a hidden window runs no frames until its first input
    await go(root);
    await waitRows((s) => s.rows.some((r) => norm(r) === norm(race)), 'indexed');

    // Filter chips.
    let s = await R();
    const chipsShown = () => drv.ev(`(() => { const w = document.getElementById('runnerFilterChips'); return w && !w.classList.contains('d-none') && w.getBoundingClientRect().height > 0 ? Array.from(w.querySelectorAll('.tagfox-runner-filter-chip')).map((c) => c.dataset.filterId) : []; })()`);
    check(!s.chips.length && !(await chipsShown()).length, `with the defaults there are no filter chips (${s.chips.join(', ')})`);
    await focusBox();
    await letter('m', 2); // Ctrl+M: sort by date
    await drv.settle('ctrl m');
    s = await R();
    check(s.sort === 'date' && (await chipsShown()).includes('sort'), `Ctrl+M sorts by date and a chip says so (sort ${s.sort})`);
    await letter('r', 2); // Ctrl+R: the recency cycle, All to 1h
    await drv.settle('ctrl r');
    s = await R();
    const label = await drv.ev(`document.querySelector('#runnerFilterChips [data-filter-id="recency"]')?.textContent || ''`);
    check(s.recency === '1h' && /last hour/.test(label), `a recency filter shows as a chip ("${label}")`);
    await click('#runnerFilterChips [data-filter-id="recency"] .tagfox-runner-filter-chip-x');
    await drv.settle('chip x');
    s = await R();
    check(s.recency === 'all' && !s.chips.includes('recency') && s.chips.includes('sort'), `a chip's x resets only that filter (${s.chips.join(', ')})`);
    await letter('r', 2);
    await drv.settle('ctrl r again');
    await click('#runnerFilterChips .tagfox-runner-filter-reset');
    await drv.settle('reset all');
    s = await R();
    check(!s.chips.length && s.sort === 'smart' && s.recency === 'all', `Reset all puts every default back (${s.chips.join(', ')})`);
    await focusBox();
    await letter('m', 2);
    await letter('m', 2);
    await drv.settle('ctrl m twice');
    check((await R()).sort === 'smart', 'Ctrl+M again goes back to the smart order');

    // A click on a chip offers the other values of the same setting, and a pick switches to it.
    const panelItems = () => drv.ev(`(() => { const p = document.getElementById('runnerOptsPanel'); return p && !p.hidden ? { ids: Array.from(p.querySelectorAll('.tagfox-runner-cmd')).map((b) => b.dataset.cmdId), heads: p.querySelectorAll('.tagfox-runner-cmd-group').length } : null; })()`);
    await focusBox();
    await letter('m', 2);
    await drv.settle('ctrl m for chip menu');
    await click('#runnerFilterChips [data-filter-id="sort"] > span');
    let items = await panelItems();
    check(
      !!items && items.ids.length === 7 && items.ids.every((id) => id.startsWith('sort-')) && !items.heads,
      `a click on the sort chip lists only the sort orders (${items ? items.ids.join(', ') : 'panel shut'})`
    );
    await click('#runnerOptsPanel [data-cmd-id="sort-name"]');
    await drv.settle('chip menu pick');
    s = await R();
    const sortLabel = await drv.ev(`document.querySelector('#runnerFilterChips [data-filter-id="sort"]')?.textContent || ''`);
    check(s.sort === 'name' && /by name/.test(sortLabel) && !(await panelItems()), `picking one switches the sort and shuts the list ("${sortLabel}")`);
    await click('#runnerFilterChips [data-filter-id="sort"] > span');
    await click('#runnerFilterChips [data-filter-id="sort"] > span');
    check(!(await panelItems()), 'a second click on the chip shuts its list');
    await click('#runnerFilterChips [data-filter-id="sort"] > span');
    await click('#btnRunnerOpts');
    items = await panelItems();
    check(!!items && items.heads > 1, `the options button over a chip's list opens the whole panel (${items ? items.heads : 0} groups)`);
    await click('#btnRunnerOpts');
    await click('#runnerFilterChips [data-filter-id="sort"] .tagfox-runner-filter-chip-x');
    await drv.settle('sort chip x');
    check((await R()).sort === 'smart' && !(await panelItems()), 'the chip x still puts the default back');

    // An on/off chip lists the switches of its kind, and stays open while several are set.
    await focusBox();
    await key('.', 'Period', 190, 2); // Ctrl+.: show system files
    await drv.settle('ctrl dot');
    await click('#runnerFilterChips [data-filter-id="system"] > span');
    items = await panelItems();
    const showHide = ['system', 'tilde', 'temp', 'task-copies', 'hidden-until'];
    check(
      !!items && items.ids.length === showHide.length && showHide.every((id) => items.ids.includes(id)),
      `a click on Showing system files lists the show and hide switches (${items ? items.ids.join(', ') : 'panel shut'})`
    );
    await click('#runnerOptsPanel [data-cmd-id="tilde"]');
    await drv.settle('chip menu tilde');
    s = await R();
    items = await panelItems();
    check(s.chips.includes('tilde') && s.chips.includes('system') && !!items, `switching on Hide ~ paths there adds its chip and leaves the list open (${s.chips.join(', ')})`);
    await click('#runnerOptsPanel [data-cmd-id="tilde"]');
    await click('#runnerOptsPanel [data-cmd-id="system"]');
    await drv.settle('chip menu system off');
    s = await R();
    check(!s.chips.length && !(await panelItems()), `switching off the chip's own setting takes the chip and its list away (${s.chips.join(', ')})`);

    // Search inside files: Ctrl+Shift+F, the words sent as content terms, and the chip saying the test folder
    // is outside Everything's content index (it lies under the app's _tmp, which no index here covers).
    await focusBox();
    await key('F', 'KeyF', 70, 2 | 8);
    await drv.settle('ctrl shift f');
    await drv.T('setQuery', 'zeta -omega');
    await drv.T('runSearchNow');
    await drv.settle('inside query');
    s = await R();
    check(s.chips.includes('inside') && /content:"zeta"/.test(s.sent) && /!content:"omega"/.test(s.sent), `Ctrl+Shift+F searches inside files: the words go as content terms (${s.sent})`);
    await drv.T('setQuery', '"zeta eta" -"omega psi"');
    await drv.T('runSearchNow');
    await drv.settle('inside phrase');
    s = await R();
    check(/ content:"zeta eta" !content:"omega psi"/.test(s.sent), `a quoted phrase is looked for whole, as are its exclusions (${s.sent})`);
    await sleep(300);
    const insideLabel =await drv.ev(`document.querySelector('#runnerFilterChips [data-filter-id="inside"]')?.textContent || ''`);
    check(/:/.test(insideLabel), `the chip says when the folder is outside the content index ("${insideLabel}")`);
    const snipFile = path.join(root, 'snippet' + tag + '.txt');
    fs.writeFileSync(snipFile, 'first line\nLe rapport d’Évaluation   finale\n평가 보고서 끝\n', 'utf8');
    const snip = (terms, matchAccents = false) =>
      drv.ev(`window.tagBrowser.contentSnippet(${JSON.stringify({ fullPath: snipFile, terms, matchCase: false, matchAccents })})`);
    let sn = await snip(['evaluat']);
    check(sn && sn.match === 'Évaluat' && /rapport d’$/.test(sn.before) && /^ion finale$/.test(sn.after), `the matching line folds case and accents and keeps the text as written (${JSON.stringify(sn)})`);
    sn = await snip(['rapport d’evaluation']);
    check(sn && sn.match === 'rapport d’Évaluation', `a phrase is marked whole in the matching line (${JSON.stringify(sn)})`);
    sn = await snip(['보고']);
    check(sn && sn.match === '보고' && sn.before === '평가 ', `and finds words in other scripts (${JSON.stringify(sn)})`);
    sn = await snip(['evaluat'], true);
    check(sn && sn.none, `with Accents must match on, an unaccented word does not match (${JSON.stringify(sn)})`);
    // PDFs are read by PDF.js in a child process; a broken one, or any binary file, shows no line.
    const pdfFile = path.join(root, 'snippet' + tag + '.pdf');
    const badPdf = path.join(root, 'broken' + tag + '.pdf');
    const binFile = path.join(root, 'binary' + tag + '.dat');
    fs.writeFileSync(pdfFile, tinyPdf([['First page'], ['Second page', "Le rapport d'Évaluation finale"]]));
    fs.writeFileSync(badPdf, '%PDF-1.4\n1 0 obj (Evaluation report) Tj endobj\n', 'latin1');
    fs.writeFileSync(binFile, Buffer.concat([Buffer.from('evaluation '), Buffer.alloc(8), Buffer.from(' evaluation')]));
    const snipOf = (fullPath, terms) => drv.ev(`window.tagBrowser.contentSnippet(${JSON.stringify({ fullPath, terms, matchCase: false, matchAccents: false })})`);
    sn = await snipOf(pdfFile, ['evaluat']);
    check(sn && sn.match === 'Évaluat' && sn.page === 2 && /rapport d'$/.test(sn.before), `a PDF's matching line is read from its text, with its page (${JSON.stringify(sn)})`);
    sn = await snipOf(badPdf, ['evaluation']);
    check(sn && !sn.match, `a broken PDF shows no line, never its raw bytes (${JSON.stringify(sn)})`);
    sn = await snipOf(binFile, ['evaluation']);
    check(sn && sn.none, `nor does any other binary file (${JSON.stringify(sn)})`);
    // The Viewer opens a matched file at its first match, words marked, and scrolls only once per file and words;
    // a PDF opens at the page its line came from.
    const longMd = path.join(root, 'viewer' + tag + '.md');
    fs.writeFileSync(longMd, Array.from({ length: 150 }, (_, i) => `Line ${i + 1} of filler text.`).join('\n\n') + "\n\nLe rapport d'Évaluation finale.\n");
    const viewerHit = () => drv.ev(`(() => {
      const p = document.getElementById('mdFilePreview');
      const marks = p ? p.querySelectorAll('mark.tagfox-content-hit') : [];
      const m = marks[0];
      if (!m) return { marks: 0 };
      let sc = m.parentElement;
      while (sc && sc !== document.body && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
      const r = m.getBoundingClientRect();
      const c = sc && sc !== document.body ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      window.__hitScroller = sc;
      return { marks: marks.length, text: m.textContent, visible: r.top >= c.top && r.bottom <= c.bottom, top: sc ? sc.scrollTop : -1 };
    })()`);
    await drv.T('setQuery', 'evaluat');
    await drv.T('runSearchNow'); // typing searches a moment later, which would change what the Viewer shows
    await drv.settle('viewer words');
    await drv.T('selectViewerFile', longMd);
    await sleep(300);
    let vh = await viewerHit();
    check(vh.marks === 1 && vh.text === 'Évaluat' && vh.visible && vh.top > 0, `the Viewer opens a matched file at its first match, the words marked (${JSON.stringify(vh)})`);
    await drv.ev(`(window.__hitScroller.scrollTop = 0, 1)`);
    await drv.T('selectViewerFile', longMd);
    await sleep(300);
    vh = await viewerHit();
    check(vh.marks === 1 && vh.top === 0, `a refresh of the same file marks the words again but leaves the reader where they are (${JSON.stringify(vh)})`);
    // A text file over 2 MB shows only its beginning, read-only: drawn whole, a 14 MB one froze the window for 28 s.
    const bigTxt = path.join(root, 'big' + tag + '.txt');
    fs.writeFileSync(bigTxt, Array.from({ length: 60000 }, (_, i) => `Line ${i + 1} of a large text export, evaluation notes.`).join('\n'));
    await drv.T('selectViewerFile', bigTxt);
    let big = null;
    for (let i = 0; i < 20; i++) {
      await sleep(200);
      big = await drv.ev(`(() => { const p = document.getElementById('mdFilePreview'); return p && !p.closest('.d-none') ? { len: p.textContent.length, note: p.querySelector('p')?.textContent || '' } : null; })()`);
      if (big && big.len) break;
    }
    const bigSize = fs.statSync(bigTxt).size;
    check(!!big && big.len < bigSize / 2 && /read-only/.test(big.note), `a ${Math.round(bigSize / 1048576)} MB text file shows only its beginning, read-only (${JSON.stringify(big && { len: big.len, note: big.note })})`);
    fs.unlinkSync(bigTxt);
    // Where the viewer is, read from Chromium's PDF viewer in its own frame: its address alone proves nothing,
    // since the viewer reads the page and words only when the PDF loads.
    const filler = Array.from({ length: 40 }, (_, i) => 'Filler line ' + (i + 1));
    const viewerPdf = path.join(root, 'viewer' + tag + '.pdf');
    fs.writeFileSync(viewerPdf, tinyPdf([filler, filler, ["Le rapport d'Évaluation finale"], filler]));
    const pdfViewerPage = async () => {
      const list = JSON.parse(await httpGet(`http://127.0.0.1:${drv.port}/json/list`));
      const t = list.find((x) => /^chrome-extension:\/\/mhjfbmdgcfjbbpaeojofohoefgiehjai\//.test(x.url) && x.webSocketDebuggerUrl);
      if (!t) return 0;
      const c = makeCdp(t.webSocketDebuggerUrl);
      await c.ready;
      try {
        const r = await c.send('Runtime.evaluate', { returnByValue: true, expression: `(() => { const vp = document.querySelector('pdf-viewer')?.viewport_; return vp ? vp.getMostVisiblePage() + 1 : 0; })()` });
        return (r.result && r.result.value) || 0;
      } finally {
        c.close();
      }
    };
    await drv.T('selectViewerFile', viewerPdf);
    let pdfSrc = '';
    let pdfPage = 0;
    for (let i = 0; i < 30 && pdfPage !== 3; i++) {
      await sleep(250);
      pdfSrc = await drv.ev(`document.getElementById('pdfFrame')?.src || ''`);
      pdfPage = await pdfViewerPage().catch(() => 0);
    }
    check(
      /#page=3&/.test(pdfSrc) && /:~:text=%C3%89valuat$/.test(pdfSrc) && pdfPage === 3,
      `a matched PDF opens at the page its line came from, the words highlighted by the viewer (page ${pdfPage}, ${pdfSrc.replace(/^blob:[^#]*/, 'blob:…')})`
    );
    await drv.T('setQuery', '');
    for (const f of [pdfFile, badPdf, binFile, longMd, viewerPdf]) fs.unlinkSync(f);
    fs.unlinkSync(snipFile); // later checks count rows in this folder
    await focusBox();
    await key('F', 'KeyF', 70, 2 | 8);
    await drv.T('runSearchNow');
    await drv.settle('ctrl shift f off');
    s = await R();
    check(!s.chips.includes('inside') && !/content:/.test(s.sent), `Ctrl+Shift+F again goes back to names (${s.sent})`);
    // By itself: with the switch off, a word that five or fewer names match is looked for in the text too (this
    // folder is outside the content index, so it finds nothing and the empty list says it looked); a word that
    // more names match is not.
    await drv.T('setQuery', 'nomatch' + tag);
    await drv.T('runSearchNow');
    await drv.settle('inside by itself');
    s = await R();
    check(!s.chips.includes('inside') && !/content:/.test(s.sent) && s.sentInside.includes('content:"nomatch' + tag + '"'), `a word no name matches is looked for inside files too (${s.sentInside})`);
    let emptyNote = '';
    for (let i = 0; i < 10 && !emptyNote; i++) {
      await sleep(150);
      emptyNote = await drv.ev(`(() => { const el = document.getElementById('runnerEmptyNote'); return el && !el.classList.contains('d-none') ? el.textContent : ''; })()`);
    }
    check(/by name or inside files/.test(emptyNote) && /Inside files: this folder is not in the index/.test(emptyNote), `and the empty list says it looked there, and why it could find nothing ("${emptyNote}")`);
    await go(many, 'n');
    s = await R();
    check(s.rows.length > 5 && !s.sentInside, `with ${s.rows.length} names matching, the text is not searched ("${s.sentInside}")`);
    await go(root);
    await drv.T('setQuery', '');
    await drv.T('runSearchNow');
    await drv.settle('clear after inside');

    // Checkboxes once a multi-selection starts.
    const cbShown = () => drv.ev(`(() => { const td = document.querySelector('#tbody tr td.results-td-cb'); return !!td && getComputedStyle(td).display !== 'none' && td.getBoundingClientRect().width > 0; })()`);
    await focusBox();
    await key('ArrowDown', 'ArrowDown', 40);
    check(!(await cbShown()), 'one selected row shows no checkboxes');
    await key('ArrowDown', 'ArrowDown', 40, 8);
    await key('ArrowDown', 'ArrowDown', 40, 8);
    s = await R();
    check(s.checked >= 2 && (await cbShown()), `Shift+Down checks rows and the checkboxes appear (${s.checked} checked)`);
    await key('Escape', 'Escape', 27);
    s = await R();
    check(s.checked === 1 && s.escStep === 'checks' && !(await cbShown()), `Esc drops the multi-selection and the checkboxes (${s.checked} checked)`);

    // Enter inside the search's wait acts on the new search.
    /* Up or Down, whichever way alphadir is: folders made in the same few milliseconds do not keep one order. */
    for (let i = 0; i < 15; i++) {
      s = await R();
      if (norm(s.selected) === norm(alpha)) break;
      const at = (p) => s.rows.findIndex((r) => norm(r) === norm(p));
      if (at(alpha) >= 0 && at(alpha) < at(s.selected)) await key('ArrowUp', 'ArrowUp', 38);
      else await key('ArrowDown', 'ArrowDown', 40);
    }
    check(norm((await R()).selected) === norm(alpha), 'set up: a different folder is selected first');
    await drv.send('Input.insertText', { text: 'racefolder' + tag });
    await key('Enter', 'Enter', 13, 0, '\r');
    await drv.settle('race enter');
    s = await R();
    check(norm(s.scope) === norm(race), `Enter straight after typing goes to the typed folder (scope ${path.basename(s.scope)})`);

    // Typing with the focus off the box.
    await go(root);
    await drv.ev(`document.getElementById('resultsWrap').focus(); 1`);
    await letter('t');
    await letter('z');
    s = await R();
    const modal = await drv.ev(`!!document.querySelector('.modal.show')`);
    check(s.query === 'tz' && s.focusInBox && !modal, `letters typed off the box go into it and open nothing (box "${s.query}", dialog ${modal})`);

    // A held Backspace keeps the folder; a fresh press drops it.
    await go(alpha, 'ab');
    await focusBox();
    await key('Backspace', 'Backspace', 8);
    await key('Backspace', 'Backspace', 8, 0, undefined, { autoRepeat: true });
    await key('Backspace', 'Backspace', 8, 0, undefined, { autoRepeat: true });
    s = await R();
    check(s.query === '' && norm(s.scope) === norm(alpha), `a held Backspace stops at the empty box and keeps the folder (scope ${path.basename(s.scope)})`);
    await key('Backspace', 'Backspace', 8);
    await drv.settle('backspace fresh');
    check(!(await R()).scope, 'a fresh Backspace in the empty box drops the folder');

    await drv.T('configure', { rootFolder: many });
    await drv.T('runSearchNow');
    await drv.settle('many');

    // Ctrl held alone numbers the rows; Ctrl+2 opens the second (all folders here, so nothing launches).
    await waitRows((x) => x.rows.length >= 40, 'many');
    await focusBox();
    await drv.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 2 });
    /* The numbers come 450 ms into the hold; wait for them rather than look once, which a busy machine misses. */
    let hints = [];
    for (let i = 0; i < 20 && hints.length < 9; i++) {
      await sleep(100);
      hints = await drv.ev(`Array.from(document.querySelectorAll('#tbody tr[data-runner-n]')).map((tr) => tr.dataset.rowPath)`);
    }
    await drv.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 0 });
    await sleep(100);
    const hintsAfter = await drv.ev(`document.querySelectorAll('#tbody tr[data-runner-n]').length`);
    check(hints.length === 9 && hintsAfter === 0, `holding Ctrl numbers nine rows and letting go clears them (${hints.length}, then ${hintsAfter})`);
    await key('2', 'Digit2', 50, 2);
    await drv.settle('ctrl 2');
    s = await R();
    check(hints[1] && norm(s.scope) === norm(hints[1]), `Ctrl+2 opens the second row (scope ${path.basename(s.scope)})`);

    // Page and edge keys.
    await go(many);
    await waitRows((x) => x.rows.length >= 40, 'many again');
    await focusBox();
    await key('PageDown', 'PageDown', 34);
    s = await R();
    const iPage = s.rows.findIndex((r) => norm(r) === norm(s.selected));
    check(iPage > 3, `PageDown moves by a page (row ${iPage})`);
    await key('End', 'End', 35, 2);
    s = await R();
    check(norm(s.selected) === norm(s.rows[s.rows.length - 1]), 'Ctrl+End selects the last row');
    await key('Home', 'Home', 36, 2);
    s = await R();
    check(norm(s.selected) === norm(s.rows[0]) && s.focusInBox, 'Ctrl+Home selects the first row, and the box keeps the focus');

    // Tab between the box and the list, as in Everything; Space in the list checks the row.
    const first = s.selected;
    await key('Tab', 'Tab', 9);
    s = await R();
    check(s.focusInList && norm(s.selected) === norm(first), 'Tab moves the focus to the list, keeping the selection');
    // Home and End alone, in the list.
    await key('ArrowDown', 'ArrowDown', 40);
    await key('ArrowDown', 'ArrowDown', 40);
    await key('Home', 'Home', 36);
    s = await R();
    check(s.focusInList && norm(s.selected) === norm(first), 'Home in the list selects the first row');
    await key('End', 'End', 35);
    s = await R();
    check(s.focusInList && norm(s.selected) === norm(s.rows[s.rows.length - 1]), 'End in the list selects the last row');
    await key('Home', 'Home', 36);
    await key('ArrowDown', 'ArrowDown', 40);
    const before = (await R()).checked;
    await key(' ', 'Space', 32, 0, ' ');
    s = await R();
    check(s.focusInList && s.checked === before - 1 && s.query === '', `Space in the list unchecks the selected row (${before} then ${s.checked} checked, box "${s.query}")`);
    await key(' ', 'Space', 32, 0, ' ');
    check((await R()).checked === before, 'and checks it again');
    await key('Tab', 'Tab', 9, 8);
    s = await R();
    check(s.focusInBox, 'Shift+Tab goes back to the box');
    // Ctrl+↓ and Alt+↓ go from the box into the list as well, keeping the selection.
    for (const [name, mods] of [['Ctrl+↓', 2], ['Alt+↓', 1]]) {
      const sel = (await R()).selected;
      await key('ArrowDown', 'ArrowDown', 40, mods);
      s = await R();
      check(s.focusInList && norm(s.selected) === norm(sel), `${name} moves the focus to the list, keeping the selection`);
      await key('Tab', 'Tab', 9, 8);
    }
    check((await R()).focusInBox, 'and Shift+Tab goes back to the box');
    // Into a folder and back with the arrows still works from the box.
    await key('ArrowRight', 'ArrowRight', 39);
    await drv.settle('right');
    s = await R();
    const into = s.scope;
    await key('ArrowLeft', 'ArrowLeft', 37);
    await drv.settle('left');
    s = await R();
    check(norm(into) !== norm(many) && norm(s.scope) === norm(many), `Right goes into the folder and Left back up (${path.basename(into)})`);
    // Left with the focus on neither the box nor the list (a button pressed last, say) goes up too.
    await key('ArrowRight', 'ArrowRight', 39);
    await drv.settle('right again');
    const intoAgain = (await R()).scope;
    await drv.ev(`document.activeElement && document.activeElement.blur(); 1`);
    await key('ArrowLeft', 'ArrowLeft', 37);
    await drv.settle('left off the box');
    s = await R();
    check(norm(intoAgain) !== norm(many) && norm(s.scope) === norm(many), `Left with the focus off the box and the list goes up (${path.basename(intoAgain)})`);
    // Right on a file, straight after typing (inside the search's wait): the folder holding the new top row.
    await go(root, 'rightfile' + tag);
    s = await waitRows((x) => x.rows.some((r) => norm(r) === norm(rightFile)), 'right file indexed');
    check(s.rows.some((r) => norm(r) === norm(rightFile)), 'set up: the file in a subfolder is found');
    await go(root);
    await focusBox();
    await drv.send('Input.insertText', { text: 'rightfile' + tag });
    await key('ArrowRight', 'ArrowRight', 39);
    await drv.settle('right on a file');
    s = await R();
    check(norm(s.scope) === norm(alpha) && norm(s.selected) === norm(rightFile) && s.query === '', `Right on a file goes to its folder with it selected (scope ${path.basename(s.scope)}, selected ${path.basename(s.selected || '')}, box "${s.query}")`);

    // Alt+P hides and shows the Viewer.
    const viewerShown = () => drv.ev(`getComputedStyle(document.getElementById('propsAside')).display !== 'none'`);
    check(await viewerShown(), 'set up: the Viewer is showing');
    await letter('p', 1);
    s = await R();
    check(s.viewerOff && !(await viewerShown()), 'Alt+P hides the Viewer');
    await letter('p', 1);
    s = await R();
    check(!s.viewerOff && (await viewerShown()), 'Alt+P again shows it');
    // The same toggle by mouse: the button at the right of the search box, and the / command in the options panel.
    const viewerBtn = () => drv.ev(`(() => { const b = document.getElementById('btnRunnerViewer'); return b && { pressed: b.getAttribute('aria-pressed'), loud: b.classList.contains('tagfox-runner-opts-btn--changed'), visible: b.getBoundingClientRect().width > 0 }; })()`);
    let vb = await viewerBtn();
    check(vb && vb.visible && vb.pressed === 'true' && !vb.loud, `the Viewer button shows, pressed and faint (${JSON.stringify(vb)})`);
    await drv.ev(`document.getElementById('btnRunnerViewer').click()`);
    vb = await viewerBtn();
    check(!(await viewerShown()) && vb.pressed === 'false' && vb.loud, `clicking it hides the Viewer and it stops being faint (${JSON.stringify(vb)})`);
    await drv.ev(`document.getElementById('btnRunnerOpts').click()`);
    const viewerCmdOn = await drv.ev(`(() => { const b = document.querySelector('#runnerOptsPanel [data-cmd-id="viewer"]'); return b ? !!b.querySelector('.fa-check') : null; })()`);
    check(viewerCmdOn === false, `the options panel lists The Viewer, unticked while it is hidden (${viewerCmdOn})`);
    await drv.ev(`document.querySelector('#runnerOptsPanel [data-cmd-id="viewer"]').click()`);
    check(await viewerShown(), 'clicking The Viewer in the options panel shows it again');
    await drv.ev(`document.getElementById('btnRunnerOpts').click()`);

    // Back and forward: Alt+Left and Alt+Right, and the two arrows in the box, which are live only where there is somewhere to go.
    const nav = () => drv.ev(`(() => { const b = document.getElementById('btnSearchBack'), f = document.getElementById('btnSearchForward'); return { back: !b.disabled, fwd: !f.disabled, visible: b.getBoundingClientRect().width > 0 && f.getBoundingClientRect().width > 0, before: b.getBoundingClientRect().right <= document.getElementById('btnRunnerViewer').getBoundingClientRect().left + 1 }; })()`);
    await go(alpha);
    await drv.T('commitHistory');
    await go(many);
    await drv.T('commitHistory');
    let n = await nav();
    check(n.visible && n.before && n.back && !n.fwd, `the back and forward arrows sit in the box before the Viewer button; at the newest search only back is live (${JSON.stringify(n)})`);
    await focusBox();
    await click('#btnSearchBack');
    await drv.settle('back button');
    s = await R();
    n = await nav();
    const boxKeptFocus = await drv.ev(`document.activeElement === document.getElementById('query')`);
    check(norm(s.scope) === norm(alpha) && n.fwd && boxKeptFocus, `clicking back returns to the search before, forward comes alive and the box keeps the focus (${path.basename(s.scope)}, ${JSON.stringify(n)})`);
    await click('#btnSearchForward');
    await drv.settle('forward button');
    s = await R();
    n = await nav();
    check(norm(s.scope) === norm(many) && n.back && !n.fwd, `clicking forward goes on again, and forward is spent (${path.basename(s.scope)}, ${JSON.stringify(n)})`);
    await key('ArrowLeft', 'ArrowLeft', 37, 1);
    await drv.settle('alt left');
    s = await R();
    n = await nav();
    check(norm(s.scope) === norm(alpha) && n.fwd, `Alt+Left does the same as the back arrow, and the arrows follow it (${path.basename(s.scope)}, ${JSON.stringify(n)})`);
    await key('ArrowRight', 'ArrowRight', 39, 1);
    await drv.settle('alt right');

    // Alt+O: the options panel, worked from the keyboard.
    const opts = () => drv.ev(`(() => { const p = document.getElementById('runnerOptsPanel'); const a = p && p.querySelector('.tagfox-runner-cmd--active'); return { open: !!p && !p.hidden, active: a ? a.dataset.cmdId : null, activeOn: !!(a && a.querySelector('.fa-check')) }; })()`);
    await focusBox();
    await letter('o', 1);
    let o = await opts();
    check(o.open && o.active === 'sort-smart', `Alt+O opens the options with the first one chosen (${JSON.stringify(o)})`);
    await key('ArrowDown', 'ArrowDown', 40);
    await key('ArrowDown', 'ArrowDown', 40);
    await key('ArrowDown', 'ArrowDown', 40);
    await key('Enter', 'Enter', 13, 0, '\r');
    await drv.settle('alt o enter');
    o = await opts();
    s = await R();
    check(o.open && o.active === 'sort-name' && o.activeOn && s.sort === 'name', `Down three times and Enter switches on Sort by name, leaving the panel open (${JSON.stringify(o)}, sort ${s.sort})`);
    const beforeEsc = await R();
    await key('Escape', 'Escape', 27);
    s = await R();
    check(!(await opts()).open && s.query === beforeEsc.query && s.scope === beforeEsc.scope, 'Esc closes the options and nothing else');
    await letter('o', 1);
    await letter('o', 1);
    check(!(await opts()).open, 'Alt+O again closes them');
    await letter('m', 2); // Ctrl+M twice: by date, then back to the smart order
    await letter('m', 2);
    await drv.settle('ctrl m from name');
    check((await R()).sort === 'smart', 'set up: back to the smart order');

    // ? in an empty box: Help at Runner's keys, drawn from the key table.
    await drv.T('setQuery', '');
    await drv.settle('empty box');
    await focusBox();
    await key('?', 'Slash', 191, 8, '?');
    await sleep(500);
    const keysHelp = await drv.ev(`(() => { const t = document.getElementById('runnerKeysTable'); const tab = document.querySelector('#helpModalTabs .nav-link.active')?.dataset.helpTab; return { tab, rows: t ? t.querySelectorAll('tbody tr').length : 0, altP: !!t && /Alt\\+P/.test(t.textContent.replace(/\\s+/g, '')) }; })()`);
    check(keysHelp.tab === 'runner' && keysHelp.rows > 20 && keysHelp.altP, `? opens Help at Runner's keys (${JSON.stringify(keysHelp)})`);
    await drv.ev(`bootstrap.Modal.getInstance(document.getElementById('helpModal'))?.hide(); 1`);
    // Wait for the fade to finish: under a loaded suite, F1 during it once left Help on the Runner tab.
    for (let i = 0; i < 40 && await drv.ev(`(() => { const m = document.getElementById('helpModal'); return m.classList.contains('show') || m.style.display === 'block'; })()`); i++) await sleep(100);

    // F1 opens Help on Get started (after ?, so the Keys tab is the one last shown).
    await key('F1', 'F1', 112);
    await sleep(500);
    const helpTab = await drv.ev(`document.querySelector('#helpModalTabs .nav-link.active')?.dataset.helpTab || ''`);
    check(helpTab === 'essentials', `F1 opens Help on Get started (${helpTab})`);
    // Every tab shows text of its own (a broken help:tab marker leaves a pane empty).
    const panes = await drv.ev(`(async () => {
      const out = [];
      for (const b of document.querySelectorAll('#helpModalTabs [data-help-tab]')) {
        bootstrap.Tab.getOrCreateInstance(b).show();
        await new Promise((r) => setTimeout(r, 200));
        const pane = document.querySelector(b.dataset.bsTarget);
        out.push({ id: b.dataset.helpTab, shown: !!pane && pane.classList.contains('active'), chars: pane ? pane.innerText.trim().length : 0 });
      }
      return out;
    })()`);
    check(panes.length >= 5 && panes.every((p) => p.shown && p.chars > 200), `every Help tab shows its own text (${panes.map((p) => p.id + ':' + p.chars).join(', ')})`);
    await drv.ev(`bootstrap.Modal.getInstance(document.getElementById('helpModal'))?.hide(); 1`);
    await sleep(500);
    // The Settings link "Get Everything 1.5" opens Help on Setting up, not on the keys.
    await drv.ev(`document.getElementById('btnEverythingHttpSetupHelp').click(); 1`);
    await sleep(500);
    const setupTab = await drv.ev(`document.querySelector('#helpModalTabs .nav-link.active')?.dataset.helpTab || ''`);
    check(setupTab === 'installation', `the Everything setup link opens Help on Setting up (${setupTab})`);
    await drv.ev(`bootstrap.Modal.getInstance(document.getElementById('helpModal'))?.hide(); 1`);
    await sleep(500);
    // The / command Help opens on Get started, like F1 (after the setup link, so Setting up was last shown).
    await drv.T('setQuery', '');
    await drv.settle('empty box for /help');
    await focusBox();
    await key('/', 'Slash', 191, 0, '/');
    await drv.send('Input.insertText', { text: 'help' });
    await sleep(300);
    s = await R();
    check(s.cmdListOpen && s.cmdMatches[0] === 'help', `/help offers Help first (${(s.cmdMatches || []).slice(0, 3).join(', ')})`);
    await key('Enter', 'Enter', 13, 0, '\r');
    await sleep(500);
    const slashHelpTab = await drv.ev(`document.querySelector('#helpModalTabs .nav-link.active')?.dataset.helpTab || ''`);
    const slashHelpOpen = await drv.ev(`document.getElementById('helpModal').classList.contains('show')`);
    check(slashHelpOpen && slashHelpTab === 'essentials', `the / command Help opens Help on Get started (${slashHelpOpen ? slashHelpTab : 'not open'})`);
    await drv.ev(`bootstrap.Modal.getInstance(document.getElementById('helpModal'))?.hide(); 1`);
    await sleep(500);

    // AppData and ProgramData rank lower.
    await go('', 'apdx' + tag);
    s = await waitRows((x) => [appFile, progFile, plainFile].every((f) => x.rows.some((r) => norm(r) === norm(f))), 'appdata');
    const iApp = s.rows.findIndex((r) => norm(r) === norm(appFile));
    const iProg = s.rows.findIndex((r) => norm(r) === norm(progFile));
    const iPlain = s.rows.findIndex((r) => norm(r) === norm(plainFile));
    check(iApp >= 0 && iPlain >= 0 && iPlain < iApp, `an AppData file ranks below the same name elsewhere (plain ${iPlain}, AppData ${iApp})`);
    check(iProg >= 0 && iPlain >= 0 && iPlain < iProg, `a ProgramData file ranks below the same name elsewhere (plain ${iPlain}, ProgramData ${iProg})`);
    await go(appDir, 'apdx' + tag);
    s = await R();
    check(norm(s.rows[0]) === norm(appFile), 'inside an AppData folder nothing is pushed down');
    await go(progDir, 'apdx' + tag);
    s = await R();
    check(norm(s.rows[0]) === norm(progFile), 'inside a ProgramData folder nothing is pushed down');

    // Alt+Left and Alt+Right step through searches, each with its text and its folder.
    await go(root, 'firstword');
    await drv.T('commitHistory');
    await go(alpha, 'runnerword');
    await drv.T('commitHistory');
    await focusBox();
    await key('ArrowLeft', 'ArrowLeft', 37, 1);
    await drv.settle('alt left');
    s = await R();
    check(s.query === 'firstword' && norm(s.scope) === norm(root), `Alt+Left brings back the search before, with its text and folder (box "${s.query}")`);
    await key('ArrowRight', 'ArrowRight', 39, 1);
    await drv.settle('alt right');
    s = await R();
    check(s.query === 'runnerword' && norm(s.scope) === norm(alpha), `Alt+Right goes forward again (box "${s.query}")`);

    // Alt+Home starts again: no text, no folder, no filters.
    await go(alpha, 'qq');
    await focusBox();
    await letter('m', 2);
    await drv.settle('sort for alt home');
    await key('Home', 'Home', 36, 1);
    await drv.settle('alt home');
    s = await R();
    check(s.query === '' && !s.scope && !s.chips.length && s.sort === 'smart', `Alt+Home clears the text, the folder and the filters (${s.chips.join(', ')})`);

    // Ctrl+Shift+Home: the same text, everywhere, with no filters.
    await go(alpha, 'qq');
    await focusBox();
    await letter('m', 2);
    await drv.settle('sort for ctrl shift home');
    await key('Home', 'Home', 36, 2 | 8);
    await drv.settle('ctrl shift home');
    s = await R();
    check(s.query === 'qq' && !s.scope && !s.chips.length && s.sort === 'smart', `Ctrl+Shift+Home keeps the text and clears the folder and the filters (box "${s.query}", ${s.chips.join(', ')})`);

    // Esc: text, folder, then hide.
    await go(alpha, 'qq');
    await focusBox();
    await key('Escape', 'Escape', 27);
    s = await R();
    check(s.escStep === 'text' && s.query === '' && norm(s.scope) === norm(alpha), 'Esc clears the text first');
    await key('Escape', 'Escape', 27);
    await drv.settle('esc folder');
    s = await R();
    check(s.escStep === 'folder' && !s.scope, 'then the folder');
    await key('Escape', 'Escape', 27);
    s = await R();
    check(s.escStep === 'hide', 'then hides TagFox');
  } catch (e) {
    failures.push('threw: ' + (e && e.stack ? e.stack : e));
    console.error(e);
  } finally {
    if (drv) await drv.close();
    for (const d of [root, appDir, progDir]) {
      try {
        fs.rmSync(d, { recursive: true, force: true });
      } catch (_) {}
    }
  }
  if (failures.length) {
    console.log(`\nrunner-keys: ${failures.length} failure(s)`);
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
  console.log('\nrunner-keys: all checks passed');
}

main();
