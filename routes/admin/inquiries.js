// C2 Inquiries (lite CRM list) and C3 Inquiry detail.
// The list has quick views (All open / My open / Unassigned / Overdue / New),
// filters, a received-date range, sortable columns, and bulk actions.
const express = require('express');
const db = require('../../lib/db');
const ai = require('../../lib/ai');
const inquiryDrafts = require('../../lib/inquiryDrafts');
const privacy = require('../../lib/aiPrivacy');
const owners = require('../../lib/inquiryOwners');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { can } = require('../../lib/auth');
const { isOverdue, businessDaysSince } = require('../../lib/businessDays');
const { LABELS } = require('../../lib/format');

const router = express.Router();
const STATUSES = Object.keys(LABELS.inquiry_status);
const TYPES = Object.keys(LABELS.inquiry_type);

const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));

// Columns the list can be sorted by (whitelist — never put user input straight into SQL).
const SORTS = {
  received: 'i.created_at',
  name: 'lower(c.full_name)',
  type: 'i.inquiry_type',
  status: `array_position(ARRAY['new','contacted','in_conversation','partner_donor','closed']::varchar[], i.status)`,
  value: `array_position(ARRAY['high','medium','low']::varchar[], i.triage_value)`,
  owner: 'lower(o.full_name)',
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Shared list query used by the table AND the CSV export, so they always match.
// `me` = the signed-in user's id (for the "My open" view: owner=me).
async function listInquiries(q, me) {
  const where = [];
  const params = [];
  if (q.archived === '1') where.push('i.archived_at IS NOT NULL');
  else if (q.archived !== 'show') where.push('i.archived_at IS NULL');
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', '$' + params.length)); };
  if (TYPES.includes(q.type)) add('i.inquiry_type = ?', q.type);
  if (q.status === 'open') where.push(`i.status <> 'closed'`);
  else if (STATUSES.includes(q.status)) add('i.status = ?', q.status);
  if (q.pillar) {
    params.push(Number(q.pillar));
    const n = '$' + params.length;
    where.push(`(i.triage_pillar_id = ${n} OR EXISTS (SELECT 1 FROM inquiry_pillars ip WHERE ip.inquiry_id = i.inquiry_id AND ip.pillar_id = ${n}))`);
  }
  if (q.owner === 'none') where.push('i.owner_id IS NULL');
  else if (q.owner === 'me') add('i.owner_id = ?', Number(me));
  else if (/^\d+$/.test(q.owner || '')) add('i.owner_id = ?', Number(q.owner));
  if (q.spam === 'only') where.push('i.triage_is_spam');
  else if (q.spam === 'review') where.push('COALESCE(i.triage_is_spam, false) AND NOT COALESCE(i.triage_by_staff, false)');
  else if (q.spam !== 'show') where.push('NOT (COALESCE(i.triage_is_spam, false) AND COALESCE(i.triage_by_staff, false))');
  // Received-date range, in Honiara time (where SR&C works).
  if (DATE_RE.test(q.from || '')) add(`(i.created_at AT TIME ZONE 'Pacific/Guadalcanal')::date >= ?`, q.from);
  if (DATE_RE.test(q.to || '')) add(`(i.created_at AT TIME ZONE 'Pacific/Guadalcanal')::date <= ?`, q.to);
  if (q.q) {
    params.push(`%${q.q}%`);
    const n = '$' + params.length;
    where.push(`(c.full_name ILIKE ${n} OR c.email ILIKE ${n} OR c.organization ILIKE ${n})`);
  }
  const sort = SORTS[q.sort] ? q.sort : 'received';
  const dir = q.dir === 'asc' ? 'ASC' : q.dir === 'desc' ? 'DESC' : (sort === 'received' ? 'DESC' : 'ASC');
  const rows = await db.many(`
    SELECT i.*, c.full_name, c.email, c.phone, c.organization, c.country_region,
           o.full_name AS owner_name, so.full_name AS suggested_owner_name, tp.short_name AS triage_pillar_name,
           (SELECT string_agg(p.short_name, ', ' ORDER BY p.sort_order) FROM inquiry_pillars ip JOIN pillars p ON p.pillar_id = ip.pillar_id WHERE ip.inquiry_id = i.inquiry_id) AS pillars
    FROM inquiries i JOIN contacts c ON c.contact_id = i.contact_id
    LEFT JOIN staff_users o ON o.user_id = i.owner_id
    LEFT JOIN staff_users so ON so.user_id = i.suggested_owner_id
    LEFT JOIN pillars tp ON tp.pillar_id = i.triage_pillar_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${SORTS[sort]} ${dir} NULLS LAST, i.created_at DESC`, params);
  const list = rows.map(r => ({ ...r, overdue: isOverdue(r), age: businessDaysSince(r.created_at) }));
  return q.overdue === '1' ? list.filter(r => r.overdue) : list;
}

const lookups = async () => ({
  pillars: await db.many('SELECT pillar_id, short_name, slug FROM pillars WHERE is_active ORDER BY sort_order'),
  staff: await db.many("SELECT user_id, full_name, role FROM staff_users WHERE is_active AND role IN ('admin','editor') ORDER BY full_name"),
});

// C2 — list with filters
router.get('/', async (req, res) => {
  const inquiries = await listInquiries(req.query, req.session.user.user_id);
  res.render('admin/inquiries', { title: 'Inquiries', inquiries, q: req.query, STATUSES, TYPES, SORTS: Object.keys(SORTS), ...(await lookups()) });
});

// Bulk actions on ticked inquiries: assign owner, set status, mark / unmark spam.
// Each inquiry gets its own audit entry. Spam changes are also logged as AI
// overrides when they disagree with the AI's call, same as a single override.
router.post('/bulk', editorOnly, async (req, res) => {
  const ids = [].concat(req.body.ids || []).map(Number).filter(Number.isInteger).slice(0, 500);
  const back = '/admin/inquiries' + (String(req.body.back || '').startsWith('?') ? req.body.back : '');
  const action = req.body.action;
  if (!ids.length) { flash(req, 'Tick at least one inquiry first.', 'warn'); return res.redirect(back); }
  let changed = 0, unavailable = 0;
  for (const id of ids) {
    const cur = await db.one('SELECT inquiry_id, status, owner_id, triage_is_spam, triage_by_staff FROM inquiries WHERE inquiry_id = $1', [id]);
    if (!cur) continue;
    if (action === 'assign') {
      try {
        const result = await owners.assign({ inquiryId: id, ownerId: req.body.owner_id ? Number(req.body.owner_id) : null, actorId: req.session.user.user_id });
        if (!result.changed) continue;
        await audit(req, 'inquiry.update', 'inquiry', id, { via: 'bulk', ...result });
      } catch (err) {
        if (!(err instanceof owners.OwnerUnavailable)) throw err;
        unavailable++; continue;
      }
    } else if (action === 'status') {
      const status = req.body.status;
      if (!STATUSES.includes(status) || cur.status === status) continue;
      await db.query('UPDATE inquiries SET status = $2::varchar WHERE inquiry_id = $1', [id, status]);
      await audit(req, 'inquiry.update', 'inquiry', id, { via: 'bulk', before: { status: cur.status }, after: { status } });
    } else if (action === 'spam' || action === 'not_spam') {
      const spam = action === 'spam';
      if (Boolean(cur.triage_is_spam) === spam && cur.triage_by_staff) continue;
      await db.query('UPDATE inquiries SET triage_is_spam = $2, triage_by_staff = TRUE WHERE inquiry_id = $1', [id, spam]);
      await db.query('INSERT INTO ai_overrides (inquiry_id, field_name, ai_value, staff_value, user_id) VALUES ($1,$2,$3,$4,$5)',
        [id, 'spam', cur.triage_is_spam == null ? null : String(cur.triage_is_spam), String(spam), req.session.user.user_id]);
      await audit(req, 'inquiry.triage_override', 'inquiry', id, { via: 'bulk', fields: ['spam'] });
    } else {
      flash(req, 'Choose an action.', 'warn');
      return res.redirect(back);
    }
    changed++;
  }
  const what = { assign: 'Owner updated', status: 'Status updated', spam: 'Marked as spam', not_spam: 'Marked as not spam' }[action];
  const same = ids.length - changed - unavailable;
  flash(req, `${what} on ${changed} inquir${changed === 1 ? 'y' : 'ies'}.` + (same ? ` ${same} already had that value.` : '') + (unavailable ? ` ${unavailable} skipped because the owner was invalid or unavailable.` : ''));
  res.redirect(back);
});

// CSV export — admins only, and logged (brief: audit "who exported what").
router.get('/export.csv', async (req, res) => {
  if (!can.admin(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  const rows = await listInquiries(req.query, req.session.user.user_id);
  const cols = ['inquiry_id', 'created_at', 'full_name', 'email', 'phone', 'organization', 'country_region', 'inquiry_type', 'status', 'owner_name', 'pillars', 'giving_range', 'university_program', 'triage_value', 'overdue', 'message'];
  // Quote every cell; prefix formula-looking cells so Excel won't execute them (CSV injection).
  const cell = v => {
    let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // also tab / CR (review L9)
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const csv = [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  await audit(req, 'crm.export', 'inquiries', null, { rows: rows.length, filters: req.query });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="solomon-rise-care-inquiries-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send('﻿' + csv);
});

// C3 — detail
router.get('/:id', async (req, res) => {
  const [inq] = await listInquiries({ spam: 'show', archived: 'show' }, req.session.user.user_id).then(l => l.filter(i => i.inquiry_id === Number(req.params.id)));
  if (!inq) return res.status(404).render('public/error', { title: 'Not found', message: 'No such inquiry.' });
  const [pillarsChosen, supports, notes, extras, history, overrides] = await Promise.all([
    db.many('SELECT p.short_name FROM inquiry_pillars ip JOIN pillars p USING (pillar_id) WHERE ip.inquiry_id = $1 ORDER BY p.sort_order', [inq.inquiry_id]),
    db.many('SELECT support_type FROM inquiry_support_types WHERE inquiry_id = $1', [inq.inquiry_id]),
    db.many('SELECT n.*, u.full_name FROM inquiry_notes n JOIN staff_users u ON u.user_id = n.author_id WHERE inquiry_id = $1 ORDER BY created_at DESC', [inq.inquiry_id]),
    db.many('SELECT * FROM inquiry_extra_contacts WHERE inquiry_id = $1 ORDER BY extra_id', [inq.inquiry_id]),
    // Repeat submitters are matched by email -> one contact, many inquiries.
    db.many('SELECT inquiry_id, inquiry_type, status, created_at, message FROM inquiries WHERE contact_id = $1 AND inquiry_id <> $2 ORDER BY created_at DESC', [inq.contact_id, inq.inquiry_id]),
    db.many('SELECT o.*, u.full_name FROM ai_overrides o JOIN staff_users u USING (user_id) WHERE inquiry_id = $1 ORDER BY created_at DESC', [inq.inquiry_id]),
  ]);

  // AI draft reply: generated on first view and stored, so it isn't re-billed every visit.
  let aiAvailable = true;
  const savedEdit = req.session.emailDraftEdit;
  const revisionState = savedEdit && savedEdit.inquiryId === inq.inquiry_id ? savedEdit : null;
  if (revisionState) delete req.session.emailDraftEdit;
  let draft = revisionState ? revisionState.currentDraft : inq.ai_draft_reply;
  try {
    if (!draft && !revisionState && !(inq.triage_is_spam && inq.triage_by_staff) && can.edit(req.session.user) && inq.ai_reply_generation_count < inquiryDrafts.LIMIT) {
      const reviewedSummary = privacy.fromSession(req.session, inq);
      const generated = await inquiryDrafts.generate({ ...inq, pillars: pillarsChosen.map(p => p.short_name), support_types: supports.map(s => s.support_type) }, inq.owner_name || req.session.user.full_name,
        reviewedSummary ? { privacyReviewed: true, reviewedSummary } : {});
      draft = generated.draft;
      inq.ai_reply_generation_count = generated.count;
    }
    if ((process.env.AI_MODE || 'mock') === 'off') throw new ai.AiUnavailable();
  } catch (err) {
    if (err instanceof inquiryDrafts.DraftLimitReached) inq.ai_reply_generation_count = inquiryDrafts.LIMIT;
    else if (err instanceof ai.AiUnavailable) {
      aiAvailable = false;
      console.warn('[ai] initial reply failed:', err.code);
      // A failed provider request can still consume its reserved attempt.
      const usage = await db.one('SELECT ai_reply_generation_count FROM inquiries WHERE inquiry_id = $1', [inq.inquiry_id]);
      if (usage) inq.ai_reply_generation_count = usage.ai_reply_generation_count;
    }
    else throw err;
  }
  res.render('admin/inquiry', {
    title: `Inquiry from ${inq.full_name}`, inq, pillarsChosen, supports, notes, extras, history, overrides, draft, aiAvailable, revisionState,
    STATUSES, TYPES, aiSafeSummary: privacy.fromSession(req.session, inq), ...(await lookups()),
  });
});

const back = (req, res) => res.redirect(`/admin/inquiries/${req.params.id}`);

// Status + owner. Status changes do not count as a staff response;
// only the explicit /responded action records first_response_at.
router.post('/:id/status', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await owners.assign({ inquiryId: id, ownerId: req.body.owner_id ? Number(req.body.owner_id) : null,
      status: STATUSES.includes(req.body.status) ? req.body.status : undefined, actorId: req.session.user.user_id });
    if (result.changed) await audit(req, 'inquiry.update', 'inquiry', id, result);
    flash(req, result.changed ? 'Inquiry updated. Owner decisions are recorded against the AI suggestion.' : 'No changes.');
  } catch (err) {
    if (!(err instanceof owners.OwnerUnavailable)) throw err;
    flash(req, err.message, 'warn');
  }
  back(req, res);
});

// Triage override — every change from the AI's value is logged to measure accuracy.
router.post('/:id/triage', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const cur = await db.one('SELECT * FROM inquiries WHERE inquiry_id = $1', [id]);
  const next = {
    triage_type: TYPES.includes(req.body.triage_type) ? req.body.triage_type : cur.triage_type,
    triage_pillar_id: req.body.triage_pillar_id ? Number(req.body.triage_pillar_id) : null,
    triage_value: ['high', 'medium', 'low'].includes(req.body.triage_value) ? req.body.triage_value : cur.triage_value,
    triage_is_spam: req.body.triage_is_spam === 'yes',
  };
  const map = { triage_type: 'type', triage_pillar_id: 'pillar', triage_value: 'value', triage_is_spam: 'spam' };
  const changed = Object.keys(next).filter(k => String(next[k] ?? '') !== String(cur[k] ?? ''));
  for (const k of changed) {
    await db.query('INSERT INTO ai_overrides (inquiry_id, field_name, ai_value, staff_value, user_id) VALUES ($1,$2,$3,$4,$5)',
      [id, map[k], cur[k] == null ? null : String(cur[k]), next[k] == null ? null : String(next[k]), req.session.user.user_id]);
  }
  const confirmSpam = next.triage_is_spam && !cur.triage_by_staff;
  if (confirmSpam && !changed.includes('triage_is_spam')) {
    changed.push('triage_is_spam');
    await db.query('INSERT INTO ai_overrides (inquiry_id, field_name, ai_value, staff_value, user_id) VALUES ($1,$2,$3,$4,$5)',
      [id, 'spam', String(cur.triage_is_spam), 'true', req.session.user.user_id]);
  }
  if (changed.length) {
    await db.query(`UPDATE inquiries SET triage_type=$2, triage_pillar_id=$3, triage_value=$4, triage_is_spam=$5, triage_by_staff=TRUE WHERE inquiry_id=$1`,
      [id, next.triage_type, next.triage_pillar_id, next.triage_value, next.triage_is_spam]);
    await audit(req, 'inquiry.triage_override', 'inquiry', id, { fields: changed.map(k => map[k]) });
  }
  flash(req, changed.length ? `Triage saved. ${changed.length} change(s) logged.` : 'No changes to triage.');
  back(req, res);
});

// Accept the AI's suggested owner in one click.
router.post('/:id/accept-owner', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  try {
    const result = await owners.assign({ inquiryId: id, actorId: req.session.user.user_id, acceptSuggested: true });
    if (result.changed) await audit(req, 'inquiry.accept_ai_owner', 'inquiry', id, result);
    flash(req, result.changed ? 'Suggested owner assigned.' : 'That owner is already assigned.');
  } catch (err) {
    if (!(err instanceof owners.OwnerUnavailable)) throw err;
    flash(req, err.message, 'warn');
  }
  back(req, res);
});

// Staff edited the draft and sent it from their own email -> record the response.
router.post('/:id/responded', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  await db.query(`UPDATE inquiries SET ai_draft_reply = $2, first_response_at = COALESCE(first_response_at, now()),
    status = CASE WHEN status = 'new' THEN 'contacted' ELSE status END WHERE inquiry_id = $1`, [id, String(req.body.reply || '').slice(0, 10000)]);
  await db.query('INSERT INTO inquiry_notes (inquiry_id, author_id, body) VALUES ($1,$2,$3)',
    [id, req.session.user.user_id, 'Replied to the contact (reply text saved with the inquiry).']);
  await audit(req, 'inquiry.responded', 'inquiry', id);
  flash(req, 'Marked as responded. Status moved to Contacted.');
  back(req, res);
});

