// Admin → Content → Pillars (update 16): add a pillar, rename it, change its
// order, or turn it off. Pillars are data (decision 3): a new one shows on
// Our Work, the home page, the Impact Map, the field app's project choices
// and the Metrics page without code changes. Each pillar gets its own page
// in Content ("Our Work — <name>") for its wording and photos.
// Editors and admins only. The web address (slug) is fixed once created, so
// links to /our-work/<slug> never break.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { can } = require('../../lib/auth');

const router = express.Router();
router.use((req, res, next) => (can.publish(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' })));

// Maximum lengths match the column sizes in the pillars table (db/01_schema.sql),
// so a long entry gets a friendly message instead of a database error.
const LIMITS = { name: 80, short_name: 40, summary: 400, program_areas: 1000, result_label: 120 };
// Words we never use as a web address, so /our-work/new or /our-work/all can't clash with a route.
const RESERVED = new Set(['new', 'all', 'other']);
// Turns a name into a web address: "Health & Wellbeing" -> "health-and-wellbeing".
// normalize('NFKD') + the accent range strip accents (é -> e); anything that isn't a-z/0-9 becomes a dash.
const slugify = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '');

// Empty values for the "Add a pillar" form (result_metric defaults to people served).
function blank() {
  return { pillar_id: null, slug: '', name: '', short_name: '', summary: '', program_areas: '', result_metric: 'people_served', result_label: '', sort_order: '', is_active: true };
}
// Reads and cleans the posted form. Returns { v: cleaned values, e: errors by field }.
// Every value is converted with String() first, so a missing field can't crash .trim().
function readForm(body) {
  const v = {
    name: String(body.name || '').trim().replace(/\s+/g, ' '),
    short_name: String(body.short_name || '').trim().replace(/\s+/g, ' '),
    summary: String(body.summary || '').trim(),
    // Program areas are one per line: drop Windows line endings, trim each line, remove blank lines.
    program_areas: String(body.program_areas || '').replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).filter(Boolean).join('\n'),
    result_metric: body.result_metric === 'employees' ? 'employees' : 'people_served',
    result_label: String(body.result_label || '').trim().replace(/\s+/g, ' '),
    sort_order: String(body.sort_order ?? '').trim(),
    // An unticked checkbox sends nothing, so "on" is only true when the box sent 'yes'.
    is_active: body.is_active === 'yes',
  };
  const e = {};
  if (!v.name) e.name = 'Give the pillar a name, e.g. “Health”.';
  else if (v.name.length > LIMITS.name) e.name = `Keep the name under ${LIMITS.name} characters.`;
  // Short name is optional: fall back to the full name, cut to the column size.
  if (!v.short_name) v.short_name = v.name.slice(0, LIMITS.short_name);
  else if (v.short_name.length > LIMITS.short_name) e.short_name = `Keep the short name under ${LIMITS.short_name} characters.`;
  if (!v.summary) e.summary = 'Add a sentence or two about this pillar (shown on Our Work and the home page).';
  else if (v.summary.length > LIMITS.summary) e.summary = `Keep this under ${LIMITS.summary} characters (it has ${v.summary.length}).`;
  if (v.program_areas.length > LIMITS.program_areas) e.program_areas = `Keep this under ${LIMITS.program_areas} characters.`;
  if (!v.result_label) e.result_label = 'Say what the headline number counts, e.g. “people reached by health visits”.';
  else if (v.result_label.length > LIMITS.result_label) e.result_label = `Keep this under ${LIMITS.result_label} characters.`;
  // Order must be a small whole number; empty means "put it last" (worked out when saving).
  if (v.sort_order !== '' && !/^\d{1,3}$/.test(v.sort_order)) e.sort_order = 'Use a whole number (1 shows first).';
  return { v, e };
}
// The list page: every pillar (active first, then by order) with how many active projects use it.
const listQ = () => db.many(`SELECT pl.*, (SELECT count(*)::int FROM projects p WHERE p.pillar_id = pl.pillar_id AND p.is_active) AS projects
                              FROM pillars pl ORDER BY pl.is_active DESC, pl.sort_order, pl.name`);
const render = (res, values, errors = {}, status = 200) =>
  res.status(status).render('admin/pillar-edit', { title: values.pillar_id ? 'Edit pillar' : 'Add a pillar', values, errors, LIMITS });

// Each pillar has a page in Admin -> Content keyed 'pillar:<slug>'. ON CONFLICT makes this
// safe to call on create AND on rename: it inserts the first time and only updates the label after.
async function ensurePillarContent(c, slug, name) {
  await c.query(`INSERT INTO content_items (item_key, kind, label) VALUES ($1, 'pillar', $2)
                 ON CONFLICT (item_key) DO UPDATE SET label = EXCLUDED.label`, [`pillar:${slug}`, `Our Work — ${name}`.slice(0, 120)]);
}

router.get('/', async (req, res) => res.render('admin/pillars', { title: 'Pillars', pillars: await listQ() }));
router.get('/new', (req, res) => render(res, blank()));

// Create a pillar.
router.post('/', async (req, res) => {
  const { v, e } = readForm(req.body);
  v.is_active = true;
  let slug = slugify(v.name);
  // A name made only of symbols gives an empty slug; prefix it so it is never empty or reserved.
  if (!slug || RESERVED.has(slug)) slug = 'pillar' + (slug ? '-' + slug : '');
  // Refuse a second pillar with the same address or name (the slug column is also UNIQUE in the database).
  if (!e.name && await db.one('SELECT 1 FROM pillars WHERE slug = $1 OR lower(name) = lower($2)', [slug, v.name])) e.name = 'There is already a pillar with this name.';
  if (Object.keys(e).length) return render(res, { ...blank(), ...v }, e, 400);
  // No order given: one more than the current highest, so the new pillar shows last.
  const order = v.sort_order === '' ? (await db.one('SELECT COALESCE(max(sort_order), 0) + 1 AS n FROM pillars')).n : Number(v.sort_order);
  // One transaction: the pillar row and its Content page are created together, or neither is.
  const id = await db.tx(async c => {
    const row = (await c.query(`INSERT INTO pillars (slug, name, short_name, summary, program_areas, result_metric, result_label, sort_order, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING pillar_id`,
      [slug, v.name, v.short_name, v.summary, v.program_areas, v.result_metric, v.result_label, order])).rows[0];
    await ensurePillarContent(c, slug, v.name);
    return row.pillar_id;
  });
  await audit(req, 'pillar.create', 'pillar', id, { name: v.name, slug });
  flash(req, `Added the pillar “${v.name}”. It shows on Our Work at /our-work/${slug}. Add its wording and photos in Content, and add projects to it in Projects.`);
  res.redirect('/admin/content/pillars');
});

router.get('/:id', async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const p = await db.one('SELECT * FROM pillars WHERE pillar_id = $1', [Number(req.params.id)]);
  if (!p) return next();
  render(res, { ...p, sort_order: String(p.sort_order) });
});

