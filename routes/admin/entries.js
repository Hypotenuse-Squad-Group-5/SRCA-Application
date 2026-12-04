// C4 — Field entry review. Pending queue -> detail -> Approve / Needs
// changes (with a reason the field worker sees) / Reject. Only approved
// entries feed public results, pillar pages and the map.
// The list can be filtered, and Pending entries can be approved in bulk.
const express = require('express');
const { randomUUID } = require('node:crypto');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const map = require('../../lib/map');
const { can } = require('../../lib/auth');
const { REJECT_REASONS, rejectText, historyLine, FAR_KM, entryDistance } = require('../../lib/review');
const { sendCsv } = require('../../lib/csv');
const { honiaraToday } = require('../../lib/format');

const router = express.Router();
const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
const TABS = ['pending', 'needs_changes', 'approved', 'rejected', 'withdrawn', 'all'];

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

// ---- Which list the reviewer came from -------------------------------------
// Entry links carry the list (tab) and its filters (?list=pending&project=3),
// so after a decision the reviewer lands back where they were:
//   - reviewing a Pending entry (from Pending or All): on to the next pending
//     entry in that same filtered list, then back to the list after the last one;
//   - any other list (Needs changes, Approved, Rejected): back to that list.
const FILTER_KEYS = ['project', 'pillar', 'worker', 'source', 'from', 'to', 'q'];
function readContext(src) {
  const raw = typeof src === 'string' ? Object.fromEntries(new URLSearchParams(src)) : (src || {});
  const f = readFilters(raw);
  f.list = TABS.includes(raw.list) ? raw.list : '';
  return f;
}
function contextQuery(ctx, list = ctx.list) {
  const q = new URLSearchParams();
  if (list) q.set('list', list);
  FILTER_KEYS.forEach(k => { if (ctx[k]) q.set(k, ctx[k]); });
  return q.toString();
}
function listUrl(ctx, status) {
  const q = new URLSearchParams({ status: status || ctx.list || 'pending' });
  FILTER_KEYS.forEach(k => { if (ctx[k]) q.set(k, ctx[k]); });
  return '/admin/entries?' + q.toString();
}
const entryUrl = (id, ctx, list) => { const q = contextQuery(ctx, list); return `/admin/entries/${id}${q ? '?' + q : ''}`; };
// The next pending entry in the same filtered list (oldest first), or null.
async function nextPendingIn(ctx, exceptId) {
  const rows = await listEntries({ ...ctx, status: 'pending' }, { limit: 300 });
  const sorted = rows.filter(r => r.entry_id !== exceptId).sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || a.entry_id - b.entry_id);
  return sorted[0] || null;
}