// Staff may supply a separate safe summary; raw inquiry text is never
// auto-forwarded, and existing human triage decisions are not overwritten.
router.post('/:id/retriage', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const [inq] = await listInquiries({ spam: 'show', archived: 'show' }, req.session.user.user_id).then(list => list.filter(i => i.inquiry_id === id));
  if (!inq) return res.status(404).render('public/error', { title: 'Not found', message: 'No such inquiry.' });
  if (inq.triage_by_staff) { flash(req, 'Staff triage decisions are preserved. You can edit them manually.', 'warn'); return back(req, res); }
  let reviewed;
  try { reviewed = privacy.reviewed(req.body, inq); }
  catch (err) { flash(req, err.message, 'warn'); return back(req, res); }
  req.session.aiReviewedInquiry = privacy.forSession(reviewed, inq);
  try {
    const [pillars, staff, chosen, supports, prior] = await Promise.all([
      db.many('SELECT pillar_id, name, slug FROM pillars WHERE is_active ORDER BY sort_order'),
      db.many("SELECT user_id, role, job_title FROM staff_users WHERE is_active AND role IN ('admin','editor')"),
      db.many('SELECT pillar_id FROM inquiry_pillars WHERE inquiry_id = $1', [id]),
      db.many('SELECT support_type FROM inquiry_support_types WHERE inquiry_id = $1', [id]),
      db.many(`SELECT owner_id, inquiry_type FROM (
        SELECT DISTINCT ON (i.owner_id) i.owner_id, i.inquiry_type, i.created_at, i.inquiry_id
        FROM inquiries i JOIN staff_users u ON u.user_id = i.owner_id
        WHERE i.contact_id = $1 AND i.inquiry_id < $2 AND NOT COALESCE(i.triage_is_spam, false)
          AND u.is_active AND u.role IN ('admin','editor')
        ORDER BY i.owner_id, i.created_at DESC, i.inquiry_id DESC
      ) recent ORDER BY created_at DESC, inquiry_id DESC LIMIT 5`, [inq.contact_id, id]),
    ]);
    const sd = inq.submitted_details || {};
    const result = await ai.triage({ ...inq, pillars: chosen.map(p => p.pillar_id), support_types: supports.map(s => s.support_type),
      allocation_percentages: sd.allocation_percentages, is_individual: Object.hasOwn(sd, 'organization') ? sd.organization === null : undefined }, pillars, staff, prior, reviewed);
    const saved = await db.query(`UPDATE inquiries SET triage_type=$2, triage_pillar_id=$3, triage_value=$4,
      triage_is_spam=$5, suggested_owner_id=$6 WHERE inquiry_id=$1 AND NOT COALESCE(triage_by_staff, false)`,
      [id, result.type, result.pillar_id, result.value, result.is_spam, result.owner_id]);
    await audit(req, 'inquiry.ai_retriage', 'inquiry', id, { privacyReviewed: true, summaryChars: reviewed.reviewedSummary.length, applied: saved.rowCount !== 0 });
    flash(req, saved.rowCount === 0 ? 'Staff changes arrived during generation and were preserved.' : 'AI suggestions refreshed using the reviewed summary. Existing owner assignment was not changed.');
  } catch (err) {
    if (!(err instanceof ai.AiUnavailable)) throw err;
    flash(req, 'AI unavailable or the input/output needs review. Existing suggestions are preserved.', 'warn');
  }
  back(req, res);
});

