// C6 — Stories & consent: every photo and story with who consented and
// when. "Withdraw" takes it off the public site immediately.
// Also:
//   - Edit consent (admins + editors): fix a name/guardian/date, add a
//     missed person, remove a person, or change a photo from "No people" to
//     "Consent recorded". Every edit goes in the audit log with before/after.
//   - Consent register CSV (admins only): one row per person, withdrawn
//     items included and marked. Exports are logged (they contain names).
//   - Removal requests from the public form (/privacy/remove): staff match
//     the request to a public photo/story and withdraw it in one step.
const express = require('express');
const { randomUUID } = require('node:crypto');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { can } = require('../../lib/auth');
const { fmtDate, honiaraToday, latestToday } = require('../../lib/format');
const { businessDaysSince } = require('../../lib/businessDays');

const router = express.Router();
const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
const PEOPLE_JSON = `COALESCE((SELECT json_agg(json_build_object('name', c.person_name, 'child', c.is_child, 'guardian', c.guardian_name, 'on', c.consented_on, 'by', u.full_name) ORDER BY c.consent_id)
                FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by WHERE %WHERE%), '[]')`;

router.get('/', async (req, res) => {
  const show = req.query.show === 'withdrawn' ? 'withdrawn' : 'active';
  const photoWhere = show === 'withdrawn' ? 'ph.withdrawn_at IS NOT NULL' : 'ph.withdrawn_at IS NULL';
  const storyWhere = show === 'withdrawn' ? 'e.story_withdrawn_at IS NOT NULL' : 'e.story_withdrawn_at IS NULL';
  const photos = await db.many(`
    SELECT ph.*, e.entry_id, e.review_status, p.name AS project_name, w.full_name AS withdrawn_by_name,
      ${PEOPLE_JSON.replace('%WHERE%', 'c.photo_id = ph.photo_id')} AS people
    FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
    LEFT JOIN staff_users w ON w.user_id = ph.withdrawn_by
    WHERE ${photoWhere}
    ORDER BY ph.created_at DESC`);
  const stories = await db.many(`
    SELECT e.entry_id, e.story_text, e.entry_date, e.review_status, e.story_withdrawn_at, p.name AS project_name,
      ${PEOPLE_JSON.replace('%WHERE%', 'c.entry_id = e.entry_id AND c.photo_id IS NULL')} AS people
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id
    WHERE e.entry_type = 'story' AND ${storyWhere} ORDER BY e.entry_date DESC`);
  const withdrawnCount = (await db.one(`SELECT
    (SELECT COUNT(*)::int FROM photos WHERE withdrawn_at IS NOT NULL) +
    (SELECT COUNT(*)::int FROM field_entries WHERE entry_type = 'story' AND story_withdrawn_at IS NOT NULL) AS n`)).n;
  const openRequests = (await db.one("SELECT COUNT(*)::int AS n FROM removal_requests WHERE status IN ('new','in_progress')")).n;
  res.render('admin/stories', { title: 'Stories & consent', photos, stories, openRequests, show, withdrawnCount });
});

// Create a story from the office. It starts Pending and cannot appear publicly
// until it passes the normal review process. A named consent record is required.
router.get('/new', editorOnly, async (req, res) => {
  const projects = await db.many('SELECT project_id, name, place_name FROM projects WHERE is_active ORDER BY name');
  res.render('admin/story-new', { title: 'Add a story', projects, today: honiaraToday(), values: {}, errors: [] });
});

