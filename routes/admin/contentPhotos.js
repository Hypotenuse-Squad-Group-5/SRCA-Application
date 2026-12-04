// Admin → Content → Photo library (update 15): upload new photos for any
// page, and remove ones that shouldn't be used. Editors and admins only.
// The browser shrinks each photo to 480, 960 and (if wide enough) 1600 px
// before uploading, the same way the field app does, so the server never
// needs an image library and uploads stay small.
const express = require('express');
const multer = require('multer');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const csrf = require('../../lib/csrf');
const contentPhotos = require('../../lib/contentPhotos');
const { can } = require('../../lib/auth');
const { PHOTOS } = require('../../lib/photos');

const router = express.Router();
const editorOnly = (req, res, next) => (can.publish(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
router.use(editorOnly);

// Files are kept in memory (they're small after resizing) and handed straight to photoStore.
// Limits stop oversized or extra files; fileFilter accepts only JPEG (the browser always sends JPEG).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 3, fields: 10 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype === 'image/jpeg'),
});

// Every JPEG starts with the bytes FF D8 FF. Checking the bytes (not the file name or type the
// browser claims) stops someone uploading another kind of file renamed to .jpg.
const isJpeg = b => b && b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
// Width and height straight from the JPEG header (so we don't trust the browser).
// Reads width and height from the JPEG's own header (an SOF marker), so the size we store
// comes from the file itself, not from a number the browser could fake.
function jpegSize(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    // Markers start with FF; skip any other byte.
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    // C0-CF are "start of frame" markers, except C4/C8/CC which mean other things.
    // Inside an SOF: 2 bytes length, 1 byte precision, then height, then width.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    // Not a frame marker: jump over its whole segment to the next marker.
    i += 2 + len;
  }
  return null;
}

router.get('/', async (req, res) => {
  // Built-in photos are the PHOTOS entries that weren't uploaded (they ship with the code).
  const builtIn = Object.keys(PHOTOS).filter(n => !PHOTOS[n].uploaded).map(n => ({ name: n, alt: PHOTOS[n].alt, hidden: !!PHOTOS[n].hidden }));
  res.render('admin/content-photos', { title: 'Photo library', photos: await contentPhotos.list(), builtIn });
});

// Hide / show a built-in photo in the pickers (update 17). Only names that are
// real built-in photos are accepted, so the URL can't be used to store junk.
router.post('/builtin/:name/:action', async (req, res) => {
  const name = req.params.name;
  const ph = Object.prototype.hasOwnProperty.call(PHOTOS, name) ? PHOTOS[name] : null;
  // Express 5 has no regex in paths, so the action is checked here.
  if (!ph || ph.uploaded || !['hide', 'show'].includes(req.params.action)) return res.redirect('/admin/content/photos#built-in');
  try {
    await contentPhotos.setHidden(name, req.params.action === 'hide', req.session.user.user_id);
  } catch (err) {
    if (err.code === '42P01') { flash(req, 'Hiding photos needs database update 25 (db/25_hidden_library_photos.sql). Ask whoever runs the database.', 'bad'); return res.redirect('/admin/content/photos#built-in'); }
    throw err;
  }
  await audit(req, req.params.action === 'hide' ? 'content.photo_hide' : 'content.photo_show', 'content_photo', name, {});
  flash(req, req.params.action === 'hide'
    ? `Hidden from the photo choices. Pages already using it still show it; choose another photo there to replace it.`
    : 'Back in the photo choices.');
  res.redirect('/admin/content/photos#built-in');
});

// Upload. multer runs first (to read the multipart body), then csrf.check, because the anti-forgery
// token travels inside that body (or in the x-csrf-token header the script sends).
router.post('/', upload.fields([{ name: 'p480', maxCount: 1 }, { name: 'p960', maxCount: 1 }, { name: 'p1600', maxCount: 1 }]), csrf.check, async (req, res) => {
  // The photo picker uploads with fetch() and wants JSON back; the library page's plain form wants a redirect.
  const wantsJson = (req.get('accept') || '').includes('application/json');
  const fail = (msg, code = 400) => (wantsJson ? res.status(code).json({ error: msg })
    : (flash(req, msg, 'bad'), res.redirect('/admin/content/photos')));
  // Alt text: squeeze runs of spaces/newlines into single spaces.
  const alt = String(req.body.alt || '').replace(/\s+/g, ' ').trim();
  const consent = String(req.body.consent || '');
  const f = req.files || {};
  const files = { 480: f.p480?.[0]?.buffer, 960: f.p960?.[0]?.buffer, 1600: f.p1600?.[0]?.buffer };
  // The 480 and 960 copies are required (every photo box uses them); 1600 is only sent for big photos.
  if (!files[480] || !files[960]) return fail('Choose a photo to upload (JPEG, PNG or WebP).');
  if (Object.values(files).some(b => b && !isJpeg(b))) return fail('That file isn’t a photo the site can use.');
  if (alt.length < 5) return fail('Describe the photo in a few words, for people who can’t see it.');
  if (alt.length > 250) return fail('Keep the description under 250 characters.');
  // Same consent rule as the field app: no recognisable people, or everyone agreed.
  if (!['no_people', 'consent_recorded'].includes(consent)) return fail('Confirm that there are no recognisable people, or that everyone shown agreed to be on the website.');
  // Store the size of the largest copy; the photo partial uses it for width/height and srcset.
  const big = jpegSize(files[1600] || files[960]);
  if (!big || big.width < 200 || big.height < 200) return fail('That photo is too small to use on the website.');
  let name;
  try {
    // Saves the files (S3 on the live site) and the database row; returns the library name, e.g. "up-12".
    name = await contentPhotos.add({ alt, width: big.width, height: big.height, consent, files, userId: req.session.user.user_id });
  } catch (err) {
    console.error('[content photos] upload failed:', err.name || err.message);
    // 503 = try again later (e.g. S3 unreachable). The row was already rolled back in contentPhotos.add.
    return fail('The photo couldn’t be saved right now. Please try again in a minute.', 503);
  }
  await audit(req, 'content.photo_upload', 'content_photo', name.slice(3), { alt, consent, width: big.width, height: big.height });
  if (wantsJson) return res.json({ name, alt, src: `/img/photos/${name}-480.jpg`, preview: `/img/photos/${name}-960.jpg` });
  flash(req, 'Photo added to the library. Choose it in any page’s photo picker.');
  res.redirect('/admin/content/photos');
});

// Remove = hide (removed_at is set). Files stay in S3, the audit trail stays, and any page that
// used the photo falls back to its usual photo because the name is no longer in PHOTOS.
router.post('/:id/remove', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.redirect('/admin/content/photos');
  await contentPhotos.remove(id, req.session.user.user_id);
  await audit(req, 'content.photo_remove', 'content_photo', String(id), {});
  flash(req, 'Photo removed from the library. Any page that used it now shows its usual photo instead.');
  res.redirect('/admin/content/photos');
});

module.exports = router;
