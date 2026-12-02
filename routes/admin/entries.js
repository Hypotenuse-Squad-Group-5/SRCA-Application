// C4 — Field entry review. Pending queue -> detail -> Approve / Needs
// changes (with a reason the field worker sees) / Reject. Only approved
// entries feed public results, pillar pages and the map.
// The list can be filtered, and Pending entries can be approved in bulk.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const map = require('../../lib/map');
const { can } = require('../../lib/auth');

const router = express.Router();
const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
const TABS = ['pending', 'needs_changes', 'approved', 'rejected', 'all'];

// Shared SQL piece: is there a phone conflict still waiting for the field worker?
const CONFLICT_JOIN = `
    LEFT JOIN LATERAL (
      SELECT
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_detected') AS detected_at,
        MAX(created_at) FILTER (WHERE action = 'entry.conflict_resolved') AS resolved_at
      FROM audit_log
      WHERE entity = 'field_entry' AND entity_id = e.entry_id::text
    ) conflict_log ON TRUE`;
const CONFLICT_OPEN = `(conflict_log.detected_at IS NOT NULL AND
             (conflict_log.resolved_at IS NULL OR conflict_log.detected_at > conflict_log.resolved_at))`;

// Filters (all optional, all combine): status tab, project, pillar, field
// worker, source (field app / import), entry date range, and a text search
// over notes and stories. They live in the URL, so a filtered view can be
// bookmarked or shared.
function readFilters(q) {
  const date = v => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '');
  return {
    status: TABS.includes(q.status) ? q.status : 'pending',
    project: /^\d+$/.test(q.project || '') ? q.project : '',
    pillar: /^\d+$/.test(q.pillar || '') ? q.pillar : '',
    worker: /^\d+$/.test(q.worker || '') ? q.worker : '',
    source: ['field', 'import'].includes(q.source) ? q.source : '',
    from: date(q.from), to: date(q.to),
    q: String(q.q || '').trim().slice(0, 100),
  };
}

async function listEntries(f) {
  const where = [];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (f.status !== 'all') add('e.review_status = ?', f.status);
  if (f.project) add('e.project_id = ?', Number(f.project));
  if (f.pillar) add('p.pillar_id = ?', Number(f.pillar));
  if (f.worker) add('e.recorded_by = ?', Number(f.worker));
  if (f.source) add('e.source = ?', f.source);
  if (f.from) add('e.entry_date >= ?', f.from);
  if (f.to) add('e.entry_date <= ?', f.to);
  if (f.q) {
    params.push(`%${f.q}%`);
    const n = '$' + params.length;
    where.push(`(e.note ILIKE ${n} OR e.story_text ILIKE ${n} OR p.name ILIKE ${n})`);
  }
  return db.many(`
    SELECT e.entry_id, e.entry_type, e.entry_date, e.review_status, e.review_reason, e.people_served, e.employees, e.source,
           e.photos_expected, e.created_at, p.name AS project_name, pl.short_name AS pillar, u.full_name AS recorded_by_name,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by
    ${CONFLICT_JOIN}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${f.status === 'pending' ? 'e.created_at ASC' : 'e.created_at DESC'} LIMIT 300`, params);
}

router.get('/', async (req, res) => {
  const f = readFilters(req.query);
  const [entries, countRows, projects, pillars, workers] = await Promise.all([
    listEntries(f),
    db.many('SELECT review_status, COUNT(*)::int n FROM field_entries GROUP BY 1'),
    db.many('SELECT project_id, name FROM projects ORDER BY name'),
    db.many('SELECT pillar_id, short_name FROM pillars ORDER BY sort_order'),
    db.many('SELECT DISTINCT u.user_id, u.full_name FROM staff_users u JOIN field_entries e ON e.recorded_by = u.user_id ORDER BY u.full_name'),
  ]);
  const counts = Object.fromEntries(countRows.map(r => [r.review_status, r.n]));
  // Keep the non-status filters when switching tabs.
  const keep = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'status' && v)).toString();
  const filtered = ['project', 'pillar', 'worker', 'source', 'from', 'to', 'q'].some(k => f[k]);
  res.render('admin/entries', { title: 'Field entries', entries, tab: f.status, f, keep, filtered, counts, TABS, projects, pillars, workers });
});

// Bulk approve (Pending tab). Uses the SAME rules as approving one entry,
// plus one more: entries with an open phone conflict are skipped, because the
// field worker still has to choose a version. Each approval is audit-logged.
router.post('/bulk-approve', editorOnly, async (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number).filter(Number.isInteger).slice(0, 300);
  const back = '/admin/entries' + (req.body.back && String(req.body.back).startsWith('?') ? req.body.back : '');
  if (!ids.length) { flash(req, 'Tick at least one entry first.', 'warn'); return res.redirect(back); }
  const rows = await db.many(`
    SELECT e.entry_id, e.review_status, e.photos_expected,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e ${CONFLICT_JOIN}
    WHERE e.entry_id = ANY($1)`, [ids]);
  const approved = [];
  const skipped = { photos: [], conflict: [], notPending: [] };
  for (const r of rows) {
    if (r.review_status !== 'pending') { skipped.notPending.push(r.entry_id); continue; }
    if (r.photos_received < r.photos_expected) { skipped.photos.push(r.entry_id); continue; }
    if (r.conflict_open) { skipped.conflict.push(r.entry_id); continue; }
    const upd = await db.query(`UPDATE field_entries SET review_status='approved', review_reason=NULL, reviewed_by=$2, reviewed_at=now(), updated_at=now()
                                WHERE entry_id=$1 AND review_status='pending'`, [r.entry_id, req.session.user.user_id]);
    if (upd.rowCount) {
      approved.push(r.entry_id);
      await audit(req, 'entry.approve', 'field_entry', r.entry_id, { via: 'bulk' });
    }
  }
  const list = a => a.map(id => 'E-' + id).join(', ');
  const notes = [];
  if (skipped.photos.length) notes.push(`${skipped.photos.length} still waiting for photos (${list(skipped.photos)})`);
  if (skipped.conflict.length) notes.push(`${skipped.conflict.length} with a phone conflict to resolve first (${list(skipped.conflict)})`);
  if (skipped.notPending.length) notes.push(`${skipped.notPending.length} no longer pending (${list(skipped.notPending)})`);
  flash(req, `Approved ${approved.length} entr${approved.length === 1 ? 'y' : 'ies'}.` + (notes.length ? ' Skipped: ' + notes.join('; ') + '.' : ''),
    notes.length ? 'warn' : 'ok');
  res.redirect(back);
});

async function loadEntry(id) {
  return db.one(`
    SELECT e.*, e.latitude::float AS lat, e.longitude::float AS lng, p.name AS project_name, p.place_name, pl.name AS pillar_name, pl.slug AS pillar_slug,
           u.full_name AS recorded_by_name, r.full_name AS reviewed_by_name,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by LEFT JOIN staff_users r ON r.user_id = e.reviewed_by
    ${CONFLICT_JOIN}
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