router.post('/new', editorOnly, async (req, res) => {
  const projects = await db.many('SELECT project_id, name, place_name FROM projects WHERE is_active ORDER BY name');
  const projectId = Number(req.body.project_id);
  const project = projects.find(p => p.project_id === projectId);
  const entryDate = String(req.body.entry_date || '').trim();
  const storyText = String(req.body.story_text || '').trim();
  const today = honiaraToday();
  const validIsoDate = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  const validDate = validIsoDate(entryDate) && entryDate <= today;
  const people = [1, 2, 3].map(n => ({
    name: String(req.body['person_name_' + n] || '').trim(),
    child: req.body['person_child_' + n] === 'on',
    guardian: String(req.body['person_guardian_' + n] || '').trim(),
    date: String(req.body['person_date_' + n] || '').trim()
  })).filter(p => p.name);
  const errors = [];
  if (!project) errors.push('Choose an active project.');
  if (!validDate) errors.push('Choose a valid story date that is not in the future.');
  if (storyText.length < 20 || storyText.length > 10000) errors.push('Write a story between 20 and 10,000 characters.');
  if (!people.length) errors.push('Add at least one person who gave permission for this story to be shared.');
  if (people.some(p => p.child && !p.guardian)) errors.push('A parent or guardian name is required for every child.');
  if (people.some(p => !validIsoDate(p.date) || p.date > today)) errors.push('Each consent date must be valid and cannot be in the future.');
  const values = { ...req.body, project_id: String(req.body.project_id || ''), entry_date: entryDate, story_text: storyText };
  if (errors.length) return res.status(400).render('admin/story-new', { title: 'Add a story', projects, today, values, errors });
  const entryId = await db.tx(async c => {
    const row = (await c.query(`INSERT INTO field_entries
      (client_uuid, project_id, entry_type, entry_date, story_text, story_consent_confirmed, recorded_by, review_status, source)
      VALUES ($1,$2,'story',$3,$4,TRUE,$5,'pending','field') RETURNING entry_id`,
      [randomUUID(), projectId, entryDate, storyText, req.session.user.user_id])).rows[0];
    for (const p of people) {
      await c.query(`INSERT INTO consent_people
        (entry_id, person_name, is_child, guardian_name, consented_on, recorded_by)
        VALUES ($1,$2,$3,$4,$5,$6)`,
        [row.entry_id, p.name.slice(0, 120), p.child, p.child ? p.guardian.slice(0, 120) : null, p.date, req.session.user.user_id]);
    }
    return row.entry_id;
  });
  await audit(req, 'story.create', 'field_entry', entryId, { project_id: projectId, consent_people: people.length, review_status: 'pending' });
  flash(req, 'Story added with consent details. It is Pending review and is not public yet.');
  res.redirect('/admin/stories');
});

// ------------------------------------------------------- removal requests
const REQ_STATUSES = { new: 'New', in_progress: 'In progress', done: 'Done — removed', not_found: 'Closed — not found' };
const RELATIONSHIP = { me: 'The person themselves', my_child: 'Parent / guardian', family: 'Family member', other: 'Someone else' };
const KIND = { photo: 'Photo', story: 'Story', not_sure: 'Not sure' };
const REMOVAL_DAYS = 2;   // promised on the public form
const isOpen = r => ['new', 'in_progress'].includes(r.status);
const withFlags = r => ({ ...r, age: businessDaysSince(r.created_at), overdue: isOpen(r) && businessDaysSince(r.created_at) > REMOVAL_DAYS });

router.get('/requests', async (req, res) => {
  const show = req.query.show === 'all' ? 'all' : 'open';
  const rows = (await db.many(`
    SELECT r.*, u.full_name AS handled_by_name FROM removal_requests r LEFT JOIN staff_users u ON u.user_id = r.handled_by
    ${show === 'open' ? "WHERE r.status IN ('new','in_progress')" : ''} ORDER BY r.created_at ${show === 'open' ? 'ASC' : 'DESC'}`)).map(withFlags);
  res.render('admin/removal-requests', { title: 'Removal requests', rows, show, REQ_STATUSES, RELATIONSHIP, KIND, REMOVAL_DAYS });
});

// Everything currently visible on the public site, so staff can pick the match.
async function publicItems() {
  const photos = await db.many(`
    SELECT ph.photo_id, e.entry_id, e.entry_date, p.name AS project_name, pl.short_name AS pillar,
      (SELECT string_agg(c.person_name, ', ') FROM consent_people c WHERE c.photo_id = ph.photo_id) AS people
    FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE e.review_status = 'approved' AND ph.withdrawn_at IS NULL ORDER BY ph.photo_id DESC LIMIT 100`);
  const stories = await db.many(`
    SELECT e.entry_id, e.entry_date, e.story_text, p.name AS project_name, pl.short_name AS pillar,
      (SELECT string_agg(c.person_name, ', ') FROM consent_people c WHERE c.entry_id = e.entry_id AND c.photo_id IS NULL) AS people
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE e.entry_type = 'story' AND e.review_status = 'approved' AND e.story_withdrawn_at IS NULL ORDER BY e.entry_date DESC LIMIT 100`);
  return { photos, stories };
}

