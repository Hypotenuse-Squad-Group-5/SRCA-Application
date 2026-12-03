// Tiny, safe formatting for website text typed in Admin → Content.
// Staff never type HTML. Everything is escaped first, then only these
// marks become formatting:
//   **bold**               -> bold
//   [link text](/page)     -> a link (site pages, #anchors, mailto:, tel:, https:// only)
// Long text (rich blocks) also understands, one per paragraph:
//   ## Heading             -> a heading
//   - item                 -> a bulleted list (every line starting with "- ")
//   ~ small print          -> small grey text
//   [Button text](/page)   -> a paragraph that is only a link shows as a button
// A blank line starts a new paragraph.
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function safeUrl(u) {
  u = String(u || '').trim();
  if (/^\/(?!\/)/.test(u) || /^#/.test(u) || /^(mailto|tel):/i.test(u) || /^https:\/\//i.test(u)) return u;
  return null;
}

// One line of text -> HTML (escaped, with **bold** and [links](url)).
function inline(text) {
  let out = esc(text);
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Links: the text and url were escaped above; unescape the url's &amp; for the check, re-escape on output.
  out = out.replace(/\[([^\]\n]+?)\]\(([^)\s]+)\)/g, (m, label, url) => {
    const raw = url.replace(/&amp;/g, '&');
    const ok = safeUrl(raw);
    return ok ? `<a href="${esc(ok)}">${label}</a>` : label;
  });
  return out;
}

// Paragraphs (blank line OR single new line = new paragraph), each with inline formatting.
function paragraphs(text, cls) {
  return String(text || '').split(/\n/).map(p => p.trim()).filter(Boolean)
    .map(p => `<p${cls ? ` class="${cls}"` : ''}>${inline(p)}</p>`).join('\n');
}

// Long text with headings, lists, small print and button links.
function blocks(text, opts = {}) {
  const h = opts.heading || 'h2';
  return String(text || '').replace(/\r\n/g, '\n').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
    if (/^##\s+/.test(b)) return `<${h}>${inline(b.replace(/^##\s+/, ''))}</${h}>`;
    const ls = b.split('\n').map(l => l.trim()).filter(Boolean);
    if (ls.every(l => /^-\s+/.test(l))) return `<ul>${ls.map(l => `<li>${inline(l.replace(/^-\s+/, ''))}</li>`).join('')}</ul>`;
    const one = b.replace(/\n/g, ' ');
    const btn = one.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (btn && safeUrl(btn[2])) return `<p><a class="btn btn-secondary" href="${esc(safeUrl(btn[2]))}">${esc(btn[1])}</a></p>`;
    if (/^~\s*/.test(one)) return `<p class="small muted">${inline(one.replace(/^~\s*/, ''))}</p>`;
    return `<p>${inline(one)}</p>`;
  }).join('\n');
}

// "{days}"-style placeholders, filled from values (escaped by the caller's inline()).
const fill = (text, values) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (values[k] != null ? String(values[k]) : m));

module.exports = { esc, inline, paragraphs, blocks, fill, safeUrl };
