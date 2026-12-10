'use strict';

/* Search inside files: where a text matches the typed words. Main uses it for the line under a file's name
   (text and Word files), the PDF reader (pdf-text-worker.js) for PDFs, and the window to mark the words in the
   Viewer, so every place matches alike. Loaded with require() in Node and as a plain script in the window
   (window.ContentSnippet). */
(function (global) {
  /** Case and accents folded for matching, in any script: accents by Unicode decomposition, case by the locale. */
  function foldForMatch(s, matchCase, matchAccents) {
    let t = String(s);
    if (!matchAccents) t = t.normalize('NFD').replace(/\p{M}/gu, '');
    if (!matchCase) t = t.toLocaleLowerCase();
    return t;
  }

  /** The typed words (or phrases), folded for matching. */
  function foldTerms(terms, matchCase, matchAccents) {
    return (Array.isArray(terms) ? terms : []).map((t) => foldForMatch(t, matchCase, matchAccents)).filter(Boolean);
  }

  /** A text folded one character at a time, with each folded position's place in the text as written, so a
      match maps back even where folding changes the length (decomposed Hangul, a dotted capital I). */
  function foldWithMap(text, matchCase, matchAccents) {
    text = String(text);
    const parts = [];
    const origAt = [];
    for (let at = 0; at < text.length; ) {
      const c = text.charCodeAt(at);
      if (c < 0x80) {
        /* ASCII folds to itself, lower-cased: no Unicode call for most of most texts. */
        parts.push(!matchCase && c >= 65 && c <= 90 ? String.fromCharCode(c + 32) : text[at]);
        origAt.push(at);
        at++;
        continue;
      }
      const ch = String.fromCodePoint(text.codePointAt(at));
      const f = foldForMatch(ch, matchCase, matchAccents);
      for (let i = 0; i < f.length; i++) origAt.push(at);
      parts.push(f);
      at += ch.length;
    }
    origAt.push(text.length);
    return { folded: parts.join(''), origAt };
  }

  /** Every place in a text where one of the words occurs, as [start, end] in the text as written, in order and
      without overlaps. A long text is matched a line at a time, so only lines holding a word can need the
      per-character map. */
  function matchRanges(text, want, matchCase, matchAccents) {
    text = String(text);
    if (text.length <= 4096 || !text.includes('\n')) return matchRangesInLine(text, want, matchCase, matchAccents);
    const whole = foldForMatch(text, matchCase, matchAccents);
    if (!want.some((w) => whole.includes(w))) return [];
    const out = [];
    let at = 0;
    for (const ln of text.split('\n')) {
      for (const [s, e] of matchRangesInLine(ln, want, matchCase, matchAccents)) out.push([s + at, e + at]);
      at += ln.length + 1;
    }
    return out;
  }

  function matchRangesInLine(text, want, matchCase, matchAccents) {
    /* The text folded whole is a native call, so a text without any of the words costs little. The folded
       positions are the written ones when folding kept the length and each match folds back to its word;
       otherwise the slower per-character map places them. */
    const whole = foldForMatch(text, matchCase, matchAccents);
    if (!want.some((w) => whole.includes(w))) return [];
    const hits = [];
    for (const w of want) for (let i = whole.indexOf(w); i >= 0; i = whole.indexOf(w, i + w.length)) hits.push([i, w.length]);
    const same =
      whole.length === text.length && hits.every(([i, n]) => foldForMatch(text.slice(i, i + n), matchCase, matchAccents) === whole.slice(i, i + n));
    const found = [];
    if (same) {
      for (const [i, n] of hits) found.push([i, i + n]);
    } else {
      const { folded, origAt } = foldWithMap(text, matchCase, matchAccents);
      for (const w of want) {
        for (let i = folded.indexOf(w); i >= 0; i = folded.indexOf(w, i + w.length)) {
          found.push([origAt[i], origAt[Math.min(i + w.length, origAt.length - 1)]]);
        }
      }
    }
    found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const out = [];
    for (const r of found) if (r[1] > r[0] && (!out.length || r[0] >= out[out.length - 1][1])) out.push(r);
    return out;
  }

  /** The first line holding every word, else the first holding any: { line, all }, or null. */
  function matchLineIn(text, want, matchCase, matchAccents) {
    let any = null;
    for (const ln of String(text).split(/\r?\n/)) {
      const f = foldForMatch(ln, matchCase, matchAccents);
      const n = want.filter((w) => f.includes(w)).length;
      if (n === want.length) return { line: ln, all: true };
      if (n && any === null) any = ln;
    }
    return any === null ? null : { line: any, all: false };
  }

  /** The first matched words in a line, as written, with some text either side: { before, match, after, span },
      or null. The span runs from the first word found to the end of the last, as written, so a viewer can find
      that place in the file (a PDF's text fragment); a span over 150 characters is cut to the first word. */
  function snippetAround(line, want, matchCase, matchAccents) {
    const first = matchRanges(line, want, matchCase, matchAccents)[0];
    if (!first) return null;
    const [s, e] = first;
    const from = Math.max(0, s - 60);
    const to = Math.min(line.length, e + 140);
    const tidy = (x) => x.replace(/\s+/g, ' ');
    let spanEnd = e;
    for (const w of want) {
      const r = matchRanges(line, [w], matchCase, matchAccents)[0];
      if (r && r[1] > spanEnd) spanEnd = r[1];
    }
    if (spanEnd - s > 150) spanEnd = e;
    return {
      before: (from > 0 ? '…' : '') + tidy(line.slice(from, s)).replace(/^\s+/, ''),
      match: line.slice(s, e),
      after: tidy(line.slice(e, to)).replace(/\s+$/, '') + (to < line.length ? '…' : ''),
      span: tidy(line.slice(s, spanEnd)).trim(),
    };
  }

  const api = { foldForMatch, foldTerms, foldWithMap, matchRanges, matchLineIn, snippetAround };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else global.ContentSnippet = api;
})(typeof window !== 'undefined' ? window : globalThis);
