// Field sync API. Design rules:
//  1. IDEMPOTENT. The phone makes each entry/photo id (client_uuid) and
//     each submit id (edit_id). Sending the same thing twice — e.g. after
//     the connection drops mid-upload — never creates a duplicate.
//  2. NO SILENT OVERWRITES. The phone says which server `version` it
//     edited. If the office changed the entry since, we answer 409 with
//     both versions and the field worker chooses (screen B7).
//  3. Field staff never set review_status (decision 7). Every field
//     submit (re)enters 'pending'.
//  4. Photos arrive only with consent resolved (decision 6).
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../lib/db');
const csrf = require('../lib/csrf');
const audit = require('../lib/audit');
const { requireRole } = require('../lib/auth');
const { honiaraToday } = require('../lib/format');

const router = express.Router();
router.use(requireRole('field', 'admin'));

const photoStore = require('../lib/photoStore');   // S3 when S3_BUCKET is set, otherwise the disk folder (lib/uploads.js)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },   // photos are compressed on the phone; 2 MB is a generous ceiling
  fileFilter: (req, file, cb) => cb(null, ['image/jpeg', 'image/webp'].includes(file.mimetype)),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PHOTOS_PER_ENTRY = 30;

// Consent names are checked HERE as well as on the phone (security review M3):
// a crafted or buggy upload must not save a story or photo of a child with no
// guardian, or "consent" with no names. Every person needs a name; every child
// needs a parent/guardian's name; a consent date must be a real date, not in
// the future. Returns an error code, or null if the list is fine.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
function badConsentDate(d) {
  if (d == null || d === '') return false;                      // blank = today (server fills it in)
  if (!DATE.test(String(d)) || Number.isNaN(Date.parse(d + 'T00:00:00Z'))) return true;
  const tomorrow = new Date(Date.parse(honiaraToday() + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  return String(d) > tomorrow || String(d) < '2020-01-01';
}
function consentProblem(list) {
  if (!Array.isArray(list) || !list.length) return 'consent_names_required';
  for (const p of list) {
    if (!p || typeof p !== 'object' || !String(p.name || '').trim()) return 'consent_names_required';
    if (p.is_child && !String(p.guardian || '').trim()) return 'guardian_required';
    if (badConsentDate(p.date)) return 'bad_consent_date';
  }
  return null;
}

// Is this really a JPEG or WebP? Checks the file's first bytes, not just the
// type the phone claims (security review L8).
const looksLikeImage = buf => buf && buf.length > 12 && (
  (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) ||
  (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'));
const intOrNull = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
const numOrNull = v => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v)));

// Everything the phone needs to work offline, refreshed on every sync.
router.get('/bootstrap', async (req, res) => {
  const user = req.session.user;
  const projects = await db.many(`
    SELECT p.project_id, p.name, p.kind, p.place_name, p.latitude::float AS lat, p.longitude::float AS lng,
           pl.pillar_id, pl.name AS pillar_name, pl.sort_order,
           le.entry_date AS last_entry_date, le.full_name AS last_entry_by
    FROM projects p JOIN pillars pl ON pl.pillar_id = p.pillar_id
    LEFT JOIN LATERAL (
      SELECT e.entry_date, u.full_name FROM field_entries e JOIN staff_users u ON u.user_id = e.recorded_by
      WHERE e.project_id = p.project_id AND e.source = 'field' AND e.review_status <> 'rejected'
      ORDER BY e.entry_date DESC, e.entry_id DESC LIMIT 1) le ON TRUE
    WHERE p.is_active AND pl.is_active
    ORDER BY pl.sort_order, p.name`);
  const entries = await db.many(`
    SELECT e.client_uuid, e.entry_id, e.project_id, e.entry_type, e.entry_date, e.latitude::float AS latitude,
           e.longitude::float AS longitude, e.location_source, e.people_served, e.employees, e.hours_worked,
           e.monthly_revenue::float AS monthly_revenue, e.story_text, e.story_consent_confirmed, e.note, e.review_status, e.review_reason,
           e.reviewed_at, e.version, e.photos_expected, e.updated_at, e.withdrawn_at, e.withdrawal_reason,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received
    FROM field_entries e
    WHERE e.recorded_by = $1 AND e.source = 'field'
    ORDER BY e.entry_date DESC, e.entry_id DESC LIMIT 200`, [user.user_id]);
  // "?fresh=<code>": the phone asking "did someone JUST sign in here?" Only the
  // one-time code from that sign-in says yes (security review H2), so an old
  // session left on a shared phone can't unlock the app for the next person.
  let freshOk = false;
  if (req.query.fresh && req.session.freshNonce && String(req.query.fresh) === req.session.freshNonce) {
    freshOk = true;
    delete req.session.freshNonce;
  }
  res.json({
    fresh_ok: freshOk,
    user: { user_id: user.user_id, full_name: user.full_name, base_location: user.base_location },
    csrf: csrf.ensureToken(req),
    projects, entries, serverTime: new Date().toISOString(),
  });
});

// Create or update one entry (no photos — those go up one by one below,
// so an interrupted upload resumes at the next photo, not from scratch).
router.put('/entries/:uuid', async (req, res) => {
  const uuid = req.params.uuid;
  if (!UUID.test(uuid)) return res.status(400).json({ error: 'bad_id' });
  const b = req.body;
  const user = req.session.user;

  const project = await db.one('SELECT project_id, latitude, longitude FROM projects WHERE project_id = $1', [b.project_id]);
  if (!project) return res.status(400).json({ error: 'unknown_project' });
  if (!['visit', 'people_served', 'business_metrics', 'story'].includes(b.entry_type)) return res.status(400).json({ error: 'bad_type' });
  if (b.entry_type === 'story' && (!b.story_text || !Array.isArray(b.story_people) || !b.story_people.length || b.story_consent_confirmed !== true)) {
    return res.status(400).json({ error: 'story_needs_consent' });
  }
  if (b.entry_type === 'story') {
    const problem = consentProblem(b.story_people);
    if (problem) return res.status(400).json({ error: problem });
  }

  const fields = {
    project_id: project.project_id,
    entry_type: b.entry_type,
    entry_date: /^\d{4}-\d{2}-\d{2}$/.test(b.entry_date) ? b.entry_date : honiaraToday(),
    latitude: numOrNull(b.latitude) == null ? project.latitude : Number(b.latitude),
    longitude: numOrNull(b.longitude) == null ? project.longitude : Number(b.longitude),
    location_source: b.location_source === 'gps' && b.latitude != null ? 'gps' : 'project',
    people_served: intOrNull(b.people_served),
    employees: intOrNull(b.employees),
    hours_worked: intOrNull(b.hours_worked),
    monthly_revenue: numOrNull(b.monthly_revenue),
    story_text: b.entry_type === 'story' ? String(b.story_text).slice(0, 5000) : null,
    story_consent_confirmed: b.entry_type === 'story' && b.story_consent_confirmed === true,
    note: b.note ? String(b.note).slice(0, 2000) : null,
    photos_expected: intOrNull(b.photos_expected) || 0,
  };

  const result = await db.tx(async client => {
    let existing = (await client.query('SELECT * FROM field_entries WHERE client_uuid = $1 FOR UPDATE', [uuid])).rows[0];

    if (!existing) {
      // ON CONFLICT DO NOTHING: if the phone sent the same new entry twice at
      // the same instant (e.g. it reconnected while a screen was reloading),
      // only one insert wins; the other falls through to the "already exists"
      // path below and gets a normal answer instead of a database error.
      const ins = await client.query(`
        INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, location_source,
          people_served, employees, hours_worked, monthly_revenue, story_text, story_consent_confirmed, note, photos_expected, recorded_by, last_edit_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
        ON CONFLICT (client_uuid) DO NOTHING
        RETURNING entry_id, version, review_status`,
        [uuid, fields.project_id, fields.entry_type, fields.entry_date, fields.latitude, fields.longitude, fields.location_source,
         fields.people_served, fields.employees, fields.hours_worked, fields.monthly_revenue, fields.story_text, fields.story_consent_confirmed, fields.note,
         fields.photos_expected, user.user_id, b.edit_id || null]);
      if (ins.rows[0]) {
        await saveStoryConsent(client, ins.rows[0].entry_id, b, user);
        return { status: 200, body: ins.rows[0], created: true };
      }
      existing = (await client.query('SELECT * FROM field_entries WHERE client_uuid = $1 FOR UPDATE', [uuid])).rows[0];
    }

    if (existing.recorded_by !== user.user_id && user.role !== 'admin') return { status: 403, body: { error: 'not_yours' } };

    // Same submit sent again (response was lost) -> harmless, just confirm.
    if (b.edit_id && existing.last_edit_id === b.edit_id) {
      return { status: 200, body: { entry_id: existing.entry_id, version: existing.version, review_status: existing.review_status } };
    }
    if (existing.withdrawn_at) return { status: 409, body: { error: 'withdrawn', withdrawn_at: existing.withdrawn_at, withdrawal_reason: existing.withdrawal_reason } };
    if (['approved', 'rejected'].includes(existing.review_status)) {
      return { status: 409, body: { error: 'locked', server: await serverCopy(client, existing.entry_id) } };
    }
    // The phone edited an older version than the office has -> conflict (B7).
    if (Number(b.base_version) !== existing.version) {
      return { status: 409, body: { error: 'conflict', server: await serverCopy(client, existing.entry_id) } };
    }
    const upd = await client.query(`
      UPDATE field_entries SET project_id=$2, entry_type=$3, entry_date=$4, latitude=$5, longitude=$6, location_source=$7,
        people_served=$8, employees=$9, hours_worked=$10, monthly_revenue=$11, story_text=$12, story_consent_confirmed=$13, note=$14, photos_expected=$15,
        review_status='pending', review_reason=NULL, version=version+1, last_edit_id=$16, updated_at=now()
      WHERE entry_id=$1 RETURNING entry_id, version, review_status`,
      [existing.entry_id, fields.project_id, fields.entry_type, fields.entry_date, fields.latitude, fields.longitude, fields.location_source,
       fields.people_served, fields.employees, fields.hours_worked, fields.monthly_revenue, fields.story_text, fields.story_consent_confirmed, fields.note,
       fields.photos_expected, b.edit_id || null]);
    await saveStoryConsent(client, existing.entry_id, b, user);
    return { status: 200, body: upd.rows[0], resubmitted: true };
  });

  if (result.created) await audit(req, 'entry.create', 'field_entry', result.body.entry_id, { via: 'field_sync' });
  if (result.resubmitted) {
    await audit(req, 'entry.resubmit', 'field_entry', result.body.entry_id, { via: 'field_sync' });
    await resolveOpenConflict(req, result.body.entry_id, 'keep_mine');
  }
  if (result.status === 409 && result.body.error === 'conflict') {
    await audit(req, 'entry.conflict_detected', 'field_entry', result.body.server.entry_id, {
      via: 'field_sync',
      base_version: b.base_version,
      server_version: result.body.server.version,
    });
  }
  res.status(result.status).json(result.body);
});

// The phone calls this when the worker chooses the office's version.
// "Keep my version" is resolved only after its retry is accepted above.
router.post('/entries/:uuid/conflict/resolve', csrf.check, async (req, res) => {
  const uuid = req.params.uuid;
  if (!UUID.test(uuid)) return res.status(400).json({ error: 'bad_id' });
  const entry = await db.one('SELECT entry_id, recorded_by FROM field_entries WHERE client_uuid = $1', [uuid]);
  if (!entry) return res.status(404).json({ error: 'not_found' });
  if (entry.recorded_by !== req.session.user.user_id && req.session.user.role !== 'admin') {
    return res.status(403).json({ error: 'not_yours' });
  }
  const resolved = await resolveOpenConflict(req, entry.entry_id, 'keep_office');
  if (!resolved) return res.status(409).json({ error: 'no_open_conflict' });
  res.json({ ok: true });
});

// A field worker may withdraw their own synced entry, but the record and history stay in the database.
router.post('/entries/:uuid/withdraw', csrf.check, async (req, res) => {
  const uuid = req.params.uuid;
  if (!UUID.test(uuid)) return res.status(400).json({ error: 'bad_id' });
  const reason = String(req.body.reason || '').trim().slice(0, 500);
  if (reason.length < 5) return res.status(400).json({ error: 'reason_required' });
  const entry = await db.one('SELECT entry_id, recorded_by, review_status, withdrawn_at FROM field_entries WHERE client_uuid=$1', [uuid]);
  if (!entry) return res.status(404).json({ error: 'not_found' });
  if (entry.recorded_by !== req.session.user.user_id && req.session.user.role !== 'admin') return res.status(403).json({ error: 'not_yours' });
  if (entry.withdrawn_at) return res.status(409).json({ error: 'already_withdrawn' });
  if (!['pending','approved','needs_changes'].includes(entry.review_status)) return res.status(409).json({ error: 'not_withdrawable' });
  const saved = await db.query('UPDATE field_entries SET withdrawn_at=now(), withdrawn_by=$2, withdrawal_reason=$3, updated_at=now() WHERE entry_id=$1 AND withdrawn_at IS NULL', [entry.entry_id, req.session.user.user_id, reason]);
  if (!saved.rowCount) return res.status(409).json({ error: 'already_withdrawn' });
  await audit(req, 'entry.withdraw', 'field_entry', entry.entry_id, { reason });
  res.json({ ok: true, withdrawn_at: new Date().toISOString(), withdrawal_reason: reason });
});

async function resolveOpenConflict(req, entryId, via) {
  const state = await db.one(`
    SELECT
      MAX(created_at) FILTER (WHERE action = 'entry.conflict_detected') AS detected_at,
      MAX(created_at) FILTER (WHERE action = 'entry.conflict_resolved') AS resolved_at
    FROM audit_log
    WHERE entity = 'field_entry' AND entity_id = $1
  `, [String(entryId)]);
  if (!state?.detected_at ||
      (state.resolved_at && new Date(state.resolved_at) >= new Date(state.detected_at))) return false;
  await audit(req, 'entry.conflict_resolved', 'field_entry', entryId, { via });
  return true;
}

async function saveStoryConsent(client, entryId, b, user) {
  if (b.entry_type !== 'story') return;
  await client.query('DELETE FROM consent_people WHERE entry_id = $1 AND photo_id IS NULL', [entryId]);
  for (const p of b.story_people) {        // already checked by consentProblem()
    await client.query(
      `INSERT INTO consent_people (entry_id, person_name, is_child, guardian_name, consented_on, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`,
      [entryId, String(p.name).trim().slice(0, 120), !!p.is_child, p.is_child ? String(p.guardian).trim().slice(0, 120) : null,
       p.date || honiaraToday(), user.user_id]);
  }
}

async function serverCopy(client, entryId) {
  // Return the complete office-side entry snapshot needed by the phone's
  // conflict screen and by "Keep office version". Photos remain in their
  // own store; include their server count rather than photo binary data.
  return (await client.query(`
    SELECT e.client_uuid, e.entry_id, e.project_id, e.entry_type, e.entry_date,
           e.latitude::float AS latitude, e.longitude::float AS longitude, e.location_source,
           e.people_served, e.employees, e.hours_worked, e.monthly_revenue::float AS monthly_revenue,
           e.story_text, e.story_consent_confirmed, e.note, e.review_status, e.review_reason, e.version,
           e.photos_expected,
           (SELECT COUNT(*)::int FROM photos ph WHERE ph.entry_id = e.entry_id) AS photos_received,
           COALESCE((
             SELECT json_agg(json_build_object(
               'name', cp.person_name,
               'is_child', cp.is_child,
               'guardian', cp.guardian_name,
               'date', cp.consented_on
             ) ORDER BY cp.consent_id)
             FROM consent_people cp
             WHERE cp.entry_id = e.entry_id AND cp.photo_id IS NULL
           ), '[]'::json) AS story_people,
           e.updated_at, u.full_name AS changed_by
    FROM field_entries e
    LEFT JOIN staff_users u ON u.user_id = e.reviewed_by
    WHERE e.entry_id = $1`, [entryId])).rows[0];
}

// One photo at a time. multer parses the multipart body first, THEN we
// check the CSRF token (it's inside that body/header).
router.put('/photos/:uuid', upload.single('photo'), csrf.check, async (req, res) => {
  const uuid = req.params.uuid;
  if (!UUID.test(uuid)) return res.status(400).json({ error: 'bad_id' });
  const already = await db.one('SELECT photo_id FROM photos WHERE client_uuid = $1', [uuid]);
  if (already) return res.json({ photo_id: already.photo_id, duplicate: true });   // retry -> fine

  if (!req.file) return res.status(400).json({ error: 'no_photo' });
  const status = req.body.consent_status;
  // Decision 6: photos still needing consent never leave the phone.
  if (!['no_people', 'consent_recorded'].includes(status)) return res.status(400).json({ error: 'consent_unresolved' });
  let people = [];
  try { people = JSON.parse(req.body.people || '[]'); } catch { return res.status(400).json({ error: 'consent_names_required' }); }
  if (status === 'consent_recorded') {
    const problem = consentProblem(people) || (badConsentDate(req.body.consent_date) ? 'bad_consent_date' : null);
    if (problem) return res.status(400).json({ error: problem });
  } else people = [];                                       // "no people in this photo"
  if (!looksLikeImage(req.file.buffer)) return res.status(400).json({ error: 'not_an_image' });

  const entry = await db.one('SELECT entry_id, recorded_by, review_status, withdrawn_at FROM field_entries WHERE client_uuid = $1', [req.body.entry_uuid]);
  if (!entry) return res.status(409).json({ error: 'entry_not_synced_yet' });
  if (entry.recorded_by !== req.session.user.user_id && req.session.user.role !== 'admin') return res.status(403).json({ error: 'not_yours' });
  // Security review H1: once an entry is approved (public) or rejected, no new
  // photos can be added to it. Otherwise a photo could skip office review and
  // appear on the public site straight away.
  if (entry.withdrawn_at || ['approved', 'rejected'].includes(entry.review_status)) return res.status(409).json({ error: entry.withdrawn_at ? 'withdrawn' : 'locked' });
  const count = (await db.one('SELECT COUNT(*)::int AS n FROM photos WHERE entry_id = $1', [entry.entry_id])).n;
  if (count >= MAX_PHOTOS_PER_ENTRY) return res.status(400).json({ error: 'too_many_photos' });

  const fileName = `${uuid}.jpg`;
  // S3 (shared by every server) when S3_BUCKET is set; otherwise disk.
  try { await photoStore.save(fileName, req.file.buffer, 'image/jpeg'); }
  catch (err) { console.error('[photos] save failed:', err.name || err.message); return res.status(503).json({ error: 'storage_unavailable' }); }
  const row = await db.tx(async client => {
    const ph = (await client.query(
      `INSERT INTO photos (client_uuid, entry_id, file_name, bytes, original_bytes, consent_status)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (client_uuid) DO NOTHING RETURNING photo_id`,
      [uuid, entry.entry_id, fileName, req.file.size, intOrNull(req.body.original_bytes), status])).rows[0];
    if (ph && status === 'consent_recorded') {
      for (const p of people) {              // already checked by consentProblem()
        await client.query(
          `INSERT INTO consent_people (photo_id, person_name, is_child, guardian_name, consented_on, recorded_by) VALUES ($1,$2,$3,$4,$5,$6)`,
          [ph.photo_id, String(p.name).trim().slice(0, 120), !!p.is_child, p.is_child ? String(p.guardian).trim().slice(0, 120) : null,
           req.body.consent_date || honiaraToday(), req.session.user.user_id]);
      }
    }
    return ph;
  });
  res.json({ photo_id: row?.photo_id });
});

module.exports = router;