// Save changes to an existing pillar. The slug is never updated, so /our-work/<slug> links keep working.
router.post('/:id', async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const id = Number(req.params.id);
  const before = await db.one('SELECT * FROM pillars WHERE pillar_id = $1', [id]);
  if (!before) return next();
  const { v, e } = readForm(req.body);
  if (!e.name && await db.one('SELECT 1 FROM pillars WHERE lower(name) = lower($1) AND pillar_id <> $2', [v.name, id])) e.name = 'There is already a pillar with this name.';
  // Turning off the last active pillar would leave Our Work and the field app empty, so it isn't allowed.
  if (!v.is_active && before.is_active && (await db.one('SELECT count(*)::int AS n FROM pillars WHERE is_active AND pillar_id <> $1', [id])).n === 0) e.is_active = 'Keep at least one pillar turned on.';
  if (Object.keys(e).length) return render(res, { ...before, ...v, pillar_id: id }, e, 400);
  const order = v.sort_order === '' ? before.sort_order : Number(v.sort_order);
  await db.tx(async c => {
    await c.query(`UPDATE pillars SET name=$2, short_name=$3, summary=$4, program_areas=$5, result_metric=$6, result_label=$7, sort_order=$8, is_active=$9
                   WHERE pillar_id=$1`, [id, v.name, v.short_name, v.summary, v.program_areas, v.result_metric, v.result_label, order, v.is_active]);
    await ensurePillarContent(c, before.slug, v.name);
  });
  // Audit only when something really changed: compare the same fields before and after.
  const pick = o => ({ name: o.name, short_name: o.short_name, summary: o.summary, program_areas: o.program_areas, result_metric: o.result_metric,
    result_label: o.result_label, sort_order: Number(o.sort_order), is_active: !!o.is_active });
  const was = pick(before), after = pick({ ...v, sort_order: order });
  if (JSON.stringify(was) !== JSON.stringify(after)) {
    await audit(req, 'pillar.edit', 'pillar', id, { before: was, after });
    flash(req, `Saved “${v.name}”.` + (was.is_active && !after.is_active ? ' It is turned off: hidden from the public site and the field app. Its projects and history stay.' : ''));
  } else flash(req, 'Nothing changed.', 'warn');
  res.redirect('/admin/content/pillars');
});

module.exports = router;
