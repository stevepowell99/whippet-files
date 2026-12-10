// Search inside files against this machine's own Everything content index, end to end: a word fragment with no
// folder finds files by their text, the rows show the line each matched, and the chip reports no gap.
// By hand only, since it needs Everything's content indexing on (Options, Indexes, Content) and a fragment
// that occurs in the indexed files; nothing is written.
//
// Run: node test/manual-content-search.cjs [fragment]   (default "valuati")

const { connect, sleep } = require('./harness.cjs');

async function main() {
  const fragment = process.argv[2] || 'valuati';
  const failures = [];
  const check = (ok, label) => {
    console.log(`  ${ok ? 'PASS' : 'FAIL'} ${label}`);
    if (!ok) failures.push(label);
  };
  let drv;
  try {
    drv = await connect({ profile: 'tagfox-test-content-search' });
    await drv.settle('startup');
    const ix = await drv.ev(`window.tagBrowser.everythingContentIndex()`);
    check(ix && ix.ok && ix.enabled, `Everything's content index is on (${JSON.stringify(ix && { enabled: ix.enabled, folders: ix.folders, files: ix.files })})`);
    await drv.T('configure', { rootFolder: '' });
    await drv.T('setScope', '');
    await drv.ev(`(() => { localStorage.setItem('tagBrowserRunnerContentSearch', '1'); return 1; })()`);
    await drv.T('setQuery', fragment);
    const t0 = Date.now();
    await drv.T('runSearchNow');
    await drv.settle('content search');
    const ms = Date.now() - t0;
    const s = await drv.T('runnerState');
    check(s.rows.length > 0 && /content:/.test(s.sent), `"${fragment}" with no folder finds files by their text: ${s.rows.length} rows in ${ms} ms (${s.sent})`);
    let snips = [];
    for (let i = 0; i < 20; i++) {
      snips = await drv.ev(`Array.from(document.querySelectorAll('#tbody .tagfox-content-snippet:not(.d-none)')).slice(0, 5).map((el) => el.textContent)`);
      if (snips.length >= Math.min(3, s.rows.length)) break;
      await sleep(250);
    }
    check(snips.length > 0, `rows show the line each matched (${snips.length} shown, first: ${JSON.stringify(snips[0] || '')})`);

    // PDFs only: the lines come from PDF.js, with their page, for the rows on screen and not the hundredth.
    await drv.T('setQuery', '.pdf ' + fragment);
    const p0 = Date.now();
    await drv.T('runSearchNow');
    await drv.settle('pdf content search');
    const sp = await drv.T('runnerState');
    let pdfSnips = [];
    let pdfMs = 0;
    for (let i = 0; i < 60; i++) {
      pdfSnips = await drv.ev(`Array.from(document.querySelectorAll('#tbody .tagfox-content-snippet:not(.d-none)')).map((el) => el.textContent)`);
      pdfMs = Date.now() - p0;
      if (pdfSnips.length >= Math.min(5, sp.rows.length)) break;
      await sleep(250);
    }
    check(pdfSnips.length > 0 && pdfSnips.every((t) => /^p\. \d+/.test(t)), `PDF rows show their line with its page: ${pdfSnips.length} within ${pdfMs} ms of the search (first: ${JSON.stringify(pdfSnips[0] || '')})`);
    const far = await drv.ev(`(() => { const els = document.querySelectorAll('#tbody .tagfox-content-snippet'); const last = els[els.length - 1]; return { drawn: els.length, lastShown: !!last && !last.classList.contains('d-none') }; })()`);
    check(far.drawn < 20 || !far.lastShown, `rows far below the screen are not read (${far.drawn} drawn, last one read: ${far.lastShown})`);
    const label = await drv.ev(`document.querySelector('#runnerFilterChips [data-filter-id="inside"]')?.textContent || ''`);
    check(label === 'Searching inside files', `searching everywhere, the chip reports no gap ("${label}")`);
  } catch (err) {
    failures.push('error: ' + ((err && err.message) || err));
    console.log('  ERROR', err);
  } finally {
    if (drv) await drv.close();
  }
  console.log(failures.length ? `\nmanual-content-search: ${failures.length} failed` : '\nmanual-content-search: all checks passed');
  process.exit(failures.length ? 1 : 0);
}

main();
