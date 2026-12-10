'use strict';

/* Whippet's PDF reader for search inside files. It runs as a Node child process of its own (pdfSnippet in
   main.js), so a long or broken PDF never holds up the main process; not an Electron utility process, which
   PDF.js takes for a browser and refuses without a web worker. Mozilla's PDF.js reads the text a page
   at a time, and the reader stops at the first line holding every word. PDF.js warns at load that it cannot
   draw pages without its optional canvas library; Whippet only reads text, so the library is not shipped. */

const fs = require('fs').promises;
const path = require('path');
const { foldTerms, matchLineIn, snippetAround } = require('./content-snippet');

let pdfjsLoad = null;
const pdfjs = () => (pdfjsLoad ||= import('pdfjs-dist/legacy/build/pdf.mjs'));
/* Character maps let PDF.js turn the text of many Chinese, Japanese and Korean PDFs into Unicode. */
/* PDF.js takes these folders as URLs ending in /, and Node reads C:/... paths as they are. */
const pdfjsFolder = (name) => path.join(__dirname, 'node_modules', 'pdfjs-dist', name).replace(/\\/g, '/') + '/';
const PDFJS_DATA = { cMapUrl: pdfjsFolder('cmaps'), cMapPacked: true, standardFontDataUrl: pdfjsFolder('standard_fonts') };

async function pdfSnippet({ fullPath, terms, matchCase, matchAccents }) {
  const want = foldTerms(terms, matchCase, matchAccents);
  if (!want.length) return { ok: false, error: 'Missing terms' };
  const lib = await pdfjs();
  const data = new Uint8Array(await fs.readFile(fullPath));
  const task = lib.getDocument({ data, ...PDFJS_DATA, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const doc = await task.promise;
    let found = null;
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      page.cleanup();
      let text = '';
      for (const item of content.items) text += (item.str || '') + (item.hasEOL ? '\n' : '');
      const m = matchLineIn(text, want, matchCase, matchAccents);
      if (m && (m.all || !found)) found = { page: p, line: m.line };
      if (m && m.all) break;
    }
    const s = found && snippetAround(found.line, want, matchCase, matchAccents);
    return s ? { ok: true, page: found.page, ...s } : { ok: true, none: true };
  } finally {
    await task.destroy();
  }
}

process.on('message', async (m) => {
  const { id, req } = m || {};
  let res;
  try {
    res = await pdfSnippet(req || {});
  } catch (err) {
    res = { ok: false, error: String((err && err.message) || err) };
  }
  if (process.connected) process.send({ id, res });
});
/* Main gone, reader gone. */
process.on('disconnect', () => process.exit(0));
