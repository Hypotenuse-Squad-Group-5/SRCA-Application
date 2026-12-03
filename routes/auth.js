// B1 — Login. ONE set of accounts, two doors (both linked from the public footer):
//   /login        "Admin login": office staff (admin, editor, viewer) → admin site.
//                 Field-only accounts are turned away here.
//   /field/login  "Field login": field staff AND admins → the field app.
//                 Lives under /field so the installed app never opens a
//                 browser bar or loads the public site. Editors and viewers
//                 are turned away here (the field app is for recording work).
// The admin login links to the field login; the field login does NOT link
// back (field workers never need the office side).
//
// Steps (update 8, after the security review):
//   1. password  → 2. 6-digit code from the authenticator app (works with no signal)
//   First sign-in after an admin creates/resets the account: after the
//   temporary password comes SETUP — choose your own password and/or scan a
//   QR code into the authenticator app and prove it works with one code.
// Sessions: office staff 8 hours idle. Field staff 30 days idle, 60 days at
// most (lib/auth.js), so offline trips don't sign anyone out but a lost
// phone doesn't stay signed in forever.
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../lib/db');
const totp = require('../lib/totp');
const audit = require('../lib/audit');
const accounts = require('../lib/accounts');
const { requireLogin, devBypassAllowed, FIELD_IDLE_MS, STAFF_IDLE_MS } = require('../lib/auth');

const router = express.Router();
const PENDING_MS = 5 * 60 * 1000;     // password accepted → code must follow within 5 minutes
const SETUP_MS = 15 * 60 * 1000;      // first-sign-in setup (scan, choose password) gets 15 minutes
const MAX_CODE_TRIES = 5;             // then back to the password step

// Slow down guessing. Only FAILED attempts count, so a busy office sharing
// one internet address isn't locked out by normal sign-ins.
//   per internet address: 10 failures / 15 min
//   per username:         10 failures / 15 min (stops guessing from many addresses)
//   per half-signed-in account, codes: 5 failures / 15 min
// When a limit is hit, show the normal sign-in screen with a plain message
// (not the library's bare "Too many requests").
const TOO_MANY = 'Too many sign-in attempts. For your safety, wait 15 minutes and try again. Still stuck? Call the Honiara office and an SR&C admin can help.';
function tooMany(req, res) {
  if (req.path.endsWith('/account/password')) {
    return res.status(429).render('auth/password', { ...pwLocals(req), error: 'Too many tries. Wait 15 minutes and try again.', done: false });
  }
  const inApp = req.path.startsWith('/field');
  const base = inApp ? '/field/login' : '/login';
  res.status(429).render('auth/login', {
    base, inApp, manifest: inApp, signedOut: false, step: 'password', title: inApp ? 'Field login' : 'Admin login',
    error: TOO_MANY, username: String(req.body?.username || '').trim().toLowerCase().slice(0, 60),
  });
}
const limit = (keyGenerator, n) => rateLimit({
  windowMs: 15 * 60 * 1000, limit: n, standardHeaders: true, legacyHeaders: false, skipSuccessfulRequests: true,
  handler: tooMany,
  ...(keyGenerator ? { keyGenerator } : {}),
});
const ipLimiter = limit(null, 10);
const userLimiter = limit(req => 'u:' + String(req.body?.username || '').trim().toLowerCase().slice(0, 60), 10);
const codeLimiter = limit(req => 'mfa:' + String(req.session?.pending?.userId ?? 'none'), 5);

// A real bcrypt hash of a random string: unknown usernames take as long as
// wrong passwords, so timing doesn't reveal which usernames exist.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);

const DOORS = {
  '/login': { roles: ['admin', 'editor', 'viewer'], home: () => '/admin',
    wrongDoor: 'This is the admin login for office staff. Field staff: sign in with the Field login in your field app.' },
  // "?fresh=<one-time code>" tells the field app on the phone "a new sign-in
  // just happened — ask the server who this is". The code only works once and
  // only with this session, so typing /field?fresh=... can't unlock a phone.
  '/field/login': { roles: ['field', 'admin'], home: nonce => '/field?fresh=' + nonce,
    wrongDoor: 'This account can\'t use the field app. Office staff sign in on the admin site.' },
};

