// C5 — Site management for non-technical staff: labelled boxes (no code,
// no HTML), grouped like the page they edit.
//   Edit → Save draft (one working draft per page; Save updates it, and is
//   only possible when something changed) → Preview → Review & publish.
// "Review & publish" lists every page with unpublished changes, shows what
// changed word by word, and publishes them all or page by page. Each publish
// gives that page its next version number (v1, v2, ...). Old versions can be
// copied back into the draft. Editors and admins publish; viewers read.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { sectionsFor, fieldsFor, defaultsFor } = require('../../lib/content');
const { validPhoto, cleanFocus } = require('../../lib/content-pages');
const { wordDiff } = require('../../lib/diff');
const { PHOTOS } = require('../../lib/photos');
const { can } = require('../../lib/auth');

const router = express.Router();
const editorOnly = (req, res, next) => (can.publish(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));

// Where each item appears on the public site (for "Preview" and "View").
function publicUrl(item) {
  if (item.kind === 'pillar') return '/our-work/' + item.item_key.split(':')[1];
  if (item.kind === 'business') return '/our-businesses/' + item.item_key.split(':')[1];
  if (item.kind === 'contact') return '/contact';
  if (item.item_key === 'privacy-remove') return '/privacy/remove';
  return ['home', 'site'].includes(item.item_key) ? '/' : '/' + item.item_key;
}
const ORDER = ['site', 'home', 'about', 'our-work', 'our-businesses', 'impact-map', 'accountability', 'get-involved', 'contact', 'privacy', 'privacy-remove', 'accessibility', 'report-issue'];
const KIND_ORDER = { page: 1, contact: 1, pillar: 2, business: 3 };
const sortItems = list => list.sort((a, b) => (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) ||
  ((ORDER.indexOf(a.item_key) + 1 || 99) - (ORDER.indexOf(b.item_key) + 1 || 99)) || a.item_id - b.item_id);

// What the page shows now: starting wording + the published version.
const liveFields = (item, live) => ({ ...defaultsFor(item), ...((live && live.fields) || {}) });
// Only the boxes this page has, as strings (so comparisons are exact).
function pick(item, fields) {
  const out = {};
  for (const f of fieldsFor(item)) out[f.key] = fields[f.key] == null ? '' : String(fields[f.key]);
  return out;
}
const same = (item, a, b) => JSON.stringify(pick(item, a)) === JSON.stringify(pick(item, b));

async function itemsWithStatus() {
  const items = await db.many(`
    SELECT i.*, pub.version_no AS live_no, pub.published_at, pub.published_by_name,
           d.version_id AS draft_id, COALESCE(d.updated_at, d.created_at) AS draft_at, d.draft_by_name
    FROM content_items i
    LEFT JOIN LATERAL (SELECT v.version_no, v.published_at, u.full_name AS published_by_name FROM content_versions v LEFT JOIN staff_users u ON u.user_id = v.published_by
                       WHERE v.item_id = i.item_id AND v.status = 'published') pub ON TRUE
    LEFT JOIN LATERAL (SELECT v.version_id, v.created_at, v.updated_at, u.full_name AS draft_by_name FROM content_versions v
                       JOIN staff_users u ON u.user_id = COALESCE(v.updated_by, v.created_by)
                       WHERE v.item_id = i.item_id AND v.status = 'draft' ORDER BY v.version_id DESC LIMIT 1) d ON TRUE`);
  return sortItems(items.map(i => ({ ...i, url: publicUrl(i) })));
}

router.get('/', async (req, res) => {
  const items = await itemsWithStatus();
  res.render('admin/content', { title: 'Content', items, drafts: items.filter(i => i.draft_id).length });
});

async function loadItem(id) {
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) return null;   // /admin/content/abc is a 404, not an error
  const item = await db.one('SELECT * FROM content_items WHERE item_id = $1', [id]);
  if (!item) return null;
  const versions = await db.many(`
    SELECT v.*, c.full_name AS created_by_name, p.full_name AS published_by_name, up.full_name AS updated_by_name FROM content_versions v
    JOIN staff_users c ON c.user_id = v.created_by LEFT JOIN staff_users p ON p.user_id = v.published_by LEFT JOIN staff_users up ON up.user_id = v.updated_by
    WHERE v.item_id = $1 ORDER BY v.created_at DESC, v.version_id DESC`, [id]);
  const draft = versions.find(v => v.status === 'draft') || null;
  const live = versions.find(v => v.status === 'published') || null;
  // History: published versions only (v1, v2, ...), newest first.
  const history = versions.filter(v => v.version_no != null).sort((a, b) => b.version_no - a.version_no);
  return { item: { ...item, url: publicUrl(item) }, versions, draft, live, history };
}

