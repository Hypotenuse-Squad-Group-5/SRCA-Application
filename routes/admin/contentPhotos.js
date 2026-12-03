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

const router = express.Router();
const editorOnly = (req, res, next) => (can.publish(req.session.user) ? next() : res.status(403).render('admin/forbidden', { title: 'Not allowed' }));
router.use(editorOnly);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 3, fields: 10 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype === 'image/jpeg'),
});

const isJpeg = b => b && b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
// Width and height straight from the JPEG header (so we don't trust the browser).
function jpegSize(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

router.get('/', async (req, res) => {
  res.render('admin/content-photos', { title: 'Photo library', photos: await contentPhotos.list() });
});

router.post('/', upload.fields([{ name: 'p480', maxCount: 1 }, { name: 'p960', maxCount: 1 }, { name: 'p1600', maxCount: 1 }]), csrf.check, async (req, res) => {
  const wantsJson = (req.get('accept') || '').includes('application/json');
  const fail = (msg, code = 400) => (wantsJson ? res.status(code).json({ error: msg })
    : (flash(req, msg, 'bad'), res.redirect('/admin/content/photos')));
  const alt = String(req.body.alt || '').replace(/\s+/g, ' ').trim();
  const consent = String(req.body.consent || '');
  const f = req.files || {};
  const files = { 480: f.p480?.[0]?.buffer, 960: f.p960?.[0]?.buffer, 1600: f.p1600?.[0]?.buffer };
  if (!files[480] || !files[960]) return fail('Choose a photo to upload (JPEG, PNG or WebP).');
  if (Object.values(files).some(b => b && !isJpeg(b))) return fail('That file isn’t a photo the site can use.');
  if (alt.length < 5) return fail('Describe the photo in a few words, for people who can’t see it.');
  if (alt.length > 250) return fail('Keep the description under 250 characters.');
  if (!['no_people', 'consent_recorded'].includes(consent)) return fail('Confirm that there are no recognisable people, or that everyone shown agreed to be on the website.');
  const big = jpegSize(files[1600] || files[960]);
  if (!big || big.width < 200 || big.height < 200) return fail('That photo is too small to use on the website.');
  let name;
  try {
    name = await contentPhotos.add({ alt, width: big.width, height: big.height, consent, files, userId: req.session.user.user_id });
  } catch (err) {
    console.error('[content photos] upload failed:', err.name || err.message);
    return fail('The photo couldn’t be saved right now. Please try again in a minute.', 503);
  }
  await audit(req, 'content.photo_upload', 'content_photo', name.slice(3), { alt, consent, width: big.width, height: big.height });
  if (wantsJson) return res.json({ name, alt, src: `/img/photos/${name}-480.jpg`, preview: `/img/photos/${name}-960.jpg` });
  flash(req, 'Photo added to the library. Choose it in any page’s photo picker.');
  res.redirect('/admin/content/photos');
});

router.post('/:id/remove', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.redirect('/admin/content/photos');
  await contentPhotos.remove(id, req.session.user.user_id);
  await audit(req, 'content.photo_remove', 'content_photo', String(id), {});
  flash(req, 'Photo removed from the library. Any page that used it now shows its usual photo instead.');
  res.redirect('/admin/content/photos');
});

module.exports = router;