router.post('/:id/regenerate', editorOnly, async (req, res) => {
  const id = Number(req.params.id);
  const [inq] = await listInquiries({ spam: 'show', archived: 'show' }, req.session.user.user_id).then(list => list.filter(i => i.inquiry_id === id));
  if (!inq) return res.status(404).render('public/error', { title: 'Not found', message: 'No such inquiry.' });
  if (inq.triage_is_spam && inq.triage_by_staff) { flash(req, 'Drafts are unavailable for inquiries marked as spam.', 'warn'); return back(req, res); }
  let revision;
  try {
    const [supports, pillarsChosen] = await Promise.all([
      db.many('SELECT support_type FROM inquiry_support_types WHERE inquiry_id = $1', [id]),
      db.many('SELECT p.short_name FROM inquiry_pillars ip JOIN pillars p USING (pillar_id) WHERE ip.inquiry_id = $1 ORDER BY p.sort_order', [id]),
    ]);
    try {
      revision = { ...privacy.reviewed(req.body, inq, true), style: String(req.body.revision_style || '') };
    } catch (err) {
      req.session.emailDraftEdit = { inquiryId: id, currentDraft: String(req.body.reply ?? inq.ai_draft_reply ?? '').slice(0, 10000),
        request: String(req.body.revision_request || '').slice(0, 1000), style: String(req.body.revision_style || '') };
      flash(req, err.message, 'warn'); return back(req, res);
    }
    req.session.aiReviewedInquiry = privacy.forSession(revision, inq);
    if (revision.request.length > 1000 || revision.currentDraft.length > 10000
      || !['', 'shorter', 'more_formal', 'ask_timeline'].includes(revision.style)) {
      flash(req, 'Choose a revision option and keep instructions under 1,000 characters and the draft under 10,000.', 'warn');
      return back(req, res);
    }
    await inquiryDrafts.generate({ ...inq, pillars: pillarsChosen.map(p => p.short_name), support_types: supports.map(s => s.support_type) }, inq.owner_name || req.session.user.full_name, revision);
    delete req.session.emailDraftEdit;
    flash(req, 'New draft generated. Review it before sending.');
  } catch (err) {
    if (revision && (err instanceof inquiryDrafts.DraftLimitReached || err instanceof ai.AiUnavailable)) {
      req.session.emailDraftEdit = { inquiryId: id, ...revision };
    }
    if (err instanceof inquiryDrafts.DraftLimitReached) flash(req, 'This inquiry has reached its limit of 3 AI reply generations. You can still edit the saved reply.', 'warn');
    else if (err instanceof ai.AiUnavailable) {
      // Static codes only: never log provider messages, prompts, drafts or keys.
      console.warn('[ai] reply revision failed:', err.code);
      flash(req, 'Could not generate a new draft. Your edited draft has been kept below.', 'warn');
    }
    else throw err;
  }
  back(req, res);
});

