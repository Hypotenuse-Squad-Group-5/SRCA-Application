// C5 — Site management for non-technical staff: labelled form fields
// (no code, no HTML). Draft -> Preview -> Publish, with version history
// and one-click restore. Editors and admins publish; viewers read.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { schemaFor } = require('../../lib/content');
const { PHOTOS } = require('../../lib/photos');
const { can } = require('../../lib/auth');

const router = express.Router();
const editorOnly = (req, res, next) => (can.publish(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));

// Where each item appears on the public site (for "Preview" and "View").
function publicUrl(item) {
  if (item.kind === 'pillar') return '/our-work/' + item.item_key.split(':')[1];
  if (item.kind === 'business') return '/our-businesses/' + item.item_key.split(':')[1];
  if (item.kind === 'contact') return '/contact';
  return item.item_key === 'home' ? '/' : '/' + item.item_key;
}

router.get('/', async (req, res) => {
  const items = await db.many(`
    SELECT i.*, pub.published_at, pub.published_by_name, d.created_at AS draft_at, d.draft_by_name
    FROM content_items i
    LEFT JOIN LATERAL (SELECT v.published_at, u.full_name AS published_by_name FROM content_versions v LEFT JOIN staff_users u ON u.user_id = v.published_by
                       WHERE v.item_id = i.item_id AND v.status = 'published') pub ON TRUE
    LEFT JOIN LATERAL (SELECT v.created_at, u.full_name AS draft_by_name FROM content_versions v JOIN staff_users u ON u.user_id = v.created_by
                       WHERE v.item_id = i.item_id AND v.status = 'draft' ORDER BY v.created_at DESC LIMIT 1) d ON TRUE
    ORDER BY CASE i.kind WHEN 'page' THEN 1 WHEN 'contact' THEN 2 WHEN 'pillar' THEN 3 ELSE 4 END, i.item_id`);
  res.render('admin/content', { title: 'Content', items: items.map(i => ({ ...i, url: publicUrl(i) })) });
});

async function loadItem(id) {
  const item = await db.one('SELECT * FROM content_items WHERE item_id = $1', [id]);
  if (!item) return null;
  const versions = await db.many(`
    SELECT v.*, c.full_name AS created_by_name, p.full_name AS published_by_name FROM content_versions v
    JOIN staff_users c ON c.user_id = v.created_by LEFT JOIN staff_users p ON p.user_id = v.published_by
    WHERE v.item_id = $1 ORDER BY v.created_at DESC, v.version_id DESC`, [id]);
  return { item: { ...item, url: publicUrl(item) }, versions };
}

router.get('/:id', async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  if (!data) return res.status(404).render('public/error', { title: 'Not found', message: 'No such page.' });
  // Edit the newest draft if there is one, otherwise start from what's live.
  const draft = data.versions.find(v => v.status === 'draft');
  const live = data.versions.find(v => v.status === 'published');
  const working = draft || live || { fields: {} };
  res.render('admin/content-edit', { title: `Edit: ${data.item.label}`, ...data, draft, live, working, schema: schemaFor(data.item), PHOTOS });
});

// Save draft: each save is a new version, so history is never lost.
router.post('/:id/draft', editorOnly, async (req, res) => {
  const data = await loadItem(Number(req.params.id));
  const schema = schemaFor(data.item);
  const fields = {};
  for (const f of schema) {
    let v = String(req.body[f.key] ?? '').replace(/\r\n/g, '\n').trim();
    if (f.type === 'number') v = String(Math.max(0, Math.min(100000, Number(v) || 0)));
    if (f.type === 'photo' && !PHOTOS[v]) v = '';   // only photos the site has
    fields[f.key] = v.slice(0, 20000);
  }
  // Older drafts are archived (still in history) so there's one working draft.
  await db.query(`UPDATE content_versions SET status = 'archived' WHERE item_id = $1 AND status = 'draft'`, [data.item.item_id]);
  const v = await db.one(`INSERT INTO content_versions (item_id, fields, status, note, created_by) VALUES ($1,$2,'draft',$3,$4) RETURNING version_id`,
    [data.item.item_id, fields, String(req.body.note || '').slice(0, 200) || null, req.session.user.user_id]);
  await audit(req, 'content.draft', 'content_item', data.item.item_id, { version_id: v.version_id });
  if (req.body.then === 'preview') return res.redirect(`${data.item.url}${data.item.url.includes('?') ? '&' : '?'}preview=${v.version_id}`);
  flash(req, 'Draft saved. It is not live until you publish.');
  res.redirect(`/admin/content/${data.item.item_id}`);
});

router.post('/:id/publish/:versionId', editorOnly, async (req, res) => {
  const itemId = Number(req.params.id);
  const versionId = Number(req.params.versionId);
  await db.tx(async c => {
    await c.query(`UPDATE content_versions SET status = 'archived' WHERE item_id = $1 AND status = 'published'`, [itemId]);
    await c.query(`UPDATE content_versions SET status = 'published', published_by = $3, published_at = now() WHERE item_id = $1 AND version_id = $2`,
      [itemId, versionId, req.session.user.user_id]);
  });
  await audit(req, 'content.publish', 'content_item', itemId, { version_id: versionId });
  flash(req, 'Published. The change is live on the public site.');
  res.redirect(`/admin/content/${itemId}`);
});

// Restore = copy an old version into a NEW draft (nothing is overwritten).
router.post('/:id/restore/:versionId', editorOnly, async (req, res) => {
  const itemId = Number(req.params.id);
  const old = await db.one('SELECT fields, created_at FROM content_versions WHERE item_id = $1 AND version_id = $2', [itemId, Number(req.params.versionId)]);
  if (old) {
    await db.query(`UPDATE content_versions SET status = 'archived' WHERE item_id = $1 AND status = 'draft'`, [itemId]);
    await db.query(`INSERT INTO content_versions (item_id, fields, status, note, created_by) VALUES ($1,$2,'draft',$3,$4)`,
      [itemId, old.fields, `Restored from version ${req.params.versionId}`, req.session.user.user_id]);
    await audit(req, 'content.restore', 'content_item', itemId, { from_version: Number(req.params.versionId) });
    flash(req, 'Old version copied into a new draft. Check it, then publish.');
  }
  res.redirect(`/admin/content/${itemId}`);
});

module.exports = router;
