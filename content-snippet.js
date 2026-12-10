'use strict';

/* Search inside files: the line of a text that a search matched, for the row under a file's name. Shared by
   main (text and Word files) and the PDF reader (pdf-text-worker.js), so every kind of file matches alike. */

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

/** The first matched words in a line, as written, with some text either side: { before, match, after }, or null. */
function snippetAround(line, want, matchCase, matchAccents) {
  /* Fold one character at a time, so a position in the folded line maps back to the line as written even
     where folding changes the length (decomposed Hangul, a dotted capital I). */
  let folded = '';
  const origAt = [];
  let at = 0;
  for (const ch of Array.from(line)) {
    const f = foldForMatch(ch, matchCase, matchAccents);
    for (let i = 0; i < f.length; i++) origAt.push(at);
    folded += f;
    at += ch.length;
  }
  origAt.push(at);
  let best = -1;
  let bestLen = 0;
  for (const w of want) {
    const i = folded.indexOf(w);
    if (i >= 0 && (best < 0 || i < best)) {
      best = i;
      bestLen = w.length;
    }
  }
  if (best < 0) return null;
  const s = origAt[best];
  const e = origAt[Math.min(best + bestLen, origAt.length - 1)];
  const from = Math.max(0, s - 60);
  const to = Math.min(line.length, e + 140);
  const tidy = (x) => x.replace(/\s+/g, ' ');
  return {
    before: (from > 0 ? '…' : '') + tidy(line.slice(from, s)).replace(/^\s+/, ''),
    match: line.slice(s, e),
    after: tidy(line.slice(e, to)).replace(/\s+$/, '') + (to < line.length ? '…' : ''),
  };
}

module.exports = { foldForMatch, foldTerms, matchLineIn, snippetAround };
