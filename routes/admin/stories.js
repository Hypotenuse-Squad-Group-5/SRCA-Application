// C6 — Stories & consent: every photo and story with who consented and
// when. "Withdraw" takes it off the public site immediately.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { can } = require('../../lib/auth');

const router = express.Router();

router.get('/', async (req, res) => {
  const photos = await db.many(`
    SELECT ph.*, e.entry_id, e.review_status, p.name AS project_name, w.full_name AS withdrawn_by_name,
      COALESCE((SELECT json_agg(json_build_object('name', c.person_name, 'child', c.is_child, 'guardian', c.guardian_name, 'on', c.consented_on, 'by', u.full_name))
                FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by WHERE c.photo_id = ph.photo_id), '[]') AS people
    FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
    LEFT JOIN staff_users w ON w.user_id = ph.withdrawn_by
    ORDER BY ph.created_at DESC`);
  const stories = await db.many(`
    SELECT e.entry_id, e.story_text, e.entry_date, e.review_status, e.story_withdrawn_at, p.name AS project_name,
      COALESCE((SELECT json_agg(json_build_object('name', c.person_name, 'child', c.is_child, 'guardian', c.guardian_name, 'on', c.consented_on, 'by', u.full_name))
                FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by WHERE c.entry_id = e.entry_id AND c.photo_id IS NULL), '[]') AS people
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id
    WHERE e.entry_type = 'story' ORDER BY e.entry_date DESC`);
  res.render('admin/stories', { title: 'Stories & consent', photos, stories });
});

router.post('/photo/:id/withdraw', async (req, res) => {
  if (!can.edit(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  await db.query('UPDATE photos SET withdrawn_at = now(), withdrawn_by = $2 WHERE photo_id = $1 AND withdrawn_at IS NULL', [Number(req.params.id), req.session.user.user_id]);
  await audit(req, 'consent.withdraw_photo', 'photo', req.params.id, { reason: req.body.reason || null });
  flash(req, 'Photo withdrawn. It no longer appears on the public site.');
  res.redirect('/admin/stories');
});

router.post('/story/:id/withdraw', async (req, res) => {
  if (!can.edit(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  await db.query('UPDATE field_entries SET story_withdrawn_at = now() WHERE entry_id = $1 AND story_withdrawn_at IS NULL', [Number(req.params.id)]);
  await audit(req, 'consent.withdraw_story', 'field_entry', req.params.id, { reason: req.body.reason || null });
  flash(req, 'Story withdrawn. It no longer appears on the public site.');
  res.redirect('/admin/stories');
});

module.exports = router;