router.get('/review', async (req, res) => {
  const items = (await itemsWithStatus()).filter(i => i.draft_id);
  const pages = [];
  for (const i of items) {
    const data = await loadItem(i.item_id);
    const before = liveFields(data.item, data.live);
    const after = { ...before, ...data.draft.fields };
    const changes = [];
    for (const s of sectionsFor(data.item)) {
      for (const f of s.fields) {
        const a = String(before[f.key] ?? ''), b = String(after[f.key] ?? '');
        if (a === b) continue;
        if (f.type === 'focus') changes.push({ section: s.title, label: f.label, type: 'text', html: wordDiff(a || 'automatic', b || 'automatic') });
        else if (f.type === 'photo') changes.push({ section: s.title, label: f.label, type: 'photo', before: a, after: b });
        else if (f.type === 'photos') changes.push({ section: s.title, label: f.label, type: 'photos', before: a.split('\n').filter(Boolean), after: b.split('\n').filter(Boolean) });
        else changes.push({ section: s.title, label: f.label, type: 'text', html: wordDiff(a, b) });
      }
    }
    pages.push({ ...i, draft: data.draft, live: data.live, changes });
  }
  res.render('admin/content-review', { title: 'Review & publish', pages, PHOTOS });
});

router.get('/:id', async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  if (!data) return res.status(404).render('public/error', { title: 'Not found', message: 'No such page.' });
  const live = liveFields(data.item, data.live);
  const working = { ...live, ...((data.draft && data.draft.fields) || {}) };
  // Which boxes differ from the live page (marked "Changed" in the editor).
  const changed = new Set(fieldsFor(data.item).filter(f => String(working[f.key] ?? '') !== String(live[f.key] ?? '')).map(f => f.key));
  res.render('admin/content-edit', { title: `Edit: ${data.item.label}`, ...data, working, liveValues: live, changed, sections: sectionsFor(data.item), PHOTOS });
});

// Save the working draft. Nothing changed -> nothing saved. Changed back to
// exactly what's live -> the draft goes away (there's nothing to publish).
router.post('/:id/draft', editorOnly, async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  if (!data) return res.status(404).render('public/error', { title: 'Not found', message: 'No such page.' });
  const { item } = data;
  const fields = {};
  for (const f of fieldsFor(item)) {
    let v = req.body[f.key];
    if (f.type === 'photos') v = [].concat(v || []).filter(n => PHOTOS[n]).join('\n');
    v = String(v ?? '').replace(/\r\n/g, '\n').trim();
    if (f.type === 'number') v = String(Math.max(0, Math.min(100000, Math.round(Number(v)) || 0)));
    if (f.type === 'photo' && !validPhoto(v)) v = '';   // only photos the site has
    if (f.type === 'focus') v = cleanFocus(v);
    fields[f.key] = v.slice(0, 20000);
  }
  const live = liveFields(item, data.live);
  const working = { ...live, ...((data.draft && data.draft.fields) || {}) };
  const back = `/admin/content/${item.item_id}`;
  if (same(item, fields, working)) {
    flash(req, 'Nothing changed, so nothing was saved.', 'warn');
    return res.redirect(req.body.then === 'preview' && data.draft ? `${item.url}?preview=${data.draft.version_id}` : back);
  }
  if (same(item, fields, live)) {
    if (data.draft) await db.query(`UPDATE content_versions SET status = 'archived' WHERE version_id = $1`, [data.draft.version_id]);
    await audit(req, 'content.discard', 'content_item', item.item_id, { reason: 'matches live' });
    flash(req, 'Your changes now match the live page, so there is no draft any more.');
    return res.redirect(back);
  }
  const note = String(req.body.note || '').slice(0, 200) || null;
  let versionId;
  if (data.draft) {
    versionId = data.draft.version_id;
    await db.query(`UPDATE content_versions SET fields = $2, note = COALESCE($3, note), updated_at = now(), updated_by = $4 WHERE version_id = $1 AND status = 'draft'`,
      [versionId, fields, note, req.session.user.user_id]);
  } else {
    versionId = (await db.one(`INSERT INTO content_versions (item_id, fields, status, note, created_by, updated_at, updated_by) VALUES ($1,$2,'draft',$3,$4, now(), $4) RETURNING version_id`,
      [item.item_id, fields, note, req.session.user.user_id])).version_id;
  }
  await audit(req, 'content.draft', 'content_item', item.item_id, { version_id: versionId });
  if (req.body.then === 'preview') return res.redirect(`${item.url}?preview=${versionId}`);
  flash(req, 'Draft saved. It is not live until you publish it (Review & publish).');
  res.redirect(back);
});