async function listEntries(f, { limit = 300, forExport = false } = {}) {
  const where = [];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (f.status === 'withdrawn') where.push('e.withdrawn_at IS NOT NULL');
  else { where.push('e.withdrawn_at IS NULL'); if (f.status !== 'all') add('e.review_status = ?', f.status); }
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
    SELECT e.entry_id, e.entry_type, e.entry_date, e.review_status, e.review_reason, e.withdrawn_at, e.withdrawal_reason, e.people_served, e.employees, e.source,
           e.photos_expected, e.created_at, p.name AS project_name, pl.short_name AS pillar, u.full_name AS recorded_by_name,
           ${forExport ? `e.hours_worked, e.monthly_revenue, e.note, p.place_name, e.latitude, e.longitude, e.location_source, e.reviewed_at,
           (SELECT r.full_name FROM staff_users r WHERE r.user_id = e.reviewed_by) AS reviewed_by_name,` : ''}
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by
    ${CONFLICT_JOIN}
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${f.status === 'pending' ? 'e.created_at ASC' : 'e.created_at DESC'} LIMIT ${Number(limit)}`, params);
}

// CSV export of the entries in the current tab + filters — admins only, and
// logged. Story text and the names of people in stories/photos are left
// out on purpose (that's the consent register's job, under Stories & consent).
router.get('/export.csv', async (req, res) => {
  if (!can.admin(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  const f = readFilters(req.query);
  const rows = await listEntries(f, { limit: 50000, forExport: true });
  rows.forEach(r => { r.photos = `${r.photos_received}/${r.photos_expected}`; r.conflict_open = r.conflict_open ? 'yes' : ''; });
  await audit(req, 'entry.export', 'field_entries', null, { rows: rows.length, filters: f });
  sendCsv(res, 'field-entries', rows, ['entry_id', 'entry_date', 'review_status', 'project_name', 'place_name', 'pillar', 'entry_type',
    'people_served', 'employees', 'hours_worked', 'monthly_revenue', 'note', 'recorded_by_name', 'source', 'photos',
    'latitude', 'longitude', 'location_source', 'reviewed_by_name', 'reviewed_at', 'review_reason', 'conflict_open', 'created_at']);
});

router.get('/', async (req, res) => {
  const f = readFilters(req.query);
  const [entries, countRows, projects, pillars, workers] = await Promise.all([
    listEntries(f),
    db.many('SELECT review_status, COUNT(*)::int n FROM field_entries WHERE withdrawn_at IS NULL GROUP BY 1'),
    db.many('SELECT project_id, name FROM projects ORDER BY name'),
    db.many('SELECT pillar_id, short_name FROM pillars ORDER BY sort_order'),
    db.many('SELECT DISTINCT u.user_id, u.full_name FROM staff_users u JOIN field_entries e ON e.recorded_by = u.user_id ORDER BY u.full_name'),
  ]);
  const counts = Object.fromEntries(countRows.map(r => [r.review_status, r.n]));
  // Keep the non-status filters when switching tabs.
  const keep = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'status' && v)).toString();
  const filtered = ['project', 'pillar', 'worker', 'source', 'from', 'to', 'q'].some(k => f[k]);
  res.render('admin/entries', { title: 'Field entries', entries, tab: f.status, f, keep, filtered, counts, TABS, projects, pillars, workers, REJECT_REASONS });
});

// Bulk actions. Each uses the SAME rules as deciding one entry, and each
// change is audit-logged on its own (with via: 'bulk').
//   Pending:        approve · send back (one reason for all) · reject (one reason for all)
//   Needs changes:  reject
//   Approved / Rejected: move back to Pending (with a note)
// Entries that no longer fit the action (someone else decided them a moment
// ago, photos still uploading, a phone conflict) are skipped and listed.
const BULK = {
  approve:   { from: ['pending'],                  done: 'Approved' },
  send_back: { from: ['pending'],                  done: 'Sent back' },
  reject:    { from: ['pending', 'needs_changes'], done: 'Rejected' },
  reopen:    { from: ['approved', 'rejected'],     done: 'Moved back to Pending' },
};
async function bulk(req, res) {
  const action = req.path.endsWith('bulk-approve') ? 'approve' : String(req.body.action || '');
  const ids = [].concat(req.body.ids || []).map(Number).filter(Number.isInteger).slice(0, 300);
  const back = '/admin/entries' + (req.body.back && String(req.body.back).startsWith('?') ? req.body.back : '');
  const rule = BULK[action];
  if (!rule) { flash(req, 'Choose what to do with the selected entries.', 'warn'); return res.redirect(back); }
  if (!ids.length) { flash(req, 'Tick at least one entry first.', 'warn'); return res.redirect(back); }
  // What the chosen action needs, checked before anything changes.
  let reason = null, detailBase = {};
  if (action === 'send_back') {
    reason = String(req.body.bulk_reason || '').trim().slice(0, 1000);
    if (!reason) { flash(req, 'Write what they should fix. Nothing was changed.', 'warn'); return res.redirect(back); }
    detailBase = { reason };
  }
  if (action === 'reject') {
    const code = String(req.body.reject_reason || '');
    const note = String(req.body.reject_note || '').trim().slice(0, 500);
    reason = rejectText(code, note);
    if (!reason) { flash(req, code === 'other' ? 'You chose “Other reason”, so write a note. Nothing was changed.' : 'Choose why they aren’t counted. Nothing was changed.', 'warn'); return res.redirect(back); }
    if (req.body.confirm_reject !== 'yes') { flash(req, 'Tick the box to confirm the reject. Nothing was changed.', 'warn'); return res.redirect(back); }
    detailBase = { reason_code: code, note: note || null, reason };
  }
  if (action === 'reopen') {
    const note = String(req.body.reopen_note || '').trim().slice(0, 300);
    if (!note) { flash(req, 'Say why they go back to Pending (kept in each entry’s History). Nothing was changed.', 'warn'); return res.redirect(back); }
    detailBase = { note };
  }
  const rows = await db.many(`
    SELECT e.entry_id, e.review_status, e.photos_expected, e.location_source,
           e.latitude::float AS lat, e.longitude::float AS lng, p.latitude::float AS proj_lat, p.longitude::float AS proj_lng,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id ${CONFLICT_JOIN}
    WHERE e.entry_id = ANY($1) AND e.withdrawn_at IS NULL`, [ids]);
  const changed = [];
  const skipped = { photos: [], conflict: [], moved: [], far: [] };
  const me = req.session.user.user_id;
  for (const r of rows) {
    if (!rule.from.includes(r.review_status)) { skipped.moved.push(r.entry_id); continue; }
    if (action === 'approve') {
      if (r.photos_received < r.photos_expected) { skipped.photos.push(r.entry_id); continue; }
      if (r.conflict_open) { skipped.conflict.push(r.entry_id); continue; }
      if ((entryDistance(r) ?? 0) > FAR_KM) { skipped.far.push(r.entry_id); continue; }
    }
    const to = { approve: 'approved', send_back: 'needs_changes', reject: 'rejected', reopen: 'pending' }[action];
    // "AND review_status = <what we just read>": if someone else decided it a
    // moment ago, this changes nothing and the entry is listed as skipped.
    const upd = await db.query(`UPDATE field_entries SET review_status=$2, review_reason=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now()
                                WHERE entry_id=$1 AND review_status=$5`,
      [r.entry_id, to, ['send_back', 'reject'].includes(action) ? reason : null, me, r.review_status]);
    if (!upd.rowCount) { skipped.moved.push(r.entry_id); continue; }
    changed.push(r.entry_id);
    const auditAction = { approve: 'entry.approve', send_back: 'entry.needs_changes', reject: 'entry.rejected', reopen: 'entry.reopen' }[action];
    await audit(req, auditAction, 'field_entry', r.entry_id, { ...detailBase, from_status: r.review_status, via: 'bulk' });
  }
  const list = a => a.map(id => 'E-' + id).join(', ');
  const notes = [];
  if (skipped.photos.length) notes.push(`${skipped.photos.length} still waiting for photos (${list(skipped.photos)})`);
  if (skipped.conflict.length) notes.push(`${skipped.conflict.length} with a phone conflict to resolve first (${list(skipped.conflict)})`);
  if (skipped.far.length) notes.push(`${skipped.far.length} recorded more than ${FAR_KM} km from the project, open each to check the location (${list(skipped.far)})`);
  if (skipped.moved.length) notes.push(`${skipped.moved.length} no longer in this list (${list(skipped.moved)})`);
  flash(req, `${rule.done} ${changed.length} entr${changed.length === 1 ? 'y' : 'ies'}.` + (notes.length ? ' Skipped: ' + notes.join('; ') + '.' : ''),
    notes.length ? 'warn' : 'ok');
  res.redirect(back);
}
router.post('/bulk', editorOnly, bulk);
router.post('/bulk-approve', editorOnly, bulk);   // older form address, still works

async function loadEntry(id) {
  return db.one(`
    SELECT e.*, e.latitude::float AS lat, e.longitude::float AS lng, p.name AS project_name, p.place_name, p.latitude::float AS proj_lat, p.longitude::float AS proj_lng, pl.name AS pillar_name, pl.slug AS pillar_slug,
           u.full_name AS recorded_by_name, r.full_name AS reviewed_by_name,
           ${CONFLICT_OPEN} AS conflict_open
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    JOIN staff_users u ON u.user_id = e.recorded_by LEFT JOIN staff_users r ON r.user_id = e.reviewed_by
    ${CONFLICT_JOIN}
    WHERE e.entry_id = $1`, [id]);
}

// A review form that failed its check comes back OPEN, with the error next
// to the field and what was typed still there (kept for one page view).
function formBack(req, id, form, error, values = {}) {
  req.session.reviewForm = { entry: id, form, error, values };
  return `${entryUrl(id, readContext(req.body.ctx))}#${form}`;
}

