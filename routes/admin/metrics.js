// C10 — Public metrics: the numbers donors see on the public site, where
// each one comes from, and what's still waiting for review.
// The numbers can't be typed in: they're recounted from APPROVED field
// entries (the public_results view) every time a page loads. Staff can
// change the wording of each label; admins can download the breakdown.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const { can } = require('../../lib/auth');
const { sendCsv } = require('../../lib/csv');

const router = express.Router();
const flash = (req, msg, kind = 'ok') => { req.session.flash = { msg, kind }; };

const METRIC_TEXT = {
  people_served: 'Adds up “people served” from every approved report for this pillar.',
  employees: 'Takes each project’s latest approved “employees” count and adds those up (so a monthly report doesn’t count the same workers twice).',
};

// One row per active project: what it adds to its pillar's public number.
async function breakdown() {
  return db.many(`
    WITH approved AS (
      SELECT e.* FROM field_entries e WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL
    ), latest_emp AS (
      SELECT DISTINCT ON (project_id) project_id, employees, entry_date
      FROM approved WHERE employees IS NOT NULL ORDER BY project_id, entry_date DESC, entry_id DESC
    )
    SELECT pl.pillar_id, pl.short_name AS pillar, pl.result_metric, p.project_id, p.name AS project, p.place_name, p.kind,
      CASE pl.result_metric
        WHEN 'people_served' THEN COALESCE((SELECT SUM(a.people_served) FROM approved a WHERE a.project_id = p.project_id), 0)
        ELSE COALESCE((SELECT l.employees FROM latest_emp l WHERE l.project_id = p.project_id), 0)
      END::int AS counted,
      (SELECT COUNT(*) FROM approved a WHERE a.project_id = p.project_id)::int AS approved_reports,
      (SELECT MAX(COALESCE(a.reviewed_at::date, a.entry_date)) FROM approved a WHERE a.project_id = p.project_id) AS last_approved,
      (SELECT COUNT(*) FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'pending')::int AS pending_reports,
      (SELECT COALESCE(SUM(CASE pl.result_metric WHEN 'people_served' THEN e.people_served ELSE e.employees END), 0)
         FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'pending')::int AS pending_amount
    FROM projects p JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE p.is_active AND pl.is_active
    ORDER BY pl.sort_order, counted DESC, p.name`);
}

// Approved amounts per month (last 6 months) for each pillar.
async function trend() {
  const rows = await db.many(`
    SELECT p.pillar_id, to_char(date_trunc('month', e.entry_date), 'YYYY-MM') AS month,
      SUM(COALESCE(e.people_served, 0))::int AS people, COUNT(*)::int AS reports
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id
    WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL AND e.entry_date >= date_trunc('month', CURRENT_DATE) - interval '5 months'
    GROUP BY 1, 2`);
  const months = [];
  const d = new Date();
  for (let i = 5; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`);
  }
  const by = {};
  rows.forEach(r => { (by[r.pillar_id] = by[r.pillar_id] || {})[r.month] = r; });
  return { months, by };
}

router.get('/', async (req, res) => {
  const [results, pillars, rows, t, okr] = await Promise.all([
    db.many('SELECT * FROM public_results ORDER BY sort_order'),
    db.many('SELECT * FROM pillars WHERE is_active ORDER BY sort_order'),
    breakdown(), trend(),
    require('../../lib/okr').summary(),   // team OKR panel at the top of the page (update 17)
  ]);
  res.render('admin/metrics', { title: 'Public metrics', results, pillars, rows, trend: t, METRIC_TEXT, okr });
});

// Change the public wording of one metric (e.g. "local jobs").
router.post('/:pillarId/label', async (req, res) => {
  if (!can.edit(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  const id = Number(req.params.pillarId);
  const label = String(req.body.result_label || '').trim().replace(/\s+/g, ' ');
  const p = await db.one('SELECT pillar_id, result_label FROM pillars WHERE pillar_id = $1', [id]);
  if (!p) return res.redirect('/admin/metrics');
  if (!label || label.length > 120) {
    flash(req, 'The label needs 1–120 characters, e.g. “children and youth kept in school”.', 'bad');
    return res.redirect('/admin/metrics#m-' + id);
  }
  if (label !== p.result_label) {
    await db.query('UPDATE pillars SET result_label = $2 WHERE pillar_id = $1', [id, label]);
    await audit(req, 'metric.label', 'pillar', id, { before: p.result_label, after: label });
    flash(req, 'Label updated. The public pages use it straight away.');
  }
  res.redirect('/admin/metrics#m-' + id);
});

// Admins: download the per-project breakdown (what each project adds).
router.get('/export.csv', async (req, res) => {
  if (!can.admin(req.session.user)) return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  const rows = await breakdown();
  await audit(req, 'metric.export', 'public_results', null, { rows: rows.length });
  sendCsv(res, 'public-metrics', rows,
    ['pillar', 'result_metric', 'project_id', 'project', 'place_name', 'kind', 'counted', 'approved_reports', 'last_approved', 'pending_reports', 'pending_amount']);
});

module.exports = router;
