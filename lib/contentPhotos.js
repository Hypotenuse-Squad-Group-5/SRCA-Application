// Photos uploaded by staff in Admin → Content (update 15).
// They join the built-in photo library (lib/photos.js) under names like
// "up-12", so every photo picker, the focus-point tool and the public pages
// treat them exactly like built-in photos. The files are stored with
// lib/photoStore.js (S3 on the live site) and served at the same addresses
// as built-in photos: /img/photos/up-12-480.jpg, -960.jpg, -1600.jpg.
const db = require('./db');
const photoStore = require('./photoStore');
const { PHOTOS } = require('./photos');

const NAME = /^up-(\d{1,9})$/;
const SIZES = ['480', '960', '1600'];
const fileFor = (id, size) => `content-up-${id}-${size}.jpg`;

let loadedAt = 0;
let loading = null;

// Copy the uploaded photos into the shared PHOTOS list (and drop removed ones).
async function refresh() {
  const rows = await db.many('SELECT photo_id, alt_text, width, height, has_large, removed_at FROM content_photos ORDER BY photo_id');
  for (const r of rows) {
    const name = 'up-' + r.photo_id;
    if (r.removed_at) delete PHOTOS[name];
    else PHOTOS[name] = { w: r.width, h: r.height, big: r.has_large, alt: r.alt_text, uploaded: true };
  }
  loadedAt = Date.now();
}

// Middleware: keep the list fresh (every 30 s), so two servers agree quickly.
function keepFresh(req, res, next) {
  if (Date.now() - loadedAt < 30000) return next();
  if (!loading) loading = refresh().catch(err => {
    // Table not created yet (migration 18 not run): say so once every 10 minutes.
    loadedAt = Date.now() + (err.code === '42P01' ? 570000 : 0);
    console.error('[content photos] refresh failed:', err.code === '42P01' ? 'run db/18_content_photos.sql' : err.message);
  }).finally(() => { loading = null; });
  loading.then(() => next(), () => next());
}

// files: { 480: Buffer, 960: Buffer, 1600?: Buffer }
async function add({ alt, width, height, consent, files, userId }) {
  const row = await db.one(
    `INSERT INTO content_photos (alt_text, width, height, has_large, consent_note, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING photo_id`,
    [alt, width, height, !!files['1600'], consent, userId]);
  try {
    for (const size of SIZES) if (files[size]) await photoStore.save(fileFor(row.photo_id, size), files[size], 'image/jpeg');
  } catch (err) {
    await db.query('DELETE FROM content_photos WHERE photo_id = $1', [row.photo_id]);
    throw err;
  }
  await refresh();
  return 'up-' + row.photo_id;
}

async function remove(id, userId) {
  await db.query('UPDATE content_photos SET removed_at = now(), removed_by = $2 WHERE photo_id = $1 AND removed_at IS NULL', [id, userId]);
  await refresh();
}

async function list() {
  return db.many(`SELECT c.*, u.full_name AS uploaded_by_name FROM content_photos c
                  LEFT JOIN staff_users u ON u.user_id = c.uploaded_by
                  WHERE c.removed_at IS NULL ORDER BY c.photo_id DESC`);
}

// GET /img/photos/up-12-960.jpg (reached only when no built-in file matched).
async function serve(req, res, next) {
  const m = /^\/img\/photos\/up-(\d{1,9})-(480|960|1600)\.jpg$/.exec(req.path);
  if (!m) return next();
  if (!PHOTOS['up-' + m[1]]) return next();             // removed or unknown
  const file = await photoStore.read(fileFor(m[1], m[2]));
  if (!file) return next();
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('image/jpeg').send(file.body);
}

module.exports = { NAME, refresh, keepFresh, add, remove, list, serve, fileFor };