// Everything that happened to this entry (and its photos), oldest first:
// who uploaded it, who corrected it, who approved / sent back / rejected it
// and why. Read straight from the audit log, so it can't drift.
async function entryHistory(e, photoIds) {
  const rows = await db.many(`
    SELECT a.action, a.detail, a.created_at, u.full_name AS who
    FROM audit_log a LEFT JOIN staff_users u ON u.user_id = a.user_id
    WHERE (a.entity = 'field_entry' AND a.entity_id = $1)
       OR (a.entity = 'photo' AND a.entity_id = ANY($2))
    ORDER BY a.created_at, a.audit_id`, [String(e.entry_id), photoIds.map(String)]);
  const lines = rows.map(historyLine);
  // Entries made before the audit log existed (seed data, imports) still get a first line.
  if (!rows.some(r => r.action === 'entry.create')) {
    lines.unshift({ at: e.created_at, who: e.recorded_by_name, text: e.source === 'import' ? 'Imported from a spreadsheet' : 'Recorded', why: null });
  }
  return lines;
}

// The latest review decision (who, when, why) — reviewed_by alone isn't
// enough, because an office correction also updates it.
function lastDecision(history) {
  const decisions = ['entry.approve', 'entry.needs_changes', 'entry.rejected', 'entry.reopen'];
  for (let i = history.length - 1; i >= 0; i--) if (decisions.includes(history[i].action)) return history[i];
  return null;
}

