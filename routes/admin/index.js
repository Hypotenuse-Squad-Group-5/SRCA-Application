// Admin site (C1–C9). Staff only; field staff are sent to their app.
const express = require('express');
const db = require('../../lib/db');
const { requireRole, STAFF_ROLES } = require('../../lib/auth');
const { isOverdue, businessDaysSince } = require('../../lib/businessDays');

const router = express.Router();
router.use(requireRole(...STAFF_ROLES));

// C1 — Dashboard: the "meaningful metrics" for logged-in staff (IS 403).
router.get('/help', (req, res) => {
  res.render('admin/help', { title: 'Help & Admin Guide' });
});

router.get('/', async (req, res) => {
  const me = req.session.user.user_id;
  const open = await db.many(`SELECT inquiry_id, status, created_at, first_response_at, triage_is_spam, triage_by_staff, owner_id FROM inquiries WHERE status <> 'closed' AND archived_at IS NULL`);
  const newCount = open.filter(i => i.status === 'new' && !(i.triage_is_spam && i.triage_by_staff)).length;
  const overdue = open.filter(isOverdue).length;
  const pending = await db.one(`SELECT COUNT(*)::int AS n, MIN(created_at) AS oldest FROM field_entries WHERE review_status = 'pending' AND withdrawn_at IS NULL`);
  const results = await db.many('SELECT * FROM public_results ORDER BY sort_order');
  const mine = await db.many(`
    SELECT i.inquiry_id, c.full_name, i.inquiry_type, i.status, i.created_at, i.first_response_at, i.triage_is_spam, i.triage_by_staff
    FROM inquiries i JOIN contacts c ON c.contact_id = i.contact_id
    WHERE i.owner_id = $1 AND i.status <> 'closed' AND i.archived_at IS NULL ORDER BY i.created_at`, [me]);
  const mineWithAge = mine.map(i => ({ ...i, age: businessDaysSince(i.created_at) }));
  const recentEntries = await db.many(`
    SELECT e.entry_id, p.name AS project_name, e.entry_type, e.entry_date, e.review_status, u.full_name AS recorded_by_name
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN staff_users u ON u.user_id = e.recorded_by
    WHERE e.source = 'field' AND e.withdrawn_at IS NULL ORDER BY e.created_at DESC LIMIT 5`);
  const sinceWeek = await db.one(`SELECT COUNT(*)::int AS n FROM field_entries WHERE created_at > now() - interval '7 days' AND source = 'field'`);
  const removals = await db.one(`SELECT COUNT(*)::int AS n FROM removal_requests WHERE status IN ('new','in_progress')`);
  res.render('admin/dashboard', { title: 'Dashboard', newCount, overdue, pending, results, mine: mineWithAge, recentEntries, sinceWeek, removals, isOverdue });
});

router.use('/inquiries', require('./inquiries'));
router.use('/inquiry-emails', require('./inquiryEmails'));
router.use('/entries', require('./entries'));
router.use('/metrics', require('./metrics'));
router.use('/content/photos', require('./contentPhotos'));
router.use('/content/pillars', require('./pillars'));
router.use('/content', require('./content'));
router.use('/projects', require('./projects'));
router.use('/stories', require('./stories'));
router.use('/ai-update', require('./aiUpdate'));
router.use('/import', require('./importer'));
router.use('/', require('./users'));   // /users and /audit

module.exports = router;
