// C8 — Import past paper/Excel records (today staff re-type field notes
// into Excel). Upload -> map columns -> preview -> import. Imported rows
// arrive as PENDING so a person reviews them like any field entry.
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const readExcel = require('read-excel-file/node');
const db = require('../../lib/db');
const csrf = require('../../lib/csrf');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const { requireRole } = require('../../lib/auth');

const router = express.Router();
router.use(requireRole('admin'));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const { TMP_DIR: TMP } = require('../../lib/uploads');

const TARGETS = [
  { key: 'project', label: 'Project or business', required: true, guess: /project|site|business|program/i },
  { key: 'entry_type', label: 'Entry type', required: true, guess: /type|activity|kind/i },
  { key: 'entry_date', label: 'Date', required: true, guess: /date|day|when/i },
  { key: 'people_served', label: 'People served', guess: /people|served|beneficiar|students|no\.? of/i },
  { key: 'employees', label: 'Employees', guess: /employ|workers|staff/i },
  { key: 'hours_worked', label: 'Hours worked', guess: /hour/i },
  { key: 'monthly_revenue', label: 'Monthly revenue (SBD)', guess: /revenue|income|sales|sbd/i },
  { key: 'note', label: 'Note', guess: /note|comment|remark|detail/i },
];
const TYPE_WORDS = { visit: /visit/i, people_served: /people|served|fees|beneficiar/i, business_metrics: /business|metric|revenue|sales/i, story: /story/i };

function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);   // US style M/D/YYYY
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return null;
}
const num = v => (v === '' || v == null ? null : Number(String(v).replace(/[, ]/g, '')));

// The uploaded rows wait in the database between steps (db/14), so the next
// step works on whichever server it lands on.
async function loadTemp(req) {
  const t = req.session.importFile;
  if (!t || !/^[a-f0-9]{32}$/.test(t.token)) return null;
  const row = await db.one('SELECT data FROM import_uploads WHERE token = $1 AND created_by = $2', [t.token, req.session.user.user_id]);
  return row ? { ...t, ...row.data } : null;
}

async function mapRows(file, mapping) {
  const projects = await db.many('SELECT project_id, name, latitude, longitude FROM projects');
  const byName = Object.fromEntries(projects.map(p => [p.name.toLowerCase().trim(), p]));
  return file.rows.map((r, i) => {
    const get = k => (mapping[k] === '' || mapping[k] == null ? null : r[Number(mapping[k])]);
    const projName = String(get('project') || '').trim();
    const project = byName[projName.toLowerCase()];
    const typeRaw = String(get('entry_type') || '');
    const entry_type = Object.keys(TYPE_WORDS).find(t => t === typeRaw || TYPE_WORDS[t].test(typeRaw)) || null;
    const row = {
      line: i + 2, project_name: projName, project, entry_type, entry_date: parseDate(get('entry_date')),
      people_served: num(get('people_served')), employees: num(get('employees')), hours_worked: num(get('hours_worked')),
      monthly_revenue: num(get('monthly_revenue')), note: get('note') ? String(get('note')).slice(0, 2000) : null,
    };
    row.errors = [];
    if (!project) row.errors.push(`Unknown project “${projName || '(blank)'}”`);
    if (!entry_type) row.errors.push(`Unknown entry type “${typeRaw}”`);
    if (!row.entry_date) row.errors.push('Date not recognised (use YYYY-MM-DD or M/D/YYYY)');
    ['people_served', 'employees', 'hours_worked', 'monthly_revenue'].forEach(k => { if (row[k] != null && (isNaN(row[k]) || row[k] < 0)) row.errors.push(`${k.replace('_', ' ')} isn't a number`); });
    return row;
  });
}

router.get('/', async (req, res) => {
  const batches = await db.many(`SELECT b.*, u.full_name FROM import_batches b JOIN staff_users u ON u.user_id = b.imported_by ORDER BY created_at DESC LIMIT 10`);
  res.render('admin/import', { title: 'Import records', step: 'upload', batches, error: null });
});

