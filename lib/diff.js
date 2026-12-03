// Word-by-word differences between two texts, for "Review & publish".
// Returns HTML: unchanged words as-is, removed words in <del>, added words
// in <ins>. Everything is escaped. Very long texts fall back to
// "whole box replaced" so the page stays fast.
const { esc } = require('./rich');

const tokens = s => String(s || '').split(/(\s+)/).filter(t => t !== '');

function wordDiff(before, after) {
  const a = tokens(before), b = tokens(after);
  if (a.length * b.length > 4_000_000) {
    return `<del>${esc(before)}</del> <ins>${esc(after)}</ins>`;
  }
  // Longest common subsequence table (lengths), from the end.
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const out = [];
  const push = (kind, t) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += t; else out.push({ kind, text: t });
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { push('del', a[i]); i++; }
    else { push('ins', b[j]); j++; }
  }
  while (i < n) push('del', a[i++]);
  while (j < m) push('ins', b[j++]);
  return out.map(p => (p.kind === 'same' ? esc(p.text) : `<${p.kind}>${esc(p.text)}</${p.kind}>`)).join('').replace(/\n/g, '<br>');
}

module.exports = { wordDiff };
