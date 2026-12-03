// Editable site content (C5). Each content item (a page, a pillar, a
// business, the contact details, the shared site pieces) has versions:
//   - at most ONE published version (what the public site shows),
//   - at most ONE working draft (what staff are editing; Save updates it),
//   - older published versions are kept, numbered v1, v2, ... per page.
// Which boxes each item has, and their starting wording, live in
// lib/content-pages.js. A box that was never published shows its starting
// wording, so the editor always matches the live page.
const db = require('./db');
const { sectionsFor, fieldsFor, defaultsFor, kindForKey } = require('./content-pages');
const rich = require('./rich');

const withDefaults = (itemKey, fields) => ({ ...defaultsFor({ item_key: itemKey, kind: kindForKey(itemKey) }), ...(fields || {}) });

// Published fields for one key, e.g. getPublished('home'), with the starting
// wording filled in for any box that was never published.
// `previewVersionId` lets staff preview a draft through the real template.
async function getPublished(itemKey, previewVersionId = null) {
  if (previewVersionId) {
    const v = await db.one(
      `SELECT v.fields FROM content_versions v JOIN content_items i ON i.item_id = v.item_id
       WHERE i.item_key = $1 AND v.version_id = $2`, [itemKey, previewVersionId]);
    if (v) return withDefaults(itemKey, v.fields);
  }
  const row = await db.one(
    `SELECT v.fields FROM content_versions v JOIN content_items i ON i.item_id = v.item_id
     WHERE i.item_key = $1 AND v.status = 'published'`, [itemKey]);
  return withDefaults(itemKey, row && row.fields);
}

// "A | B | C" lines -> [['A','B','C'], ...]
function lines(text) {
  return String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
}
function rows(text) {
  return lines(text).map(l => l.split('|').map(s => s.trim()));
}
function paragraphs(text) {
  return String(text || '').split(/\n\s*\n|\n/).map(p => p.trim()).filter(Boolean);
}

// Contact people ("Name | Role | Phone | Email" per line) as objects. A name
// still waiting to be filled in ("[Name TBD]", "TBD", blank) is dropped, so the
// site shows the role ("Partnerships, Honiara office") instead of a placeholder.
function people(text) {
  return rows(text).map(([name = '', role = '', phone = '', email = '']) => {
    const placeholder = !name || /tbd|to be (confirmed|decided)|^\[.*\]$/i.test(name);
    return { name: placeholder ? '' : name, role, phone, tel: phone.replace(/[^\d+]/g, ''), email };
  }).filter(p => p.name || p.role || p.phone || p.email);
}

// Which small icon suits a value or partner name (views/partials/icon.ejs).
function iconFor(name) {
  const n = String(name || '').toLowerCase();
  if (/faith|gospel|christ/.test(n) && !/church of/.test(n)) return 'faith';
  if (/compassion|love|care|kind/.test(n)) return 'compassion';
  if (/integrity|honest|trust|account/.test(n)) return 'integrity';
  if (/self-reliance|self reliance|reliance|grow/.test(n)) return 'sprout';
  if (/famil|home/.test(n)) return 'family';
  if (/church|temple|ward|stake/.test(n)) return 'church';
  if (/universit|college|school|byu|pathway|education/.test(n)) return 'school';
  if (/charit|foundation|fund|trust/.test(n)) return 'charity';
  if (/world|global|international|vision|united nations/.test(n)) return 'globe';
  if (/business|company|ltd|inc/.test(n)) return 'handshake';
  return 'leaf';
}

// Helpers views use: text with **bold** / [links](/x) (inline, paras, blocks) and {placeholders} (fill).
const helpers = { lines, rows, paragraphs, people, inline: rich.inline, paras: rich.paragraphs, blocks: rich.blocks, fill: rich.fill, safeUrl: rich.safeUrl, iconFor };

module.exports = { getPublished, withDefaults, sectionsFor, fieldsFor, defaultsFor, kindForKey, lines, rows, paragraphs, people, helpers };
