// Admin → Projects & businesses: the list the field app, the Impact Map and
// the public pages are built from. Admins and editors can add, edit and turn
// off projects and businesses; viewers can look. Nothing is ever deleted
// (field entries point at projects): "Active" off hides a project from the
// field app's list, the map and the public pages, and its history stays.
// A new business gets its own page in Admin → Content automatically.
const express = require('express');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { can } = require('../../lib/auth');

const router = express.Router();
const editorOnly = (req, res, next) => (can.edit(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));

// The Solomon Islands, with a little room around the edges (the map's own bounds).
const BOUNDS = { latMin: -13.2, latMax: -4.3, lngMin: 154.2, lngMax: 170.5 };
const LIMITS = { name: 120, summary: 300, place_name: 100 };
const isoDate = d => (d ? new Date(d).toISOString().slice(0, 10) : '');

const pillarsQ = () => db.many('SELECT pillar_id, name, short_name, slug FROM pillars WHERE is_active ORDER BY sort_order');

router.get('/', async (req, res) => {
  const showOff = req.query.show === 'all';
  const projects = await db.many(`
    SELECT p.*, p.latitude::float AS lat, p.longitude::float AS lng, pl.short_name AS pillar_name, pl.slug AS pillar_slug, pl.sort_order,
           (SELECT COUNT(*)::int FROM field_entries e WHERE e.project_id = p.project_id) AS entries,
           (SELECT COUNT(*)::int FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL) AS approved
    FROM projects p JOIN pillars pl ON pl.pillar_id = p.pillar_id
    ${showOff ? '' : 'WHERE p.is_active'}
    ORDER BY pl.sort_order, p.kind DESC, p.name`);
  const off = (await db.one('SELECT COUNT(*)::int AS n FROM projects WHERE NOT is_active')).n;
  res.render('admin/projects', { title: 'Projects & businesses', projects, showOff, off });
});

function blank() {
  return { project_id: null, name: '', pillar_id: '', kind: 'project', summary: '', place_name: '', lat: '', lng: '', start_date: '', is_active: true };
}
async function renderForm(res, values, errors = {}, status = 200) {
  const pillars = await pillarsQ();
  const content = values.project_id && values.kind === 'business'
    ? await db.one('SELECT item_id FROM content_items WHERE item_key = $1', [`business:${values.project_id}`]) : null;
  res.status(status).render('admin/project-edit', { title: values.project_id ? `Edit: ${values.name}` : 'Add a project or business',
    values, errors, pillars, BOUNDS, LIMITS, contentId: content ? content.item_id : null, leaflet: true });
}

// ?kind=business comes from Content → Businesses → "Add a business" (update 16).
router.get('/new', editorOnly, async (req, res) => renderForm(res, { ...blank(), kind: req.query.kind === 'business' ? 'business' : 'project' }));

router.get('/:id', async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const p = await db.one('SELECT *, latitude::float AS lat, longitude::float AS lng FROM projects WHERE project_id = $1', [Number(req.params.id)]);
  if (!p) return next();
  renderForm(res, { ...p, start_date: isoDate(p.start_date) });
});