router.post('/upload', upload.single('file'), csrf.check, async (req, res) => {
  const fail = async error => res.render('admin/import', { title: 'Import records', step: 'upload', batches: [], error });
  if (!req.file) return fail('Choose a file first.');
  let table;
  try {
    if (/\.xlsx$/i.test(req.file.originalname)) {
      const sheets = await readExcel(req.file.buffer);
      table = (Array.isArray(sheets) && sheets[0] && sheets[0].data) ? sheets[0].data : sheets;
    } else if (/\.csv$/i.test(req.file.originalname)) {
      table = parse(req.file.buffer.toString('utf8').replace(/^﻿/, ''), { skip_empty_lines: true, relax_column_count: true });
    } else return fail('Use an Excel (.xlsx) or CSV file.');
  } catch (err) {
    console.warn('[import] could not parse upload:', err.message);   // details stay in the server log
    return fail('Couldn\'t read that file. Check it opens in Excel, is saved as .xlsx or .csv, and has one header row.');
  }
  if (!table || table.length < 2) return fail('The file needs a header row and at least one record.');
  const token = crypto.randomBytes(16).toString('hex');
  const [headers, ...rows] = table;
  await db.query("DELETE FROM import_uploads WHERE created_at < now() - interval '1 day'");
  await db.query('INSERT INTO import_uploads (token, data, created_by) VALUES ($1, $2, $3)',
    [token, { headers: headers.map(h => String(h ?? '').trim()), rows: rows.slice(0, 5000) }, req.session.user.user_id]);
  req.session.importFile = { token, name: req.file.originalname };
  res.redirect('/admin/import/map');
});

router.get('/map', async (req, res) => {
  const file = await loadTemp(req);
  if (!file) return res.redirect('/admin/import');
  const guess = Object.fromEntries(TARGETS.map(t => [t.key, file.headers.findIndex(h => t.guess.test(h))]));
  res.render('admin/import', { title: 'Import records', step: 'map', file, TARGETS, guess, batches: [], error: null });
});

router.post('/preview', async (req, res) => {
  const file = await loadTemp(req);
  if (!file) return res.redirect('/admin/import');
  const mapping = Object.fromEntries(TARGETS.map(t => [t.key, req.body[t.key] ?? '']));
  const missing = TARGETS.filter(t => t.required && mapping[t.key] === '');
  if (missing.length) {
    return res.render('admin/import', { title: 'Import records', step: 'map', file, TARGETS, guess: mapping, batches: [], error: 'Match a column for: ' + missing.map(m => m.label).join(', ') });
  }
  const rows = await mapRows(file, mapping);
  req.session.importMapping = mapping;
  res.render('admin/import', { title: 'Import records', step: 'preview', file, rows, ok: rows.filter(r => !r.errors.length).length, batches: [], error: null });
});

router.post('/commit', async (req, res) => {
  const file = await loadTemp(req);
  const mapping = req.session.importMapping;
  if (!file || !mapping) return res.redirect('/admin/import');
  const good = (await mapRows(file, mapping)).filter(r => !r.errors.length);
  const batchId = await db.tx(async c => {
    const b = (await c.query('INSERT INTO import_batches (file_name, row_count, imported_by) VALUES ($1,$2,$3) RETURNING batch_id',
      [file.name, good.length, req.session.user.user_id])).rows[0].batch_id;
    for (const r of good) {
      await c.query(`INSERT INTO field_entries (client_uuid, project_id, entry_type, entry_date, latitude, longitude, location_source,
        people_served, employees, hours_worked, monthly_revenue, note, recorded_by, review_status, source, import_batch_id)
        VALUES ($1,$2,$3,$4,$5,$6,'import',$7,$8,$9,$10,$11,$12,'pending','import',$13)`,
        [crypto.randomUUID(), r.project.project_id, r.entry_type, r.entry_date, r.project.latitude, r.project.longitude,
         r.people_served, r.employees, r.hours_worked, r.monthly_revenue, r.note, req.session.user.user_id, b]);
    }
    return b;
  });
  await db.query('DELETE FROM import_uploads WHERE token = $1', [file.token]);
  delete req.session.importFile;
  delete req.session.importMapping;
  await audit(req, 'import.create', 'import_batch', batchId, { rows: good.length, file: file.name });
  flash(req, `Imported ${good.length} records. They're waiting in the review queue as Pending.`);
  res.redirect('/admin/entries?status=pending');
});

module.exports = router;