async function loadRequest(id) {
  const r = await db.one(`SELECT r.*, u.full_name AS handled_by_name FROM removal_requests r LEFT JOIN staff_users u ON u.user_id = r.handled_by WHERE r.request_id = $1`, [id]);
  return r ? withFlags(r) : null;
}

router.get('/requests/:id', async (req, res, next) => {
  const r = await loadRequest(Number(req.params.id));
  if (!r) return next();
  const history = await db.many(`SELECT a.action, a.created_at, a.detail, u.full_name FROM audit_log a LEFT JOIN staff_users u ON u.user_id = a.user_id
                                 WHERE a.entity = 'removal_request' AND a.entity_id = $1 ORDER BY a.created_at DESC`, [String(r.request_id)]);
  res.render('admin/removal-request', { title: `Removal request #${r.request_id}`, r, history, ...(await publicItems()), REQ_STATUSES, RELATIONSHIP, KIND, REMOVAL_DAYS });
});

router.post('/requests/:id', editorOnly, async (req, res, next) => {
  const r = await loadRequest(Number(req.params.id));
  if (!r) return next();
  const status = REQ_STATUSES[req.body.status] ? req.body.status : r.status;
  const note = String(req.body.resolution_note || '').trim().slice(0, 2000) || null;
  // "match" = 'photo:12' | 'story:8' | '' — the public item this request is about.
  const [kind, idStr] = String(req.body.match || '').split(':');
  const matchId = Number(idStr);
  let photoId = r.photo_id;
  let entryId = r.entry_id;
  if (kind === 'photo' && Number.isInteger(matchId)) { photoId = matchId; entryId = null; }
  if (kind === 'story' && Number.isInteger(matchId)) { entryId = matchId; photoId = null; }
  const withdraw = req.body.withdraw === 'yes';
  let finalStatus = status;
  let withdrew = null;

  if (withdraw) {
    if (!photoId && !entryId) { flash(req, 'Pick the photo or story first, then tick “Withdraw it now”.', 'bad'); return res.redirect(`/admin/stories/requests/${r.request_id}`); }
    if (photoId) {
      const u = await db.query('UPDATE photos SET withdrawn_at = now(), withdrawn_by = $2 WHERE photo_id = $1 AND withdrawn_at IS NULL', [photoId, req.session.user.user_id]);
      if (u.rowCount) await audit(req, 'consent.withdraw_photo', 'photo', photoId, { via: 'removal_request', request_id: r.request_id });
      withdrew = `photo P-${photoId}`;
    } else {
      const u = await db.query("UPDATE field_entries SET story_withdrawn_at = now() WHERE entry_id = $1 AND entry_type = 'story' AND story_withdrawn_at IS NULL", [entryId]);
      if (u.rowCount) await audit(req, 'consent.withdraw_story', 'field_entry', entryId, { via: 'removal_request', request_id: r.request_id });
      withdrew = `story E-${entryId}`;
    }
    finalStatus = 'done';   // removed -> the request is done
  }
  await db.query(`UPDATE removal_requests SET status = $2::varchar, resolution_note = $3, photo_id = $4, entry_id = $5, handled_by = $6,
    resolved_at = CASE WHEN $2::varchar IN ('done','not_found') THEN COALESCE(resolved_at, now()) ELSE NULL END WHERE request_id = $1`,
    [r.request_id, finalStatus, note, photoId || null, entryId || null, req.session.user.user_id]);
  await audit(req, 'removal_request.update', 'removal_request', r.request_id,
    { before: { status: r.status }, after: { status: finalStatus }, matched: photoId ? `photo:${photoId}` : entryId ? `story:${entryId}` : null, withdrew, note });
  flash(req, withdrew ? `Withdrew ${withdrew} from the public site and marked the request done. Remember to tell the person.` : 'Request updated.');
  res.redirect(`/admin/stories/requests/${r.request_id}`);
});