// Read and check the form. Same rules for add and edit.
async function readForm(body) {
  const pillars = await pillarsQ();
  const v = {
    name: String(body.name || '').trim().replace(/\s+/g, ' '),
    pillar_id: Number(body.pillar_id) || '',
    kind: body.kind === 'business' ? 'business' : 'project',
    summary: String(body.summary || '').trim(),
    place_name: String(body.place_name || '').trim().replace(/\s+/g, ' '),
    lat: String(body.lat ?? '').trim(),
    lng: String(body.lng ?? '').trim(),
    start_date: String(body.start_date || '').trim(),
    is_active: body.is_active === 'yes',
  };
  const e = {};
  if (!v.name) e.name = 'Give it a name, e.g. “HER Project – Makira”.';
  else if (v.name.length > LIMITS.name) e.name = `Keep the name under ${LIMITS.name} characters.`;
  if (!pillars.some(p => p.pillar_id === v.pillar_id)) e.pillar_id = 'Choose which pillar it belongs to.';
  if (!v.summary) e.summary = 'Add one sentence about what it does (shown on the map and public pages).';
  else if (v.summary.length > LIMITS.summary) e.summary = `Keep this under ${LIMITS.summary} characters (it has ${v.summary.length}).`;
  if (!v.place_name) e.place_name = 'Add the place, e.g. “Kirakira, Makira”.';
  else if (v.place_name.length > LIMITS.place_name) e.place_name = `Keep the place under ${LIMITS.place_name} characters.`;
  const lat = Number(v.lat), lng = Number(v.lng);
  if (v.lat === '' || v.lng === '' || !Number.isFinite(lat) || !Number.isFinite(lng)) e.pin = 'Put the pin on the map (or type its latitude and longitude).';
  else if (lat < BOUNDS.latMin || lat > BOUNDS.latMax || lng < BOUNDS.lngMin || lng > BOUNDS.lngMax) e.pin = 'That spot is outside the Solomon Islands. Check the pin.';
  if (v.start_date && (!/^\d{4}-\d{2}-\d{2}$/.test(v.start_date) || Number.isNaN(new Date(v.start_date).getTime()))) e.start_date = 'Use a real date, or leave it empty.';
  return { v, e, lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
}

// A business needs its own page in Admin → Content ("Business — <name>").
async function ensureBusinessContent(c, id, name) {
  await c.query(`INSERT INTO content_items (item_key, kind, label) VALUES ($1, 'business', $2)
                 ON CONFLICT (item_key) DO UPDATE SET label = EXCLUDED.label`, [`business:${id}`, `Business — ${name}`.slice(0, 120)]);
}

router.post('/', editorOnly, async (req, res) => {
  const { v, e, lat, lng } = await readForm(req.body);
  v.is_active = true;
  if (Object.keys(e).length) return renderForm(res, { ...blank(), ...v }, e, 400);
  const id = await db.tx(async c => {
    const row = (await c.query(`INSERT INTO projects (pillar_id, name, kind, summary, place_name, latitude, longitude, start_date, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING project_id`,
      [v.pillar_id, v.name, v.kind, v.summary, v.place_name, lat, lng, v.start_date || null])).rows[0];
    if (v.kind === 'business') await ensureBusinessContent(c, row.project_id, v.name);
    return row.project_id;
  });
  await audit(req, 'project.create', 'project', id, { name: v.name, kind: v.kind, pillar_id: v.pillar_id });
  flash(req, `Added “${v.name}”. It shows in the field app after the next sync, and on the Impact Map now.` +
    (v.kind === 'business' ? ' Its business page is ready in Content.' : ''));
  res.redirect('/admin/projects');
});

router.post('/:id', editorOnly, async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const id = Number(req.params.id);
  const before = await db.one('SELECT *, latitude::float AS lat, longitude::float AS lng FROM projects WHERE project_id = $1', [id]);
  if (!before) return next();
  const { v, e, lat, lng } = await readForm(req.body);
  if (Object.keys(e).length) return renderForm(res, { ...v, project_id: id }, e, 400);
  await db.tx(async c => {
    await c.query(`UPDATE projects SET pillar_id=$2, name=$3, kind=$4, summary=$5, place_name=$6, latitude=$7, longitude=$8, start_date=$9, is_active=$10
                   WHERE project_id=$1`, [id, v.pillar_id, v.name, v.kind, v.summary, v.place_name, lat, lng, v.start_date || null, v.is_active]);
    if (v.kind === 'business') await ensureBusinessContent(c, id, v.name);
  });
  const pick = o => ({ name: o.name, pillar_id: o.pillar_id, kind: o.kind, summary: o.summary, place_name: o.place_name,
    lat: Number(o.lat), lng: Number(o.lng), start_date: isoDate(o.start_date) || null, is_active: o.is_active });
  const after = pick({ ...v, lat, lng });
  const was = pick(before);
  if (JSON.stringify(was) !== JSON.stringify(after)) {
    await audit(req, 'project.edit', 'project', id, { before: was, after });
    flash(req, `Saved “${v.name}”.` + (was.is_active && !after.is_active ? ' It is archived: hidden from the field app, the map and the public pages. Its history stays.' : ''));
  } else flash(req, 'Nothing changed.', 'warn');
  res.redirect('/admin/projects' + (after.is_active ? '' : '?show=all'));
});

module.exports = router;