router.post('/:id/notes', editorOnly, async (req, res) => {
  const body = String(req.body.body || '').trim();
  if (body) {
    await db.query('INSERT INTO inquiry_notes (inquiry_id, author_id, body) VALUES ($1,$2,$3)', [Number(req.params.id), req.session.user.user_id, body.slice(0, 4000)]);
    await audit(req, 'inquiry.note', 'inquiry', req.params.id);
  }
  back(req, res);
});

router.post('/:id/contacts', editorOnly, async (req, res) => {
  const b = req.body;
  if (b.full_name) {
    await db.query('INSERT INTO inquiry_extra_contacts (inquiry_id, full_name, email, phone, org_role) VALUES ($1,$2,$3,$4,$5)',
      [Number(req.params.id), b.full_name.slice(0, 120), b.email || null, b.phone || null, b.org_role || null]);
    await audit(req, 'inquiry.add_contact', 'inquiry', req.params.id);
  }
  back(req, res);
});

const adminOnly = (req, res, next) => can.admin(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' });
router.post('/:id/archive', adminOnly, async (req, res) => {
 const id=Number(req.params.id); const u=await db.query('UPDATE inquiries SET archived_at=now(), archived_by=$2 WHERE inquiry_id=$1 AND archived_at IS NULL',[id,req.session.user.user_id]);
 if(u.rowCount) await audit(req,'inquiry.archive','inquiry',id); flash(req,u.rowCount?'Inquiry archived.':'Inquiry was already archived or not found.'); res.redirect('/admin/inquiries');
});
router.post('/:id/restore', adminOnly, async (req,res)=>{ const id=Number(req.params.id); const u=await db.query('UPDATE inquiries SET archived_at=NULL, archived_by=NULL WHERE inquiry_id=$1 AND archived_at IS NOT NULL',[id]); if(u.rowCount) await audit(req,'inquiry.restore','inquiry',id); flash(req,u.rowCount?'Inquiry restored.':'Inquiry was already active or not found.'); res.redirect('/admin/inquiries?archived=1'); });
router.post('/:id/delete', adminOnly, async (req,res)=>{ const id=Number(req.params.id); if(req.body.confirm_delete!=='yes'){ flash(req,'Confirm permanent deletion first.','warn'); return res.redirect('/admin/inquiries/'+id); } const found=await db.one('SELECT inquiry_id FROM inquiries WHERE inquiry_id=$1',[id]); if(!found){flash(req,'Inquiry not found.');return res.redirect('/admin/inquiries');} await db.query('DELETE FROM inquiries WHERE inquiry_id=$1',[id]); await audit(req,'inquiry.delete','inquiry',id,{permanent:true,contact_retained:true}); flash(req,'Inquiry permanently deleted. Contact record retained.'); res.redirect('/admin/inquiries'); });

module.exports = router;