// ---------------------------------------------------------------- export
router.get('/export.csv', async (req, res) => {
  if (!can.admin(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  // One row per consenting person. Photos marked "No people" get one row with no name, so every photo is accounted for.
  const rows = await db.many(`
    SELECT 'photo' AS item_type, 'P-' || ph.photo_id AS item_id, e.entry_id, p.name AS project, e.entry_date, e.review_status,
           ph.consent_status, c.person_name, c.is_child, c.guardian_name, c.consented_on, rb.full_name AS recorded_by,
           ph.withdrawn_at, wb.full_name AS withdrawn_by,
           (e.review_status = 'approved' AND ph.withdrawn_at IS NULL) AS on_public_site
    FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
    LEFT JOIN consent_people c ON c.photo_id = ph.photo_id LEFT JOIN staff_users rb ON rb.user_id = c.recorded_by
    LEFT JOIN staff_users wb ON wb.user_id = ph.withdrawn_by
    UNION ALL
    SELECT 'story', 'E-' || e.entry_id, e.entry_id, p.name, e.entry_date, e.review_status,
           'consent_recorded', c.person_name, c.is_child, c.guardian_name, c.consented_on, rb.full_name,
           e.story_withdrawn_at, NULL,
           (e.review_status = 'approved' AND e.story_withdrawn_at IS NULL)
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id
    LEFT JOIN consent_people c ON c.entry_id = e.entry_id AND c.photo_id IS NULL LEFT JOIN staff_users rb ON rb.user_id = c.recorded_by
    WHERE e.entry_type = 'story'
    ORDER BY 3 DESC, 2, 8`);
  const cols = [
    ['item_type', 'Type'], ['item_id', 'Item'], ['entry_id', 'Field entry'], ['project', 'Project'], ['entry_date', 'Entry date'],
    ['review_status', 'Review status'], ['consent_status', 'Consent status'], ['person_name', 'Person'], ['is_child', 'Child'],
    ['guardian_name', 'Guardian'], ['consented_on', 'Consented on'], ['recorded_by', 'Recorded by'],
    ['withdrawn_at', 'Withdrawn on'], ['withdrawn_by', 'Withdrawn by'], ['on_public_site', 'On public site'],
  ];
  // Quote every cell; prefix formula-looking cells so Excel won't run them (CSV injection).
  const cell = v => {
    let s = v == null ? '' : v === true ? 'Yes' : v === false ? 'No' : v instanceof Date ? v.toISOString() : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // also tab / CR (review L9)
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const csv = [cols.map(c => cell(c[1])).join(','), ...rows.map(r => cols.map(c => cell(r[c[0]])).join(','))].join('\r\n');
  await audit(req, 'consent.export', 'consent_register', null, { rows: rows.length });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="solomon-rise-care-consent-register-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + csv);
});

// ------------------------------------------------------- withdraw / restore
// Withdraw takes a photo or story off the public site straight away. It
// needs a tick to confirm (no one-tap withdrawals). Restore puts it back,
// and needs a reason: "withdrawn by mistake" or "they agreed again", plus a
// note. Both are kept in the audit log and shown in the item's history.
// Restoring something a removal request asked us to take down shows a
// warning first, and needs a second tick.
const RESTORE_REASONS = { mistake: 'Withdrawn by mistake', agreed_again: 'They agreed again' };
const itemUrl = (kind, id) => `/admin/stories/${kind}/${id}/consent`;
async function removalRequestsFor(kind, id) {
  return db.many(`SELECT request_id, status, created_at FROM removal_requests WHERE ${kind === 'photo' ? 'photo_id' : 'entry_id'} = $1 ORDER BY created_at DESC`, [id]);
}

['photo', 'story'].forEach(kind => {
  const entity = kind === 'photo' ? 'photo' : 'field_entry';
  router.post(`/${kind}/:id/withdraw`, editorOnly, async (req, res) => {
    const id = Number(req.params.id);
    const back = req.body.from === 'list' ? '/admin/stories' : itemUrl(kind, id);
    if (req.body.confirm_withdraw !== 'yes') {
      flash(req, `Tick the box to confirm. Nothing was withdrawn yet.`, 'warn');
      return res.redirect(itemUrl(kind, id) + '#withdraw');
    }
    const reason = String(req.body.reason || '').trim().slice(0, 300) || null;
    const u = kind === 'photo'
      ? await db.query('UPDATE photos SET withdrawn_at = now(), withdrawn_by = $2 WHERE photo_id = $1 AND withdrawn_at IS NULL', [id, req.session.user.user_id])
      : await db.query("UPDATE field_entries SET story_withdrawn_at = now() WHERE entry_id = $1 AND entry_type = 'story' AND story_withdrawn_at IS NULL", [id]);
    if (u.rowCount) {
      await audit(req, `consent.withdraw_${kind}`, entity, id, { reason });
      flash(req, `${kind === 'photo' ? 'Photo' : 'Story'} withdrawn. It no longer appears on the public site. You can restore it from this page if that was a mistake.`);
    } else flash(req, 'It was already withdrawn.', 'warn');
    res.redirect(back);
  });

  router.post(`/${kind}/:id/restore`, editorOnly, async (req, res) => {
    const id = Number(req.params.id);
    const why = RESTORE_REASONS[req.body.restore_reason] ? req.body.restore_reason : '';
    const note = String(req.body.restore_note || '').trim().slice(0, 300);
    const back = itemUrl(kind, id) + '#restore';
    if (!why) { flash(req, 'Choose why it is being restored. Nothing was changed.', 'warn'); return res.redirect(back); }
    if (!note) { flash(req, 'Write a short note (kept in the history). Nothing was changed.', 'warn'); return res.redirect(back); }
    const requests = await removalRequestsFor(kind, id);
    if (requests.length && req.body.confirm_request !== 'yes') {
      flash(req, 'Someone asked us to remove this. Tick the box to confirm they agreed again. Nothing was changed.', 'warn');
      return res.redirect(back);
    }
    const u = kind === 'photo'
      ? await db.query('UPDATE photos SET withdrawn_at = NULL, withdrawn_by = NULL WHERE photo_id = $1 AND withdrawn_at IS NOT NULL', [id])
      : await db.query("UPDATE field_entries SET story_withdrawn_at = NULL WHERE entry_id = $1 AND entry_type = 'story' AND story_withdrawn_at IS NOT NULL", [id]);
    if (u.rowCount) {
      await audit(req, `consent.restore_${kind}`, entity, id, { reason_code: why, reason: RESTORE_REASONS[why], note, removal_requests: requests.map(r => r.request_id) });
      flash(req, `${kind === 'photo' ? 'Photo' : 'Story'} restored. It shows on the public site again if its entry is approved.` +
        (why === 'agreed_again' ? ' Update the consent date below to the day they agreed again.' : ''));
    } else flash(req, 'It was not withdrawn.', 'warn');
    res.redirect(itemUrl(kind, id));
  });
});

// ------------------------------------------------------------ edit consent
// kind: 'photo' (id = photo_id) or 'story' (id = entry_id)
async function loadItem(kind, id) {
  const item = kind === 'photo'
    ? await db.one(`SELECT ph.photo_id, ph.consent_status, ph.withdrawn_at, ph.bytes, e.entry_id, e.entry_date, p.name AS project_name
                    FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
                    WHERE ph.photo_id = $1`, [id])
    : await db.one(`SELECT e.entry_id, e.story_text, e.story_withdrawn_at AS withdrawn_at, e.entry_date, p.name AS project_name, 'consent_recorded' AS consent_status
                    FROM field_entries e JOIN projects p ON p.project_id = e.project_id WHERE e.entry_id = $1 AND e.entry_type = 'story'`, [id]);
  if (!item) return null;
  const people = await db.many(`SELECT c.consent_id, c.person_name, c.is_child, c.guardian_name, c.consented_on, u.full_name AS recorded_by_name
                                FROM consent_people c JOIN staff_users u ON u.user_id = c.recorded_by
                                WHERE ${kind === 'photo' ? 'c.photo_id = $1' : 'c.entry_id = $1 AND c.photo_id IS NULL'} ORDER BY c.consent_id`, [id]);
  const history = await db.many(`SELECT a.action, a.created_at, a.detail, u.full_name FROM audit_log a LEFT JOIN staff_users u ON u.user_id = a.user_id
                                 WHERE a.action IN ('consent.edit', 'consent.withdraw_${kind}', 'consent.restore_${kind}') AND a.entity = $1 AND a.entity_id = $2
                                 ORDER BY a.created_at DESC, a.audit_id DESC`,
    [kind === 'photo' ? 'photo' : 'field_entry', String(id)]);
  const requests = await removalRequestsFor(kind, id);
  return { kind, id, item, people, history, requests, RESTORE_REASONS };
}

const snapshot = (status, people) => ({
  consent_status: status,
  people: people.map(p => ({ name: p.person_name, child: p.is_child, guardian: p.guardian_name || null, on: fmtDate(p.consented_on) })),
});

function renderEdit(res, data, errors = [], values = null) {
  res.status(errors.length ? 400 : 200).render('admin/consent-edit', {
    title: `Edit consent · ${data.kind === 'photo' ? 'Photo P-' + data.id : 'Story E-' + data.id}`, ...data, errors, values,
  });
}

['photo', 'story'].forEach(kind => {
  router.get(`/${kind}/:id/consent`, async (req, res, next) => {
    const data = await loadItem(kind, Number(req.params.id));
    if (!data) return next();
    renderEdit(res, data);
  });

  router.post(`/${kind}/:id/consent`, editorOnly, async (req, res, next) => {
    const id = Number(req.params.id);
    const data = await loadItem(kind, id);
    if (!data) return next();
    if (data.item.withdrawn_at) { flash(req, 'Withdrawn items can\'t be edited.', 'bad'); return res.redirect('/admin/stories'); }
    const b = req.body;
    const today = honiaraToday();
    const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && d <= latestToday();

    // Existing people: keep, fix, or remove. New people: up to 3 blank rows.
    const kept = [];
    const removed = [];
    for (const p of data.people) {
      const k = p.consent_id;
      if (b[`remove_${k}`] === 'on') { removed.push(p); continue; }
      kept.push({ consent_id: k, name: String(b[`name_${k}`] || '').trim(), child: b[`child_${k}`] === 'on',
        guardian: String(b[`guardian_${k}`] || '').trim(), on: b[`date_${k}`] });
    }
    const added = [1, 2, 3].map(n => ({ name: String(b[`name_new${n}`] || '').trim(), child: b[`child_new${n}`] === 'on',
      guardian: String(b[`guardian_new${n}`] || '').trim(), on: b[`date_new${n}`] || today })).filter(p => p.name);
    let status = data.item.consent_status;
    if (kind === 'photo' && status === 'no_people' && b.consent_status === 'consent_recorded') status = 'consent_recorded';

    // Same rules as the field app (decision 6): typed names, guardian for children.
    const after = [...kept, ...added];
    const errors = [];
    if (after.some(p => !p.name)) errors.push('Every person needs a name. To take someone off, tick “Remove”.');
    if (after.some(p => p.child && !p.guardian)) errors.push('Each child needs a parent or guardian\'s name.');
    if (after.some(p => !validDate(p.on))) errors.push('Each consent date must be a real date, not in the future.');
    if (status === 'consent_recorded' && !after.length) {
      errors.push(data.people.length
        ? `A ${kind} with recorded consent needs at least one person. If nobody agrees any more, use “Withdraw this ${kind}” on this page instead.`
        : 'Add at least one person who agreed.');
    }
    if (status === 'no_people' && after.length) errors.push('To add people to this photo, change it to “Consent recorded”.');
    if (errors.length) return renderEdit(res, data, errors, b);

    await db.tx(async c => {
      for (const p of removed) await c.query('DELETE FROM consent_people WHERE consent_id = $1', [p.consent_id]);
      for (const p of kept) {
        await c.query('UPDATE consent_people SET person_name=$2, is_child=$3, guardian_name=$4, consented_on=$5 WHERE consent_id=$1',
          [p.consent_id, p.name.slice(0, 120), p.child, p.child ? p.guardian.slice(0, 120) : null, p.on]);
      }
      for (const p of added) {
        await c.query(`INSERT INTO consent_people (${kind === 'photo' ? 'photo_id' : 'entry_id'}, person_name, is_child, guardian_name, consented_on, recorded_by)
                       VALUES ($1,$2,$3,$4,$5,$6)`, [id, p.name.slice(0, 120), p.child, p.child ? p.guardian.slice(0, 120) : null, p.on, req.session.user.user_id]);
      }
      if (kind === 'photo' && status !== data.item.consent_status) await c.query('UPDATE photos SET consent_status = $2 WHERE photo_id = $1', [id, status]);
    });

    const fresh = await loadItem(kind, id);
    const before = snapshot(data.item.consent_status, data.people);
    const now = snapshot(status, fresh.people);
    if (JSON.stringify(before) !== JSON.stringify(now)) {
      await audit(req, 'consent.edit', kind === 'photo' ? 'photo' : 'field_entry', id, { before, after: now, note: String(b.note || '').slice(0, 300) || null });
      flash(req, 'Consent updated. The old values are kept in the history below.');
    } else {
      flash(req, 'No changes to save.');
    }
    res.redirect(`/admin/stories/${kind}/${id}/consent`);
  });
});

module.exports = router;
