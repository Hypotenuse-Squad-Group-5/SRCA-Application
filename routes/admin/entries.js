// C4 — Field entry review. Pending queue -> detail -> Approve / Needs
// changes (with a reason the field worker sees) / Reject. Only approved
// entries feed public results, pillar pages and the map.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const map = require('../../lib/map');
const { can } = require('../../lib/auth');

const router = express.Router();
const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
const TABS = ['pending', 'needs_changes', 'approved', 'rejected', 'all'];

router.get('/', async (req, res) => {
  const tab = TABS.includes(req.query.status) ? req.query.status : 'pending';
  const entries = await db.many(`
    SELECT e.entry_id, e.entry_type, e.entry_date, e.review_status, e.review_reason, e.people_served, e.employees, e.source,
           e.photos_expected, e.created_at, p.name AS project_name, pl.short_name AS pillar, u.full_name AS recorded_by_name,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           (conflict_log.detected_at IS NOT NULL AND
             (conflict_log.resolved_at IS NULL OR conflict_log.detected_at > conflict_log.resolved_at)) AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by
    LEFT JOIN LATERAL (
      SELECT
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_detected') AS detected_at,
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_resolved') AS resolved_at
      FROM audit_log
      WHERE entity = 'field_entry' AND entity_id = e.entry_id::text
    ) conflict_log ON TRUE
    ${tab === 'all' ? '' : 'WHERE e.review_status = $1'}
    ORDER BY ${tab === 'pending' ? 'e.created_at ASC' : 'e.created_at DESC'} LIMIT 300`, tab === 'all' ? [] : [tab]);
  const counts = Object.fromEntries((await db.many('SELECT review_status, COUNT(*)::int n FROM field_entries GROUP BY 1')).map(r => [r.review_status, r.n]));
  res.render('admin/entries', { title: 'Field entries', entries, tab, counts, TABS });
});

async function loadEntry(id) {
  return db.one(`
    SELECT e.*, e.latitude::float AS lat, e.longitude::float AS lng, p.name AS project_name, p.place_name, pl.name AS pillar_name, pl.slug AS pillar_slug,
           u.full_name AS recorded_by_name, r.full_name AS reviewed_by_name,
           (conflict_log.detected_at IS NOT NULL AND
             (conflict_log.resolved_at IS NULL OR conflict_log.detected_at > conflict_log.resolved_at)) AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by LEFT JOIN staff_users r ON r.user_id = e.reviewed_by
    LEFT JOIN LATERAL (
      SELECT
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_detected') AS detected_at,
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_resolved') AS resolved_at
      FROM audit_log
      WHERE entity = 'field_entry' AND entity_id = e.entry_id::text
    ) conflict_log ON TRUE
    WHERE e.entry_id = $1`, [id]);
}

router.get('/:id', async (req, res) => {
  const e = await loadEntry(Number(req.params.id));
  if (!e) return res.status(404).render('public/error', { title: 'Not found', message: 'No such entry.' });
  const photos = await db.many('SELECT * FROM photos WHERE entry_id = $1 ORDER BY photo_id', [e.entry_id]);
  const consent = await db.many('SELECT c.*, u.full_name AS recorded_by_name FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by WHERE c.photo_id = ANY($1) OR c.entry_id = $2',
    [photos.map(p => p.photo_id), e.entry_id]);
  const projects = await db.many('SELECT project_id, name FROM projects WHERE is_active ORDER BY name');
  const pins = map.pinsFrom([{ id: e.entry_id, lat: e.lat, lng: e.lng, label: e.project_name, pillar_slug: e.pillar_slug }]);
  const nextPending = await db.one(`SELECT entry_id FROM field_entries WHERE review_status='pending' AND entry_id <> $1 ORDER BY created_at LIMIT 1`, [e.entry_id]);
  res.render('admin/entry', { title: `Entry E-${e.entry_id}`, e, photos, consent, projects, map, pins, nextPending });
});

// Edit fields (office corrections). Bumps `version`, so a phone holding an
// older copy gets the side-by-side conflict screen instead of overwriting.
router.post('/:id/edit', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const before = await loadEntry(id);
  const n = v => (v === '' || v == null ? null : Number(v));
  const after = {
    project_id: Number(req.body.project_id) || before.project_id,
    entry_date: req.body.entry_date || before.entry_date,
    people_served: n(req.body.people_served), employees: n(req.body.employees),
    hours_worked: n(req.body.hours_worked), monthly_revenue: n(req.body.monthly_revenue),
    story_text: req.body.story_text || null, note: req.body.note || null,
  };
  await db.query(`UPDATE field_entries SET project_id=$2, entry_date=$3, people_served=$4, employees=$5, hours_worked=$6,
    monthly_revenue=$7, story_text=$8, note=$9, version=version+1, reviewed_by=$10, updated_at=now() WHERE entry_id=$1`,
    [id, after.project_id, after.entry_date, after.people_served, after.employees, after.hours_worked, after.monthly_revenue,
     before.entry_type === 'story' ? after.story_text : before.story_text, after.note, req.session.user.user_id]);
  // Keep the "before" values in the audit log, so nothing is ever lost silently.
  const pick = o => Object.fromEntries(Object.keys(after).map(k => [k, o[k]]));
  await audit(req, 'entry.edit', 'field_entry', id, { before: pick(before), after });
  flash(req, 'Changes saved. The field worker will see them on their next sync.');
  res.redirect(`/admin/entries/${id}`);
});

router.post('/:id/review', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body.decision;
  const reason = String(req.body.reason || '').trim();
  const e = await loadEntry(id);
  if (!['approved', 'needs_changes', 'rejected'].includes(decision)) return res.redirect(`/admin/entries/${id}`);
  if (decision === 'needs_changes' && !reason) {
    flash(req, 'Add a reason so the field worker knows what to fix.', 'bad');
    return res.redirect(`/admin/entries/${id}`);
  }
  const photosReceived = (await db.one('SELECT COUNT(*)::int n FROM photos WHERE entry_id = $1', [id])).n;
  if (decision === 'approved' && photosReceived < e.photos_expected) {
    flash(req, `Still waiting for ${e.photos_expected - photosReceived} photo(s) to upload. Approve once they arrive.`, 'warn');
    return res.redirect(`/admin/entries/${id}`);
  }
  await db.query(`UPDATE field_entries SET review_status=$2, review_reason=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now() WHERE entry_id=$1`,
    [id, decision, decision === 'approved' ? null : reason || null, req.session.user.user_id]);
  await audit(req, `entry.${decision === 'approved' ? 'approve' : decision}`, 'field_entry', id, reason ? { reason } : {});
  const msg = { approved: 'Approved. It now counts in the public results and map.', needs_changes: 'Sent back to the field worker with your reason.', rejected: 'Rejected.' };
  flash(req, msg[decision]);
  const next = await db.one(`SELECT entry_id FROM field_entries WHERE review_status='pending' ORDER BY created_at LIMIT 1`);
  res.redirect(next && req.body.go_next ? `/admin/entries/${next.entry_id}` : `/admin/entries/${id}`);
});

module.exports = router;
