// Editable site content (C5). Each content item has versions; the public
// site shows the one 'published' version. The FIELD SCHEMAS below drive
// the form-based editor, so staff fill in labelled boxes, never HTML.
const db = require('./db');

// type: text | textarea | lines (one item per line) | number | photo (pick from lib/photos.js)
const SCHEMAS = {
  home: [
    { key: 'hero_title', label: 'Headline', type: 'text' },
    { key: 'hero_text', label: 'Intro paragraph', type: 'textarea' },
    { key: 'results_intro', label: 'Line under the results', type: 'text' },
    { key: 'cta_title', label: 'Get Involved box — title', type: 'text' },
    { key: 'cta_text', label: 'Get Involved box — text', type: 'textarea' },
  ],
  about: [
    { key: 'history', label: 'Our history', type: 'textarea', help: 'Blank line = new paragraph.' },
    { key: 'founders', label: 'Founders', type: 'textarea' },
    { key: 'leadership', label: 'Board and leadership', type: 'textarea' },
    { key: 'legal_status', label: 'Legal status', type: 'text' },
    { key: 'partners', label: 'Current partners', type: 'lines', help: 'One partner per line.' },
  ],
  accountability: [
    { key: 'intro', label: 'Intro', type: 'textarea' },
    { key: 'money_breakdown', label: 'Program areas', type: 'lines', help: 'List program areas only. Do not enter spending percentages unless supported by approved financial records.' },
    { key: 'breakdown_note', label: 'Note under the program areas', type: 'text' },
    { key: 'historical_highlights', label: 'Historical program highlights', type: 'lines', help: 'One per line: Figure | description. Attribute these to the November 2026 SR&C slides.' },
    { key: 'reports', label: 'Annual reports', type: 'lines', help: 'One per line: Title | link to file' },
    { key: 'governance', label: 'Governance documents', type: 'lines', help: 'One per line: Title | link to file' },
  ],
  'get-involved': [
    { key: 'intro', label: 'Intro', type: 'textarea' },
    { key: 'donors_text', label: 'Donors & funders path', type: 'textarea' },
    { key: 'universities_text', label: 'Universities path', type: 'textarea' },
    { key: 'businesses_text', label: 'Businesses & partners path', type: 'textarea' },
  ],
  contact: [
    { key: 'people', label: 'Contact people', type: 'lines', help: 'One per line: Name | Role | Phone | Email. Leave the name out (start the line with |) until you know who it is: the site then shows the role.' },
    { key: 'office', label: 'Office address', type: 'text' },
    { key: 'reply_days', label: 'We reply within (business days)', type: 'number' },
  ],
  pillar: [
    { key: 'intro', label: 'Intro', type: 'textarea' },
    { key: 'goals', label: 'Goals', type: 'lines', help: 'One goal per line.' },
  ],
  business: [
    { key: 'what_it_does', label: 'What it does', type: 'textarea' },
    { key: 'stage', label: 'Stage', type: 'text' },
    { key: 'self_sustain_goal', label: 'What "self-sustaining" means here', type: 'textarea' },
    { key: 'progress_pct', label: 'Progress toward self-sustaining (%)', type: 'number' },
    { key: 'why', label: 'Why this business (profile page)', type: 'textarea', help: 'Blank line = new paragraph.' },
    { key: 'how_to_help', label: 'Ways a partner can help (profile page)', type: 'lines', help: 'One per line.' },
    { key: 'photo', label: 'Photo', type: 'photo', help: 'Leave on "Default" to use the photo the site picks.' },
  ],
};

function schemaFor(item) {
  if (item.kind === 'page') return SCHEMAS[item.item_key];
  return SCHEMAS[item.kind];
}

// Published fields for one key, e.g. getPublished('home').
// `previewVersionId` lets staff preview a draft through the real template.
async function getPublished(itemKey, previewVersionId = null) {
  if (previewVersionId) {
    const v = await db.one(
      `SELECT v.fields FROM content_versions v JOIN content_items i ON i.item_id = v.item_id
       WHERE i.item_key = $1 AND v.version_id = $2`, [itemKey, previewVersionId]);
    if (v) return v.fields;
  }
  const row = await db.one(
    `SELECT v.fields FROM content_versions v JOIN content_items i ON i.item_id = v.item_id
     WHERE i.item_key = $1 AND v.status = 'published'`, [itemKey]);
  return row ? row.fields : {};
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

module.exports = { SCHEMAS, schemaFor, getPublished, lines, rows, paragraphs, people };