function regenerate(req) { return new Promise((resolve, reject) => req.session.regenerate(err => (err ? reject(err) : resolve()))); }
function save(req) { return new Promise((resolve, reject) => req.session.save(err => (err ? reject(err) : resolve()))); }

function door(base) {
  const inApp = base === '/field/login';
  const rules = DOORS[base];
  const view = (res, status, locals) => res.status(status).render('auth/login', {
    base, inApp, manifest: inApp, signedOut: false, error: null, username: '', step: 'password',
    title: inApp ? 'Field login' : 'Admin login', ...locals,
  });
  const codeView = (res, status, username, error) => view(res, status, { step: 'mfa', title: 'Enter your code', username, error });

  // The half-signed-in state (password OK, not finished). Expires.
  const pendingFor = (req, maxMs) => {
    const p = req.session.pending;
    if (!p || p.door !== base || Date.now() - p.at > maxMs) return null;
    return p;
  };
  const loadPendingUser = async p => {
    const u = await db.one('SELECT * FROM staff_users WHERE user_id = $1 AND is_active', [p.userId]);
    return u && rules.roles.includes(u.role) ? u : null;
  };

  async function setupView(req, res, status, user, error) {
    const p = req.session.pending;
    const needMfa = !user.mfa_secret;
    if (needMfa && !p.secret) { p.secret = totp.generateSecret(); await save(req); }
    view(res, status, {
      step: 'setup', title: 'Set up your account', username: user.username, error,
      needPassword: user.must_change_password, needMfa, minPassword: accounts.MIN_PASSWORD,
      qr: needMfa ? await accounts.qrSvg(p.secret, user.username) : null,
      key: needMfa ? accounts.groupKey(p.secret) : null,
      otpUrl: needMfa ? accounts.otpauthUrl(p.secret, user.username) : null,
    });
  }

  // Fully signed in: new session id (stops session-fixation), then home.
  async function finishLogin(req, res, user) {
    const returnTo = req.session.returnTo;
    await regenerate(req);
    req.session.user = { user_id: user.user_id, username: user.username, full_name: user.full_name, role: user.role, base_location: user.base_location };
    req.session.loginAt = Date.now();
    req.session.cookie.maxAge = user.role === 'field' ? FIELD_IDLE_MS : STAFF_IDLE_MS;
    let next = rules.home();
    if (inApp) {
      req.session.freshNonce = crypto.randomBytes(16).toString('hex');
      next = rules.home(req.session.freshNonce);
    } else if (returnTo && /^\/admin(\/|$|\?)/.test(returnTo)) next = returnTo;
    await db.query('UPDATE staff_users SET last_login_at = now() WHERE user_id = $1', [user.user_id]);
    await audit(req, 'auth.login', 'staff_user', user.user_id, { role: user.role, door: inApp ? 'field_app' : 'office' });
    await save(req);
    res.redirect(next);
  }

  // The field door always shows the form: after a logout on a shared phone the
  // old session may not be cleared yet (no signal), and signing in replaces it anyway.
  router.get(base, (req, res) => {
    if (!inApp && req.session.user && rules.roles.includes(req.session.user.role)) return res.redirect(rules.home());
    view(res, 200, { signedOut: req.query.signedout === '1', error: req.query.expired === '1' ? 'That took too long. Start again with your password.' : null });
  });

  // Step 1: password.
  router.post(base, ipLimiter, userLimiter, async (req, res) => {
    const username = String(req.body.username || '').trim().toLowerCase().slice(0, 60);
    const password = String(req.body.password || '');
    const user = await db.one('SELECT * FROM staff_users WHERE lower(username) = $1 AND is_active', [username]);
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH) && !!user;
    if (!ok) {
      // Same message whether the username or password was wrong (don't leak which).
      return view(res, 401, { error: 'That username and password don\'t match. Try again.', username });
    }
    if (!rules.roles.includes(user.role)) {
      await audit(req, 'auth.wrong_door', 'staff_user', user.user_id, { door: inApp ? 'field_app' : 'office', role: user.role });
      return view(res, 403, { error: rules.wrongDoor, username });
    }
    // The published demo sign-in never works on the live site (see lib/accounts.js).
    if (!accounts.demoAllowed() && accounts.usesDemoSignIn(user, password)) {
      await audit(req, 'auth.demo_blocked', 'staff_user', user.user_id, {});
      return view(res, 403, { username, error: 'This account still uses the practice sign-in from the demo, which is published online, so it is turned off on the live site. Ask an SR&C admin to reset it.' });
    }
    if (user.must_change_password && user.temp_password_expires_at && new Date(user.temp_password_expires_at) < new Date()) {
      return view(res, 401, { username, error: 'That temporary password has expired. Ask an SR&C admin for a new one.' });
    }
    req.session.pending = { userId: user.user_id, door: base, at: Date.now(), fails: 0 };
    if (!user.mfa_secret) return setupView(req, res, 200, user, null);     // first sign-in: set up the app
    await save(req);
    codeView(res, 200, user.username, null);
  });

  // Step 2: the 6-digit code.
  router.post(base + '/mfa', ipLimiter, codeLimiter, async (req, res) => {
    const p = pendingFor(req, PENDING_MS);
    if (!p) {
      const expired = !!req.session.pending;
      delete req.session.pending;
      return res.redirect(base + (expired ? '?expired=1' : ''));
    }
    const user = await loadPendingUser(p);
    if (!user) { delete req.session.pending; return res.redirect(base); }
    if (!user.mfa_secret) return setupView(req, res, 200, user, null);
    const code = String(req.body.code || '').replace(/\s/g, '');
    // MFA_DEV_BYPASS_CODE works ONLY on a laptop: never in production, and only
    // while the database is local (lib/auth.js devBypassAllowed). Never set it on AWS.
    const devBypass = devBypassAllowed() && code === process.env.MFA_DEV_BYPASS_CODE;
    const step = devBypass ? null : totp.matchStep(user.mfa_secret, code);
    if (!devBypass && step === null) {
      p.fails += 1;
      if (p.fails >= MAX_CODE_TRIES) {
        delete req.session.pending;
        await audit(req, 'auth.mfa_too_many', 'staff_user', user.user_id, {});
        return view(res, 401, { username: user.username, error: 'Too many wrong codes. Start again with your password.' });
      }
      await save(req);
      return codeView(res, 401, user.username, 'That code didn\'t work. Codes change every 30 seconds — try the newest one.');
    }
    if (!devBypass) {
      // One use per code: only accept a step newer than the last one used.
      // Atomic, so two sign-ins racing with the same code can't both win.
      const fresh = await db.one(`UPDATE staff_users SET mfa_last_step = $2
        WHERE user_id = $1 AND (mfa_last_step IS NULL OR mfa_last_step < $2) RETURNING user_id`, [user.user_id, step]);
      if (!fresh) {
        await audit(req, 'auth.mfa_code_reused', 'staff_user', user.user_id, {});
        return codeView(res, 401, user.username, 'That code was already used. Wait for the next code in your app (up to 30 seconds), then enter it.');
      }
    }
    if (user.must_change_password) {           // reset by an admin: choose a new password first
      p.codeOk = true; p.at = Date.now();
      return setupView(req, res, 200, user, null);
    }
    delete req.session.pending;
    return finishLogin(req, res, user);
  });

  // First-sign-in setup: choose a password and/or connect the authenticator app.
  router.post(base + '/setup', ipLimiter, codeLimiter, async (req, res) => {
    const p = pendingFor(req, SETUP_MS);
    if (!p) { delete req.session.pending; return res.redirect(base + '?expired=1'); }
    const user = await loadPendingUser(p);
    if (!user) { delete req.session.pending; return res.redirect(base); }
    const needMfa = !user.mfa_secret;
    const needPassword = user.must_change_password;
    if (!needMfa && !p.codeOk) return codeView(res, 200, user.username, null);   // has an app: code first
    if (!needMfa && !needPassword) { delete req.session.pending; return finishLogin(req, res, user); }

    let newHash = null;
    if (needPassword) {
      const pw = String(req.body.new_password || '');
      if (pw !== String(req.body.confirm_password || '')) return setupView(req, res, 400, user, 'The two passwords don\'t match. Type the same password in both boxes.');
      const problem = accounts.passwordProblem(pw, { username: user.username });
      if (problem) return setupView(req, res, 400, user, problem);
      if (await bcrypt.compare(pw, user.password_hash)) return setupView(req, res, 400, user, 'Choose a password different from your temporary one.');
      newHash = await bcrypt.hash(pw, 10);
    }
    let step = null;
    if (needMfa) {
      step = totp.matchStep(p.secret, String(req.body.code || '').replace(/\s/g, ''));
      if (step === null) {
        p.fails += 1;
        if (p.fails >= MAX_CODE_TRIES) { delete req.session.pending; return view(res, 401, { username: user.username, error: 'Too many wrong codes. Start again with your password.' }); }
        await save(req);
        return setupView(req, res, 400, user, 'That code didn\'t match. Check the app shows "SR&C", then type the newest 6-digit code.');
      }
    }
    const sets = ['must_change_password = FALSE', 'temp_password_expires_at = NULL'];
    const vals = [user.user_id];
    if (newHash) { vals.push(newHash); sets.push(`password_hash = $${vals.length}`, 'password_changed_at = now()'); }
    if (needMfa) { vals.push(p.secret, step); sets.push(`mfa_secret = $${vals.length - 1}`, `mfa_last_step = $${vals.length}`); }
    await db.query(`UPDATE staff_users SET ${sets.join(', ')} WHERE user_id = $1`, vals);
    await accounts.endSessions(user.user_id);
    await audit(req, 'auth.setup_complete', 'staff_user', user.user_id, { password: !!newHash, authenticator: needMfa });
    delete req.session.pending;
    return finishLogin(req, res, { ...user, must_change_password: false });
  });

  router.get(base + '/help', (req, res) => res.render('auth/help', { title: 'Forgot username or password', base, inApp, manifest: inApp }));
}

