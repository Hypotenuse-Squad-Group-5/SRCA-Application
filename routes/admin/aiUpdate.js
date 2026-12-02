// C7 — AI donor update. Pick a period; AI drafts an update from APPROVED
// entries; every figure cites its source entry [E-123]; staff edit and
// export it. It is never sent from here (newsletters are out of scope).
const express = require('express');
const db = require('../../lib/db');
const ai = require('../../lib/ai');
const audit = require('../../lib/audit');
const { requireRole } = require('../../lib/auth');
const { fmtDate } = require('../../lib/format');

const router = express.Router();
router.use(requireRole('admin', 'editor'));

const iso = d => d.toISOString().slice(0, 10);
const defaults = () => { const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 30); return { from: iso(from), to: iso(to) }; };

router.get('/', (req, res) => res.render('admin/ai-update', { title: 'AI donor update', period: defaults(), draft: null, sources: [], aiAvailable: true }));

router.post('/', async (req, res) => {
  const period = { from: req.body.from || defaults().from, to: req.body.to || defaults().to };
  // Only what the update needs: no consent names, no photos (privacy rule).
  const entries = await db.many(`
    SELECT e.entry_id, e.entry_type, e.entry_date, e.people_served, e.employees, e.monthly_revenue,
           CASE WHEN e.entry_type = 'story' AND e.story_consent_confirmed = TRUE AND e.story_withdrawn_at IS NULL
                AND EXISTS (SELECT 1 FROM consent_people cp WHERE cp.entry_id = e.entry_id AND cp.photo_id IS NULL)
                THEN e.story_text END AS story_text,
           p.name AS project_name, pl.name AS pillar_name
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE e.review_status = 'approved' AND e.entry_date BETWEEN $1 AND $2
    ORDER BY pl.sort_order, e.entry_date`, [period.from, period.to]);
  entries.forEach(e => { e.entry_date_fmt = fmtDate(e.entry_date); });
  let draft = null;
  let aiAvailable = true;
  try { draft = ai.donorUpdate(entries, fmtDate(period.from), fmtDate(period.to)); }
  catch (err) { if (!(err instanceof ai.AiUnavailable)) throw err; aiAvailable = false; }
  await audit(req, 'ai_update.generate', 'donor_update', null, { ...period, entries: entries.length, aiAvailable });
  res.render('admin/ai-update', { title: 'AI donor update', period, draft, sources: entries, aiAvailable });
});

// Export the edited text as a file to paste into their email tool.
router.post('/export', async (req, res) => {
  const text = String(req.body.text || '').replace(/\n?\[AI draft[^\]]*\]\s*$/, '').trim();
  await audit(req, 'ai_update.export', 'donor_update', null, { chars: text.length });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="solomon-rise-care-donor-update-${new Date().toISOString().slice(0, 10)}.txt"`);
  res.send(text);
});

module.exports = router;
