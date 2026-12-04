// Photos uploaded by staff in Admin → Content (update 15).
// They join the built-in photo library (lib/photos.js) under names like
// "up-12", so every photo picker, the focus-point tool and the public pages
// treat them exactly like built-in photos. The files are stored with
// lib/photoStore.js (S3 on the live site) and served at the same addresses
// as built-in photos: /img/photos/up-12-480.jpg, -960.jpg, -1600.jpg.
const db = require('./db');
const photoStore = require('./photoStore');
const { PHOTOS } = require('./photos');

// Uploaded photos are named "up-<id>" so they can never clash with a built-in photo name.
const NAME = /^up-(\d{1,9})$/;
const SIZES = ['480', '960', '1600'];
const fileFor = (id, size) => `content-up-${id}-${size}.jpg`;

// When the list was last read from the database, and the read in progress (so many requests
// arriving together share one query instead of each running their own).
let loadedAt = 0;
let loading = null;

// Copy the uploaded photos into the shared PHOTOS list (and drop removed ones).
async function refresh() {
  // PHOTOS is the same object every view uses (lib/photos.js), so adding/removing keys here is
  // what makes an uploaded photo appear in pickers and on pages, with no other code changes.
  const rows = await db.many('SELECT photo_id, alt_text, width, height, has_large, removed_at FROM content_photos ORDER BY photo_id');
  for (const r of rows) {
    const name = 'up-' + r.photo_id;
    if (r.removed_at) delete PHOTOS[name];
    else PHOTOS[name] = { w: r.width, h: r.height, big: r.has_large, alt: r.alt_text, uploaded: true };
  }
  // Built-in photos staff chose to hide from the pickers (migration 25).
  // Read separately so a database without that table still loads uploads.
  let hidden = new Set();
  try {
    hidden = new Set((await db.many('SELECT photo_name FROM hidden_library_photos')).map(r => r.photo_name));
  } catch (err) {
    if (err.code !== '42P01') throw err;   // 42P01 = table missing: nothing is hidden yet
  }
  // A flag, not a delete: pages that already use a hidden photo keep showing it.
  for (const name of Object.keys(PHOTOS)) PHOTOS[name].hidden = hidden.has(name);
  loadedAt = Date.now();
}

// Middleware: keep the list fresh (every 30 s), so two servers agree quickly.
// Express middleware. With two servers behind the load balancer, a photo uploaded on server A must
// show on server B too: B re-reads the list at most every 30 seconds.
function keepFresh(req, res, next) {
  // Fresh enough: carry on without touching the database.
  if (Date.now() - loadedAt < 30000) return next();
  if (!loading) loading = refresh().catch(err => {
    // Table not created yet (migration 18 not run): say so once every 10 minutes.
    loadedAt = Date.now() + (err.code === '42P01' ? 570000 : 0);
    console.error('[content photos] refresh failed:', err.code === '42P01' ? 'run db/18_content_photos.sql' : err.message);
  }).finally(() => { loading = null; });
  loading.then(() => next(), () => next());
}

// files: { 480: Buffer, 960: Buffer, 1600?: Buffer }
// Insert the row first to get its id (the files are named after it), then save the files.
// If saving fails, delete the row so the library never lists a photo with no files.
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

// Hide or show a built-in photo in the pickers. Uploaded photos use remove().
async function setHidden(name, hide, userId) {
  if (hide) await db.query('INSERT INTO hidden_library_photos (photo_name, hidden_by) VALUES ($1, $2) ON CONFLICT (photo_name) DO NOTHING', [name, userId]);
  else await db.query('DELETE FROM hidden_library_photos WHERE photo_name = $1', [name]);
  await refresh();
}

async function list() {
  return db.many(`SELECT c.*, u.full_name AS uploaded_by_name FROM content_photos c
                  LEFT JOIN staff_users u ON u.user_id = c.uploaded_by
                  WHERE c.removed_at IS NULL ORDER BY c.photo_id DESC`);
}

// GET /img/photos/up-12-960.jpg (reached only when no built-in file matched).
// Serves /img/photos/up-<id>-<size>.jpg. express.static answers built-in photos first; only
// addresses it couldn't find reach here. Unknown or removed photos fall through to the 404 page.
async function serve(req, res, next) {
  const m = /^\/img\/photos\/up-(\d{1,9})-(480|960|1600)\.jpg$/.exec(req.path);
  if (!m) return next();
  if (!PHOTOS['up-' + m[1]]) return next();             // removed or unknown
  const file = await photoStore.read(fileFor(m[1], m[2]));
  if (!file) return next();
  // Browsers may keep the photo for a day; the file for an id never changes.
  res.set('Cache-Control', 'public, max-age=86400');
  res.type('image/jpeg').send(file.body);
}

module.exports = { NAME, refresh, keepFresh, add, remove, setHidden, list, serve, fileFor };
