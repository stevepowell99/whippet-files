'use strict';

/* Whippet's file reader for search inside files: the line of a file that the words matched, for its row and the
   Viewer. It runs as a Node child process of its own (contentSnippet in main.js), so reading and matching never
   hold up the main process: matching a 14 MB text file took 270 ms of main's time, and a long or broken PDF can
   take seconds. Not an Electron utility process, which PDF.js takes for a browser and refuses without a web
   worker. Text is read as UTF-8, Word through word-extractor, and PDFs through Mozilla's PDF.js, a page at a
   time, stopping at the first line holding every word. PDF.js warns at load that it cannot draw pages without
   its optional canvas library; Whippet only reads text, so the library is not shipped. */

const fs = require('fs').promises;
const path = require('path');
const { foldTerms, matchLineIn, snippetAround } = require('./content-snippet');

let pdfjsLoad = null;
const pdfjs = () => (pdfjsLoad ||= import('pdfjs-dist/legacy/build/pdf.mjs'));
/* Character maps let PDF.js turn the text of many Chinese, Japanese and Korean PDFs into Unicode. */
/* PDF.js takes these folders as URLs ending in /, and Node reads C:/... paths as they are. */
const pdfjsFolder = (name) => path.join(__dirname, 'node_modules', 'pdfjs-dist', name).replace(/\\/g, '/') + '/';
const PDFJS_DATA = { cMapUrl: pdfjsFolder('cmaps'), cMapPacked: true, standardFontDataUrl: pdfjsFolder('standard_fonts') };

const MB = 1024 * 1024;

async function readFileHead(fp, n) {
  const fh = await fs.open(fp, 'r');
  try {
    const b = Buffer.alloc(n);
    const { bytesRead } = await fh.read(b, 0, n, 0);
    return b.subarray(0, bytesRead);
  } finally {
    await fh.close();
  }
}

async function pdfSnippet(fullPath, want, matchCase, matchAccents) {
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

/** Returns { ok, before, match, after } (the match as written in the file; a PDF adds `page`), or
    { ok: true, none: true }. */
async function contentSnippet({ fullPath, terms, matchCase, matchAccents }) {
  const fp = String(fullPath || '');
  const want = foldTerms(terms, matchCase, matchAccents);
  if (!fp || !want.length) return { ok: false, error: 'Missing path or terms' };
  const st = await fs.stat(fp);
  if (!st.isFile()) return { ok: false, error: 'Not a file' };
  let text;
  if (/\.(docx|doc)$/i.test(fp)) {
    if (st.size > 50 * MB) return { ok: false, error: 'Too large to read' };
    const WordExtractor = require('word-extractor');
    text = String((await new WordExtractor().extract(fp)).getBody() || '');
  } else {
    const head = await readFileHead(fp, 65536);
    if (head.subarray(0, 5).toString('latin1') === '%PDF-') {
      if (st.size > 100 * MB) return { ok: false, error: 'Too large to read' };
      return await pdfSnippet(fp, want, matchCase, matchAccents);
    }
    /* Only text is read as text: a file with a NUL byte near its start has no line to show. */
    if (head.includes(0)) return { ok: true, none: true, binary: true };
    if (st.size > 30 * MB) return { ok: false, error: 'Too large to read' };
    text = await fs.readFile(fp, 'utf8');
  }
  const m = matchLineIn(text, want, matchCase, matchAccents);
  const s = m && snippetAround(m.line, want, matchCase, matchAccents);
  return s ? { ok: true, ...s } : { ok: true, none: true };
}

process.on('message', async (m) => {
  const { id, req } = m || {};
  let res;
  try {
    res = await contentSnippet(req || {});
  } catch (err) {
    res = { ok: false, error: String((err && err.message) || err) };
  }
  if (process.connected) process.send({ id, res });
});
/* Main gone, reader gone. */
process.on('disconnect', () => process.exit(0));
