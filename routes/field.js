// Field app pages (B2–B7 + Account). These are "shells": the server renders
// the frame, and /js/field/*.js fills it from data stored ON THE PHONE
// (IndexedDB). The service worker saves these shells on the phone so the app
// opens with no signal at all.
// RULE: shells must contain NOTHING about the signed-in person (no name, no
// token). Phones can be shared, and a saved copy of a screen must never show
// one worker's details to the next. Identity comes from /api/field/bootstrap.
const express = require('express');
const { requireRole } = require('../lib/auth');
const router = express.Router();

// Admins can open the field app too (handy for demos and support).
router.use(requireRole('field', 'admin'));

const page = (view, title) => (req, res) => res.render(`field/${view}`, { title, manifest: true });

router.get('/', page('home', 'Field home'));                 // B2
router.get('/new', page('new', 'New entry'));                // B3, B4, B5 (stepped form)
router.get('/entries', page('entries', 'My entries'));       // B6
router.get('/conflict', page('conflict', 'Choose a version'));// B7
router.get('/account', page('account', 'Account'));          // sign out, upload settings, install

module.exports = router;
