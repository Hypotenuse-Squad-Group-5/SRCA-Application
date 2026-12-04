// Source-backed donor updates. AI receives anonymous metrics only; names,
// staff edits and consented stories remain inside the application.
const express = require('express');
const db = require('../../lib/db');
const ai = require('../../lib/ai');
const report = require('../../lib/donorReport');
const donorUpdateLimit = require('../../lib/donorUpdateLimit');
const audit = require('../../lib/audit');
const { requireRole } = require('../../lib/auth');
const { fmtDate, honiaraToday } = require('../../lib/format');
const crypto = require('crypto');
const digest = text => crypto.createHash('sha256').update(text).digest('hex');
const router = express.Router();
router.use(requireRole('admin', 'editor'));
const defaults = () => {
  const to = honiaraToday(), from = new Date(`${to}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 30);
  return { from: from.toISOString().slice(0, 10), to };
};
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
async function sources(period) {
  const entries = await db.many(`
    SELECT e.entry_id, e.project_id, e.entry_type, e.entry_date, e.people_served,
           e.employees, e.hours_worked, e.monthly_revenue,
           CASE WHEN e.entry_type = 'story' AND e.story_consent_confirmed = TRUE AND e.story_withdrawn_at IS NULL
                AND EXISTS (SELECT 1 FROM consent_people cp WHERE cp.entry_id = e.entry_id AND cp.photo_id IS NULL
                            AND (cp.is_child = FALSE OR NULLIF(trim(cp.guardian_name), '') IS NOT NULL))
                AND NOT EXISTS (SELECT 1 FROM consent_people cp WHERE cp.entry_id = e.entry_id AND cp.photo_id IS NULL
                                AND cp.is_child = TRUE AND NULLIF(trim(cp.guardian_name), '') IS NULL)
                THEN e.story_text END AS story_text,
           p.name AS project_name, pl.pillar_id, pl.name AS pillar_name
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL AND e.entry_date BETWEEN $1 AND $2
    ORDER BY pl.sort_order, p.project_id, e.entry_date, e.entry_id LIMIT 501`, [period.from, period.to]);
  // Bound story previews so a long period cannot turn this page into a large
  // download. Narrowing the dates exposes other eligible stories.
  const storyCandidates = new Set(entries.filter(e => e.story_text)
    .sort((a,b) => String(b.entry_date).localeCompare(String(a.entry_date)) || b.entry_id-a.entry_id)
    .slice(0, 10).map(e => e.entry_id));
  entries.forEach(e => {
    e.entry_date_fmt = fmtDate(e.entry_date);
    if (!storyCandidates.has(e.entry_id)) e.story_text = null;
    else e.story_text = String(e.story_text).slice(0, 1500);
  });
  return entries;
}
function render(res, state, entries = [], error = null, status = 200, aiAvailable = true) {
  return res.status(status).render('admin/ai-update', { title: 'AI donor update',
    period: state.period, settings: state.settings || report.options(), draft: state.draft ?? null,
    sources: entries, aiAvailable, error, metrics: report.metrics });
}
router.get('/', async (req, res) => {
  const state = req.session.donorWorkingDraft || { period: defaults(), settings: report.options(), draft: null };
  const entries = req.session.donorWorkingDraft ? await sources(state.period) : [];
  return render(res, state, entries, state.notice || null, 200, state.aiAvailable !== false);
});
router.post('/', async (req, res) => {
  const previous = req.session.donorWorkingDraft;
  const period = { from: req.body.from || '', to: req.body.to || '' };
  const action = req.body.action || 'generate';
  const rawStories = [].concat(req.body.story_ids || []);
  const settings = report.options({ ...req.body, storyIds: rawStories });
  // Native browser form submissions serialize textarea newlines as CRLF.
  // Normalize before paragraph-based opening replacement.
  const draft = action === 'generate' ? null : typeof req.body.text === 'string'
    ? req.body.text.replace(/\r\n?/g, '\n') : previous?.draft ?? null;
  const state = { period, settings, draft };
  if (!validDate(period.from) || !validDate(period.to) || period.from > period.to)
    return render(res, state, [], 'Choose a valid start and end date. The start date must be on or before the end date.', 400);
  if (!['generate','revise','save'].includes(action) || (draft && draft.length > report.MAX_TEXT) || rawStories.length > 3)
    return render(res, state, [], 'Choose a valid action, select at most three stories, and keep the draft under 60,000 characters.', 400);
  if (action !== 'generate' && (!previous || period.from !== previous.period.from || period.to !== previous.period.to))
    return render(res, state, [], 'Generate a report for these dates before saving or revising it.', 400);
  const entries = await sources(period);
  if (entries.length > report.MAX_ENTRIES)
    return render(res, state, [], 'This period contains more than 500 approved entries. Choose a shorter period; no records were omitted from a generated report.', 400);
  if (report.build(entries, fmtDate(period.from), fmtDate(period.to), '', settings).length > report.MAX_TEXT)
    return render(res, state, [], 'This report is too long to edit safely. Choose compact detail or a shorter reporting period.', 400);
  state.sourceDigest = digest(JSON.stringify(entries));
  if (action !== 'generate' && state.sourceDigest !== previous.sourceDigest)
    return render(res, state, entries, 'Source reports changed since generation. Copy your edits and generate a fresh report before saving or revising.', 400);
  if (action !== 'generate') settings.storyIds = previous.settings.storyIds;
  const selectedStories = entries.filter(e => settings.storyIds.includes(e.entry_id) && e.story_text);
  if (selectedStories.length !== settings.storyIds.length)
    return render(res, state, entries, 'A selected story is no longer approved or consented. Generate a new update without it.', 400);
  state.storyDigests = action === 'generate'
    ? Object.fromEntries(selectedStories.map(e => [e.entry_id, digest(e.story_text)])) : previous.storyDigests || {};
  if (action === 'save') {
    req.session.donorWorkingDraft = { ...state, notice: 'Working draft saved for this signed-in session.', aiAvailable: true };
    await audit(req, 'ai_update.save', 'donor_update', null, { ...period, chars: (draft || '').length });
    return res.redirect(303, '/admin/ai-update');
  }
  // Preserve current edits before provider failures or allowance checks.
  if (previous && draft !== null) req.session.donorWorkingDraft = { ...previous, draft };
  let aiAvailable = true, notice = null;
  if (entries.length && (process.env.AI_MODE || 'mock') !== 'off') {
    if (!(await donorUpdateLimit.reserve(req.session.user.user_id))) {
      state.draft = draft || report.build(entries, fmtDate(period.from), fmtDate(period.to), '', settings);
      req.session.donorWorkingDraft = state;
      return render(res, state, entries, 'Daily AI limit reached. Your draft is preserved; the factual report can still be edited and exported.', 429, false);
    }
  }
  try {
    const generated = await ai.donorUpdate(entries, fmtDate(period.from), fmtDate(period.to), settings);
    if (action === 'revise' && draft) {
      // Only the opening is sent for regeneration (as anonymous facts). Staff
      // wording and beneficiary stories never leave the server.
      const oldParts = draft.split('\n\n'), newParts = generated.split('\n\n');
      state.draft = oldParts.length >= 3 && newParts.length >= 3
        ? [oldParts[0], newParts[1], ...oldParts.slice(2)].join('\n\n') : draft;
    } else state.draft = generated;
  } catch (err) {
    if (!(err instanceof ai.AiUnavailable)) throw err;
    console.warn('[ai] donor opening failed:', err.code);
    aiAvailable = false;
    state.draft = draft || report.build(entries, fmtDate(period.from), fmtDate(period.to), '', settings);
    notice = 'AI unavailable or its output failed checks. Your edits are preserved; source-backed facts are still available for manual review and export.';
  }
  req.session.donorWorkingDraft = { ...state, notice, aiAvailable };
  await audit(req, 'ai_update.generate', 'donor_update', null, { ...period, entries: entries.length, aiAvailable, action, audience: settings.audience, length: settings.length });
  // Post/redirect/get prevents refresh from consuming another AI attempt.
  return res.redirect(303, '/admin/ai-update');
});
router.post('/export', async (req, res) => {
  const state = req.session.donorWorkingDraft;
  if (!state) return res.status(400).send('Generate an update before exporting it.');
  const text = String(req.body.text || '').replace(/\r\n?/g, '\n')
    .replace(/\[AI draft[^\]\n]*\]/g, '').trim();
  if (text.length <= report.MAX_TEXT) req.session.donorWorkingDraft = { ...state, draft: text };
  const entries = await sources(state.period);
  const invalidStory = state.settings.storyIds.some(id => !entries.some(e => e.entry_id === id && e.story_text && digest(e.story_text) === state.storyDigests?.[id]));
  const changedSources = entries.length > report.MAX_ENTRIES || digest(JSON.stringify(entries)) !== state.sourceDigest;
  if (req.body.reviewed !== 'yes' || !text || text.length > report.MAX_TEXT || report.invalidReferences(text, entries) || invalidStory || changedSources) {
    return render(res, { ...state, draft: text }, entries, invalidStory
      ? 'Story approval or consent changed. Generate a fresh report before exporting.'
      : changedSources ? 'Source reports changed since generation. Copy your edits and generate a fresh report before exporting.'
      : 'Confirm your review, include nonempty text within 60,000 characters, and use only source references from this reporting period.', 400);
  }
  req.session.donorWorkingDraft = { ...state, draft: text };
  await audit(req, 'ai_update.export', 'donor_update', null, { chars: text.length, ...state.period, reviewed: true });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="solomon-rise-care-donor-update-${honiaraToday()}.txt"`);
  res.send(text);
});
module.exports = router;