const adminOnly = (req, res, next) => can.admin(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' });
router.get('/new', adminOnly, async (req, res) => {
  const projects = await db.many('SELECT project_id, name, place_name FROM projects WHERE is_active ORDER BY name');
  res.render('admin/entry-new', { title: 'Add field entry', projects, today: honiaraToday(), values: {}, errors: [] });
});
router.post('/new', adminOnly, async (req, res) => {
  const projects = await db.many('SELECT project_id, name, place_name, latitude, longitude FROM projects WHERE is_active ORDER BY name');
  const values = { ...req.body };
  const project = projects.find(p => p.project_id === Number(req.body.project_id));
  const type = String(req.body.entry_type || '');
  const date = String(req.body.entry_date || '');
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date + 'T00:00:00Z')) && new Date(date + 'T00:00:00Z').toISOString().slice(0,10) === date && date <= honiaraToday();
  const number = key => req.body[key] === '' || req.body[key] == null ? null : Number(req.body[key]);
  const fields = { people_served: number('people_served'), employees: number('employees'), hours_worked: number('hours_worked'), monthly_revenue: number('monthly_revenue') };
  const errors = [];
  if (!project) errors.push('Choose an active project.');
  if (!['visit','people_served','business_metrics'].includes(type)) errors.push('Choose Visit, People served, or Business metrics. To add a story, use Stories & consent so permission details are recorded.');
  if (!validDate) errors.push('Choose a valid date that is not in the future.');
  for (const [key, value] of Object.entries(fields)) if (value != null && (!Number.isFinite(value) || value < 0 || (key !== 'monthly_revenue' && !Number.isInteger(value)))) errors.push('Enter valid non-negative numbers for the metrics.');
  if (type === 'people_served' && fields.people_served == null) errors.push('Enter the number of people served.');
  if (type === 'business_metrics' && fields.employees == null && fields.hours_worked == null && fields.monthly_revenue == null) errors.push('Enter at least one business metric.');
  const note = String(req.body.note || '').trim().slice(0,2000);
  if (!note && Object.values(fields).every(v => v == null)) errors.push('Enter at least one metric or a note.');
  if (errors.length) return res.status(400).render('admin/entry-new', { title: 'Add field entry', projects, today: honiaraToday(), values, errors });
  const id = await db.tx(async c => {
    const row = (await c.query(`INSERT INTO field_entries
      (client_uuid, project_id, entry_type, entry_date, latitude, longitude, location_source, people_served, employees, hours_worked, monthly_revenue, note, recorded_by, review_status, source)
      VALUES ($1,$2,$3,$4,$5,$6,'project',$7,$8,$9,$10,$11,$12,'pending','field') RETURNING entry_id`,
      [randomUUID(), project.project_id, type, date, project.latitude, project.longitude, fields.people_served, fields.employees, fields.hours_worked, fields.monthly_revenue, note || null, req.session.user.user_id])).rows[0];
    return row.entry_id;
  });
  await audit(req, 'entry.create', 'field_entry', id, { via: 'admin_form', project_id: project.project_id, entry_type: type, review_status: 'pending' });
  flash(req, `Entry E-${id} created and sent to Pending review. It is not public until approved.`);
  res.redirect('/admin/entries/' + id);
});

