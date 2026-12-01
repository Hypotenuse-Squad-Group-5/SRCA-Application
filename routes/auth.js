// B1 — one login screen for ALL staff (spec decision 2), then an
// authenticator-code step. Field staff are kept signed in for 90 days so
// offline work is never blocked by a re-login.
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../lib/db');
const totp = require('../lib/totp');
const audit = require('../lib/audit');

const router = express.Router();
const FIELD_SESSION_MS = 90 * 24 * 60 * 60 * 1000;
const STAFF_SESSION_MS = 8 * 60 * 60 * 1000;

// Slow down password guessing: 10 attempts per 15 minutes per IP.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

const home = role => (role === 'field' ? '/field' : '/admin');

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect(home(req.session.user.role));
  res.render('auth/login', { title: 'Staff login', step: 'password', error: null, username: '' });
});

router.post('/login', loginLimiter, async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const user = await db.one('SELECT * FROM staff_users WHERE lower(username) = $1 AND is_active', [username]);
  const ok = user && await bcrypt.compare(String(req.body.password || ''), user.password_hash);
  if (!ok) {
    // Same message whether the username or password was wrong (don't leak which).
    return res.status(401).render('auth/login', { title: 'Staff login', step: 'password', error: 'That username and password don\'t match. Try again.', username });
  }
  // Password is right -> remember who is halfway through, then ask for the code.
  req.session.pendingUserId = user.user_id;
  res.render('auth/login', { title: 'Enter your code', step: 'mfa', error: null, username });
});

router.post('/login/mfa', loginLimiter, async (req, res) => {
  const userId = req.session.pendingUserId;
  if (!userId) return res.redirect('/login');
  const user = await db.one('SELECT * FROM staff_users WHERE user_id = $1 AND is_active', [userId]);
  const code = String(req.body.code || '').replace(/\s/g, '');
  // MFA_DEV_BYPASS_CODE exists ONLY for local development. Never set it on AWS.
  const devBypass = process.env.NODE_ENV !== 'production' && process.env.MFA_DEV_BYPASS_CODE && code === process.env.MFA_DEV_BYPASS_CODE;
  if (!user || !(devBypass || totp.verify(user.mfa_secret, code))) {
    return res.status(401).render('auth/login', { title: 'Enter your code', step: 'mfa', error: 'That code didn\'t work. Codes change every 30 seconds — try the newest one.', username: user?.username || '' });
  }
  const returnTo = req.session.returnTo;
  // New session id after login (prevents session fixation attacks).
  req.session.regenerate(async err => {
    if (err) throw err;
    req.session.user = { user_id: user.user_id, username: user.username, full_name: user.full_name, role: user.role, base_location: user.base_location };
    req.session.cookie.maxAge = user.role === 'field' ? FIELD_SESSION_MS : STAFF_SESSION_MS;
    await db.query('UPDATE staff_users SET last_login_at = now() WHERE user_id = $1', [user.user_id]);
    await audit(req, 'auth.login', 'staff_user', user.user_id, { role: user.role });
    req.session.save(() => res.redirect(returnTo && !returnTo.startsWith('/api') ? returnTo : home(user.role)));
  });
});

router.get('/login/help', (req, res) => res.render('auth/help', { title: 'Forgot username or password' }));

router.post('/logout', async (req, res) => {
  await audit(req, 'auth.logout', 'staff_user', req.session.user?.user_id);
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