door('/login');
door('/field/login');

// Change your own password (any signed-in person). Signs you out everywhere
// else. Two addresses: /field/account/password keeps field staff inside the
// installed app; /account/password is the office one.
const PW_PATHS = ['/account/password', '/field/account/password'];
const pwLocals = req => ({
  title: 'Change your password', minPassword: accounts.MIN_PASSWORD, action: req.path,
  back: req.path.startsWith('/field') ? '/field/account' : '/admin',
  inApp: req.path.startsWith('/field'),
});
router.get(PW_PATHS, requireLogin, (req, res) => {
  res.render('auth/password', { ...pwLocals(req), error: null, done: req.query.done === '1' });
});
router.post(PW_PATHS, requireLogin, ipLimiter, async (req, res) => {
  const me = req.session.user;
  const show = (status, error) => res.status(status).render('auth/password', { ...pwLocals(req), error, done: false });
  const user = await db.one('SELECT * FROM staff_users WHERE user_id = $1 AND is_active', [me.user_id]);
  const current = String(req.body.current_password || '');
  if (!user || !(await bcrypt.compare(current, user.password_hash))) return show(401, 'Your current password isn\'t right.');
  const pw = String(req.body.new_password || '');
  if (pw !== String(req.body.confirm_password || '')) return show(400, 'The two new passwords don\'t match.');
  const problem = accounts.passwordProblem(pw, { username: user.username, oldPassword: current });
  if (problem) return show(400, problem);
  await db.query('UPDATE staff_users SET password_hash = $2, password_changed_at = now(), must_change_password = FALSE, temp_password_expires_at = NULL WHERE user_id = $1', [user.user_id, await bcrypt.hash(pw, 10)]);
  await accounts.endSessions(user.user_id, req.sessionID);      // sign out every OTHER device
  await audit(req, 'auth.password_changed', 'staff_user', user.user_id, {});
  res.redirect(req.path + '?done=1');
});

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