router.post('/:id/restore-withdrawn', adminOnly, async (req, res) => {
  const id = Number(req.params.id);
  const row = await db.query('UPDATE field_entries SET withdrawn_at=NULL, withdrawn_by=NULL, withdrawal_reason=NULL, updated_at=now() WHERE entry_id=$1 AND withdrawn_at IS NOT NULL', [id]);
  if (row.rowCount) await audit(req, 'entry.restore_withdrawn', 'field_entry', id);
  flash(req, row.rowCount ? 'Entry restored. It remains in its previous review status.' : 'Entry was not withdrawn or could not be found.');
  res.redirect('/admin/entries/' + id);
});
router.get('/:id', async (req, res) => {
  const e = await loadEntry(Number(req.params.id));
  if (!e) return res.status(404).render('public/error', { title: 'Not found', message: 'No such entry.' });
  const photos = await db.many('SELECT * FROM photos WHERE entry_id = $1 ORDER BY photo_id', [e.entry_id]);
  const consent = await db.many('SELECT c.*, u.full_name AS recorded_by_name FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by WHERE c.photo_id = ANY($1) OR c.entry_id = $2',
    [photos.map(p => p.photo_id), e.entry_id]);
  const projects = await db.many('SELECT project_id, name FROM projects WHERE is_active ORDER BY name');
  const pins = map.pinsFrom([{ id: e.entry_id, lat: e.lat, lng: e.lng, label: e.project_name, pillar_slug: e.pillar_slug }]);
  const ctx = readContext(req.query);
  // "Skip to next pending" only while working through pending entries.
  const nextPending = e.review_status === 'pending' && ['', 'pending', 'all'].includes(ctx.list) ? await nextPendingIn(ctx, e.entry_id) : null;
  const backList = ctx.list || 'pending';
  const history = await entryHistory(e, photos.map(p => p.photo_id));
  const km = entryDistance(e);
  let form = req.session.reviewForm;
  if (form) delete req.session.reviewForm;
  if (!form || form.entry !== e.entry_id) form = { values: {} };
  res.render('admin/entry', {
    title: `Entry E-${e.entry_id}`, e, photos, consent, projects, map, pins, nextPending,
    ctxQuery: contextQuery(ctx), backUrl: listUrl(ctx, backList), backList, nextUrl: nextPending ? entryUrl(nextPending.entry_id, ctx, 'pending') : null,
    history, decision: lastDecision(history), REJECT_REASONS, km, far: km != null && km > FAR_KM, FAR_KM, form,
  });
});

// Edit fields (office corrections). Bumps `version`, so a phone holding an
// older copy gets the side-by-side conflict screen instead of overwriting.
router.post('/:id/edit', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const before = await loadEntry(id);
  if (!before) return res.status(404).render('public/error', { title: 'Not found', message: 'No such entry.' });
  if (before.withdrawn_at) { flash(req, 'Restore this withdrawn entry before editing it.', 'warn'); return res.redirect(entryUrl(id, readContext(req.body.ctx))); }
  if (changedSinceOpened(req, before)) return staleBack(req, res, id);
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
  res.redirect(entryUrl(id, readContext(req.body.ctx)));
});

// Did a new upload change this entry after the reviewer opened it? The review
// and edit forms send the version they showed (security review L12), so nobody
// approves or edits something they haven't seen.
const changedSinceOpened = (req, e) => req.body.version != null && req.body.version !== '' && Number(req.body.version) !== Number(e.version);
function staleBack(req, res, id) {
  flash(req, 'This entry changed after you opened it (a newer copy arrived from the phone). Look at it again, then decide.', 'warn');
  return res.redirect(entryUrl(id, readContext(req.body.ctx)));
}