// Throw the draft away (the live page doesn't change).
router.post('/:id/discard', editorOnly, async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  if (!data) return res.status(404).render('public/error', { title: 'Not found', message: 'No such page.' });
  if (data.draft) {
    await db.query(`UPDATE content_versions SET status = 'archived' WHERE version_id = $1 AND status = 'draft'`, [data.draft.version_id]);
    await audit(req, 'content.discard', 'content_item', data.item.item_id, { version_id: data.draft.version_id });
    flash(req, 'Draft thrown away. The page is back to what is live.');
  }
  res.redirect(req.body.from === 'review' ? '/admin/content/review' : `/admin/content/${data.item.item_id}`);
});

// Publish one page's draft (inside a transaction). Returns the new version number, or null.
async function publishDraft(c, itemId, userId) {
  const d = (await c.query(`SELECT version_id FROM content_versions WHERE item_id = $1 AND status = 'draft' FOR UPDATE`, [itemId])).rows[0];
  if (!d) return null;
  const no = (await c.query('SELECT COALESCE(MAX(version_no), 0) + 1 AS n FROM content_versions WHERE item_id = $1', [itemId])).rows[0].n;
  await c.query(`UPDATE content_versions SET status = 'archived' WHERE item_id = $1 AND status = 'published'`, [itemId]);
  await c.query(`UPDATE content_versions SET status = 'published', version_no = $2, published_by = $3, published_at = now() WHERE version_id = $1`,
    [d.version_id, no, userId]);
  return { versionId: d.version_id, no };
}

// Publish selected pages (from Review & publish) or one page (from its editor).
router.post('/publish', editorOnly, async (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number).filter(Number.isInteger).slice(0, 200);
  const back = req.body.from === 'edit' && ids.length === 1 ? `/admin/content/${ids[0]}` : '/admin/content/review';
  if (!ids.length) { flash(req, 'Tick at least one page to publish.', 'warn'); return res.redirect(back); }
  const done = [];
  await db.tx(async c => {
    for (const id of ids) {
      const r = await publishDraft(c, id, req.session.user.user_id);
      if (r) done.push({ id, ...r });
    }
  });
  for (const d of done) await audit(req, 'content.publish', 'content_item', d.id, { version_id: d.versionId, version_no: d.no });
  const labels = done.length ? (await db.many('SELECT item_id, label FROM content_items WHERE item_id = ANY($1)', [done.map(d => d.id)])) : [];
  const name = id => (labels.find(l => l.item_id === id) || {}).label;
  flash(req, done.length
    ? `Published: ${done.map(d => `${name(d.id)} (v${d.no})`).join(', ')}. The changes are live.`
    : 'Nothing to publish: those pages have no draft.', done.length ? 'ok' : 'warn');
  res.redirect(back);
});

// Restore = copy an old published version into the draft (nothing is overwritten until you publish).
router.post('/:id/restore/:versionId', editorOnly, async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  if (!data) return res.status(404).render('public/error', { title: 'Not found', message: 'No such page.' });
  const old = data.versions.find(v => v.version_id === Number(req.params.versionId) && v.version_no != null);
  if (old) {
    const fields = pick(data.item, { ...defaultsFor(data.item), ...old.fields });
    if (data.draft) {
      await db.query(`UPDATE content_versions SET fields = $2, note = $3, updated_at = now(), updated_by = $4 WHERE version_id = $1`,
        [data.draft.version_id, fields, `Copied from v${old.version_no}`, req.session.user.user_id]);
    } else {
      await db.query(`INSERT INTO content_versions (item_id, fields, status, note, created_by, updated_at, updated_by) VALUES ($1,$2,'draft',$3,$4, now(), $4)`,
        [data.item.item_id, fields, `Copied from v${old.version_no}`, req.session.user.user_id]);
    }
    await audit(req, 'content.restore', 'content_item', data.item.item_id, { from_version: old.version_no });
    flash(req, `Version ${old.version_no} copied into your draft. Check it, then publish it from Review & publish.`);
  }
  res.redirect(`/admin/content/${data.item.item_id}`);
});

const adminOnly = (req, res, next) => can.admin(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' });
router.post('/:id/hide', adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  const u = await db.query('UPDATE content_items SET hidden_at=now(), hidden_by=$2 WHERE item_id=$1 AND hidden_at IS NULL', [id, req.session.user.user_id]);
  if (u.rowCount) await audit(req, 'content.hide', 'content_item', id);
  flash(req, u.rowCount ? 'Page hidden from the public website. Its content and version history are preserved.' : 'Page was already hidden or not found.');
  res.redirect('/admin/content');
});
router.post('/:id/show', adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  const u = await db.query('UPDATE content_items SET hidden_at=NULL, hidden_by=NULL WHERE item_id=$1 AND hidden_at IS NOT NULL', [id]);
  if (u.rowCount) await audit(req, 'content.show', 'content_item', id);
  flash(req, u.rowCount ? 'Page is visible on the public website again.' : 'Page was already visible or not found.');
  res.redirect('/admin/content');
});

module.exports = router;
