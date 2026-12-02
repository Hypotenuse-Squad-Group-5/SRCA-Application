// B1 — Login. ONE set of accounts, two doors (both linked from the public footer):
//   /login        "Admin login": office staff (admin, editor, viewer) → admin site.
//                 Field-only accounts are turned away here.
//   /field/login  "Field login": field staff AND admins → the field app.
//                 Lives under /field so the installed app never opens a
//                 browser bar or loads the public site. Editors and viewers
//                 are turned away here (the field app is for recording work).
// The admin login links to the field login; the field login does NOT link
// back (field workers never need the office side).
// After the password comes an authenticator-app code (works with no signal).
// Field staff are kept signed in for 90 days so offline work is never blocked.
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

// Who may use which door, and where each door lands. "?fresh=1" tells the
// field app on the phone "a new sign-in just happened — ask the server who
// this is".
const DOORS = {
  '/login': { roles: ['admin', 'editor', 'viewer'], home: '/admin',
    wrongDoor: 'This is the admin login for office staff. Field staff: sign in with the Field login in your field app.' },
  '/field/login': { roles: ['field', 'admin'], home: '/field?fresh=1',
    wrongDoor: 'This account can\'t use the field app. Office staff sign in on the admin site.' },
};

function door(base) {
  const inApp = base === '/field/login';
  const rules = DOORS[base];
  const view = (res, status, locals) => res.status(status).render('auth/login', {
    base, inApp, manifest: inApp, signedOut: false, error: null, username: '', step: 'password', title: inApp ? 'Field login' : 'Admin login', ...locals,
  });

  // The field door always shows the form: after a logout on a shared phone the
  // old session may not be cleared yet (no signal), and signing in replaces it anyway.
  router.get(base, (req, res) => {
    if (!inApp && req.session.user && rules.roles.includes(req.session.user.role)) return res.redirect(rules.home);
    view(res, 200, { signedOut: req.query.signedout === '1' });
  });

  router.post(base, loginLimiter, async (req, res) => {
    const username = String(req.body.username || '').trim().toLowerCase();
    const user = await db.one('SELECT * FROM staff_users WHERE lower(username) = $1 AND is_active', [username]);
    const ok = user && await bcrypt.compare(String(req.body.password || ''), user.password_hash);
    if (!ok) {
      // Same message whether the username or password was wrong (don't leak which).
      return view(res, 401, { error: 'That username and password don\'t match. Try again.', username });
    }
    if (!rules.roles.includes(user.role)) {
      await audit(req, 'auth.wrong_door', 'staff_user', user.user_id, { door: inApp ? 'field_app' : 'office', role: user.role });
      return view(res, 403, { error: rules.wrongDoor, username });
    }
    req.session.pendingUserId = user.user_id;   // halfway in: password OK, code next
    view(res, 200, { step: 'mfa', title: 'Enter your code', username });
  });

  router.post(base + '/mfa', loginLimiter, async (req, res) => {
    const userId = req.session.pendingUserId;
    if (!userId) return res.redirect(base);
    const found = await db.one('SELECT * FROM staff_users WHERE user_id = $1 AND is_active', [userId]);
    const user = found && rules.roles.includes(found.role) ? found : null;
    const code = String(req.body.code || '').replace(/\s/g, '');
    // MFA_DEV_BYPASS_CODE exists ONLY for local development. Never set it on AWS.
    const devBypass = process.env.NODE_ENV !== 'production' && process.env.MFA_DEV_BYPASS_CODE && code === process.env.MFA_DEV_BYPASS_CODE;
    const step = user && !devBypass ? totp.matchStep(user.mfa_secret, code) : null;
    if (!user || !(devBypass || step !== null)) {
      return view(res, 401, { step: 'mfa', title: 'Enter your code', username: user?.username || '',
        error: 'That code didn\'t work. Codes change every 30 seconds — try the newest one.' });
    }
    if (!devBypass) {
      // One use per code: only accept a step newer than the last one used.
      // Atomic, so two sign-ins racing with the same code can't both win.
      const fresh = await db.one(`UPDATE staff_users SET mfa_last_step = $2
        WHERE user_id = $1 AND (mfa_last_step IS NULL OR mfa_last_step < $2) RETURNING user_id`, [user.user_id, step]);
      if (!fresh) {
        await audit(req, 'auth.mfa_code_reused', 'staff_user', user.user_id, {});
        return view(res, 401, { step: 'mfa', title: 'Enter your code', username: user.username,
          error: 'That code was already used. Wait for the next code in your app (up to 30 seconds), then enter it.' });
      }
    }
    const returnTo = req.session.returnTo;
    // New session id after login (prevents session fixation attacks). This also
    // replaces any older session still on this phone.
    req.session.regenerate(async err => {
      if (err) throw err;
      req.session.user = { user_id: user.user_id, username: user.username, full_name: user.full_name, role: user.role, base_location: user.base_location };
      req.session.cookie.maxAge = user.role === 'field' ? FIELD_SESSION_MS : STAFF_SESSION_MS;
      await db.query('UPDATE staff_users SET last_login_at = now() WHERE user_id = $1', [user.user_id]);
      await audit(req, 'auth.login', 'staff_user', user.user_id, { role: user.role, door: inApp ? 'field_app' : 'office' });
      const next = !inApp && returnTo && returnTo.startsWith('/admin') ? returnTo : rules.home;
      req.session.save(() => res.redirect(next));
    });
  });

  router.get(base + '/help', (req, res) => res.render('auth/help', { title: 'Forgot username or password', base, inApp, manifest: inApp }));
}

door('/login');
door('/field/login');

// Office logout (form post from the admin sidebar).
router.post('/logout', async (req, res) => {
  await audit(req, 'auth.logout', 'staff_user', req.session.user?.user_id);
  req.session.destroy(() => res.redirect('/'));
});

// Field logout (called by the app with fetch). The phone has already locked
// itself; this clears the server session too. Saved work stays on the phone.
router.post('/field/logout', async (req, res) => {
  await audit(req, 'auth.logout', 'staff_user', req.session.user?.user_id, { door: 'field_app' });
  req.session.destroy(() => (req.get('accept')?.includes('json') ? res.status(204).end() : res.redirect('/field/login?signedout=1')));
});

module.exports = router;