router.post('/:id/review', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const decision = req.body.decision;
  const e = await loadEntry(id);
  if (!e) return res.status(404).render('public/error', { title: 'Not found', message: 'No such entry.' });
  if (e.withdrawn_at) { flash(req, 'Restore this withdrawn entry before reviewing it.', 'warn'); return res.redirect(entryUrl(id, readContext(req.body.ctx))); }
  const ctx = readContext(req.body.ctx);
  if (!['approved', 'needs_changes', 'rejected'].includes(decision)) return res.redirect(entryUrl(id, ctx));
  if (changedSinceOpened(req, e)) return staleBack(req, res, id);
  let reason = String(req.body.reason || '').trim().slice(0, 1000);
  let detail = reason ? { reason } : {};
  if (decision === 'needs_changes' && !reason) {
    return res.redirect(formBack(req, id, 'changes', 'Write what they should fix. The field worker sees this on their phone.'));
  }
  if (decision === 'rejected') {
    // Rejecting needs a reason AND the explicit confirm box (no one-click rejects).
    const code = String(req.body.reject_reason || '');
    const note = String(req.body.reject_note || '').trim().slice(0, 500);
    const values = { code: REJECT_REASONS[code] ? code : '', note };
    reason = rejectText(code, note);
    if (!reason) {
      return res.redirect(formBack(req, id, 'reject', code === 'other'
        ? { field: 'note', text: 'You chose “Other reason”, so write a note. The field worker sees your note instead of a standard reason.' }
        : { field: 'reason', text: 'Choose why it isn’t counted.' }, values));
    }
    if (req.body.confirm_reject !== 'yes') {
      return res.redirect(formBack(req, id, 'reject', { field: 'confirm', text: 'Tick this box to confirm. Nothing has been changed yet.' }, values));
    }
    detail = { reason_code: code, note: note || null, reason, from_status: e.review_status };
  }
  const photosReceived = (await db.one('SELECT COUNT(*)::int n FROM photos WHERE entry_id = $1', [id])).n;
  if (decision === 'approved' && photosReceived < e.photos_expected) {
    flash(req, `Still waiting for ${e.photos_expected - photosReceived} photo(s) to upload. Approve once they arrive.`, 'warn');
    return res.redirect(entryUrl(id, ctx));
  }
  if (decision === 'approved') {
    // Recorded far from the project? A person must confirm they checked it.
    const km = entryDistance(e);
    if (km != null && km > FAR_KM) {
      if (req.body.location_checked !== 'yes') {
        return res.redirect(formBack(req, id, 'approve', `Tick “I checked the location” first. This entry was recorded ${Math.round(km)} km from the project.`));
      }
      detail = { location_checked: true, distance_km: Math.round(km) };
    }
  }
  // "AND version = ..." makes the decision apply only to the version that was on
  // screen: if the phone re-sent the entry a moment ago, nothing changes.
  const done = await db.one(`UPDATE field_entries SET review_status=$2, review_reason=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now()
    WHERE entry_id=$1 AND version=$5 RETURNING entry_id`,
    [id, decision, decision === 'approved' ? null : reason || null, req.session.user.user_id, e.version]);
  if (!done) return staleBack(req, res, id);
  await audit(req, `entry.${decision === 'approved' ? 'approve' : decision}`, 'field_entry', id, detail);
  const msg = {
    approved: `Approved E-${id}. It now counts in the public results and map.`,
    needs_changes: `Sent E-${id} back to the field worker with your reason.`,
    rejected: `Rejected E-${id}. It won't count anywhere; the field worker sees your reason after their next sync. You can undo this from the entry page.`,
  };
  // Where next? Pending entries (opened from Pending or All) move on to the
  // next pending entry in the same list; other lists go back to that list.
  if (e.review_status === 'pending' && ['', 'pending', 'all'].includes(ctx.list)) {
    const next = await nextPendingIn(ctx, id);
    if (next) { flash(req, msg[decision] + ' Here is the next pending entry.'); return res.redirect(entryUrl(next.entry_id, ctx, 'pending')); }
    flash(req, msg[decision] + ' That was the last pending entry.');
    return res.redirect(listUrl(ctx, ctx.list || 'pending'));
  }
  flash(req, msg[decision]);
  res.redirect(listUrl(ctx, ctx.list || e.review_status));
});

// Undo a decision: put an approved / rejected / sent-back entry back in the
// Pending queue. Needs a short note (kept in the history).
router.post('/:id/reopen', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const note = String(req.body.note || '').trim().slice(0, 300);
  const ctx = readContext(req.body.ctx);
  const e = await db.one('SELECT entry_id, review_status FROM field_entries WHERE entry_id = $1', [id]);
  if (!e) return res.status(404).render('public/error', { title: 'Not found', message: 'No such entry.' });
  if (e.review_status === 'pending') return res.redirect(entryUrl(id, ctx));
  if (!note) {
    return res.redirect(formBack(req, id, 'undo', 'Say why it goes back to Pending. This note is kept in the History.'));
  }
  await db.query(`UPDATE field_entries SET review_status='pending', review_reason=NULL, reviewed_by=$2, reviewed_at=now(), updated_at=now() WHERE entry_id=$1`,
    [id, req.session.user.user_id]);
  await audit(req, 'entry.reopen', 'field_entry', id, { from_status: e.review_status, note });
  flash(req, `Moved E-${id} back to Pending.`);
  res.redirect(listUrl(ctx, ctx.list || e.review_status));
});

module.exports = router;
