// Field app pages (B2–B7). These are "shells": the server renders the
// frame, and /js/field/*.js fills it from data stored ON THE PHONE
// (IndexedDB). The service worker caches these shells so the app opens
// with no signal at all.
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

module.exports = router;
