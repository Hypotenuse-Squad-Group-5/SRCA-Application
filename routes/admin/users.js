// C9 — Users & roles, and the audit log. Admins only.
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const accounts = require('../../lib/accounts');
const { requireRole } = require('../../lib/auth');

const router = express.Router();
router.use(['/users', '/audit'], requireRole('admin'));
const ROLES = ['admin', 'editor', 'viewer', 'field'];
// Temporary passwords are random, shown ONCE (for 10 minutes at most) and
// expire after 72 hours. At first sign-in the person chooses their own
// password and sets up their authenticator app with a QR code, so the admin
// never knows either (update 8, security review C1/L5).
const REVEAL_MS = 10 * 60 * 1000;
const tempExpiry = () => new Date(Date.now() + accounts.TEMP_PASSWORD_HOURS * 3600 * 1000);

router.get('/users', async (req, res) => {
  const users = await db.many(`SELECT user_id, username, full_name, email, job_title, base_location, role, is_active, last_login_at,
      (mfa_secret IS NOT NULL) AS has_mfa, (mfa_secret = $1) AS demo_mfa, must_change_password, temp_password_expires_at
    FROM staff_users ORDER BY is_active DESC, role, full_name`, [accounts.DEMO_MFA_SECRET]);
  const r = req.session.reveal;
  const reveal = r && Date.now() - (r.at || 0) < REVEAL_MS ? r : null;
  delete req.session.reveal;       // shown once, then gone from the session
  res.render('admin/users', { title: 'Users & roles', users, ROLES, reveal, tempHours: accounts.TEMP_PASSWORD_HOURS });
});

router.post('/users', async (req, res) => {
  const b = req.body;
  const username = String(b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,50}$/.test(username) || !b.full_name || !b.email || !ROLES.includes(b.role)) {
    flash(req, 'Fill in username (3+ letters/numbers), name, email and role.', 'bad');
    return res.redirect('/admin/users');
  }
  const pw = accounts.tempPassword();
  try {
    // mfa_secret NULL + must_change_password: they set both up at first sign-in.
    const u = await db.one(`INSERT INTO staff_users (username, full_name, email, job_title, base_location, password_hash, role, mfa_secret, must_change_password, temp_password_expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,TRUE,$8) RETURNING user_id`,
      [username, String(b.full_name).slice(0, 100), String(b.email).toLowerCase().slice(0, 255), b.job_title || null, b.base_location || null, await bcrypt.hash(pw, 10), b.role, tempExpiry()]);
    await audit(req, 'user.create', 'staff_user', u.user_id, { username, role: b.role });
    req.session.reveal = { username, password: pw, newApp: true, at: Date.now() };
  } catch (err) {
    flash(req, err.code === '23505'
      ? (/email/.test(err.constraint || '') ? 'An active account already uses that email.' : 'That username is already taken (by an active or deactivated account). Choose another.')
      : 'Could not add user.', 'bad');
  }
  res.redirect('/admin/users');
});

router.post('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.redirect('/admin/users');
  const before = await db.one('SELECT role, is_active FROM staff_users WHERE user_id = $1', [id]);
  if (!before) return res.redirect('/admin/users');
  if (id === req.session.user.user_id && (req.body.role !== 'admin' || req.body.is_active !== 'on')) {
    flash(req, "You can't remove your own admin access or deactivate yourself.", 'bad');
    return res.redirect('/admin/users');
  }
  const role = ROLES.includes(req.body.role) ? req.body.role : before.role;
  const active = req.body.is_active === 'on';
  try {
    await db.query('UPDATE staff_users SET role = $2, is_active = $3 WHERE user_id = $1', [id, role, active]);
  } catch (err) {
    if (err.code !== '23505') throw err;
    flash(req, 'Can\'t reactivate this account: another active account now uses its email. Change one of the emails first (Edit details).', 'bad');
    return res.redirect('/admin/users');
  }
  // Deactivated or role changed: sign them out everywhere, so the change
  // can't be dodged by an already-open session.
  if (!active || role !== before.role) await accounts.endSessions(id);
  await audit(req, 'user.update', 'staff_user', id, { before, after: { role, is_active: active } });
  flash(req, 'User updated.');
  res.redirect('/admin/users');
});

// Edit someone's details (fix a typo in a name, username or email).
router.post('/users/:id/details', async (req, res) => {
  const id = Number(req.params.id);
  const before = Number.isInteger(id) ? await db.one('SELECT user_id, username, full_name, email, job_title, base_location FROM staff_users WHERE user_id = $1', [id]) : null;
  if (!before) { flash(req, 'That user no longer exists.', 'bad'); return res.redirect('/admin/users'); }
  const b = req.body;
  const after = {
    username: String(b.username || '').trim().toLowerCase(),
    full_name: String(b.full_name || '').trim().slice(0, 100),
    email: String(b.email || '').trim().toLowerCase().slice(0, 255),
    job_title: String(b.job_title || '').trim().slice(0, 100) || null,
    base_location: String(b.base_location || '').trim().slice(0, 100) || null,
  };
  if (!/^[a-z0-9._-]{3,50}$/.test(after.username) || !after.full_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(after.email)) {
    flash(req, `Not saved: ${before.username} needs a username (3+ letters, numbers, . _ -), a name and a valid email.`, 'bad');
    return res.redirect('/admin/users');
  }
  try {
    await db.query('UPDATE staff_users SET username = $2, full_name = $3, email = $4, job_title = $5, base_location = $6 WHERE user_id = $1',
      [id, after.username, after.full_name, after.email, after.job_title, after.base_location]);
  } catch (err) {
    if (err.code !== '23505') throw err;
    flash(req, /email/.test(err.constraint || '') ? 'Not saved: an active account already uses that email.' : 'Not saved: that username is already taken.', 'bad');
    return res.redirect('/admin/users');
  }
  // A new username means signing in differently: end their open sessions.
  if (after.username !== before.username) await accounts.endSessions(id);
  await audit(req, 'user.edit', 'staff_user', id, { before, after });
  flash(req, `Saved ${after.full_name}'s details.${after.username !== before.username ? ` They now sign in as “${after.username}”.` : ''}`);
  res.redirect('/admin/users');
});

// Delete an account for good. Only for mistakes: accounts that have NEVER
// signed in. If the account is linked to anything (an entry, a note, the
// audit log...), the database refuses and we say "deactivate it instead",
// so no history ever points at nobody.
router.post('/users/:id/delete', async (req, res) => {
  const id = Number(req.params.id);
  const u = Number.isInteger(id) ? await db.one('SELECT user_id, username, full_name, email, last_login_at FROM staff_users WHERE user_id = $1', [id]) : null;
  if (!u) { flash(req, 'That user no longer exists.', 'bad'); return res.redirect('/admin/users'); }
  if (id === req.session.user.user_id) { flash(req, 'You can\'t delete your own account.', 'bad'); return res.redirect('/admin/users'); }
  if (u.last_login_at) { flash(req, `${u.full_name} has signed in before, so the account can't be deleted. Untick Active to deactivate it instead.`, 'bad'); return res.redirect('/admin/users'); }
  if (req.body.confirm_delete !== 'yes') { flash(req, 'Tick the box to confirm, then press Delete. Nothing was changed.', 'bad'); return res.redirect('/admin/users'); }
  try {
    await db.tx(async c => {
      await c.query(`DELETE FROM "session" WHERE sess->'user'->>'user_id' = $1`, [String(id)]);
      await c.query('DELETE FROM staff_users WHERE user_id = $1', [id]);
    });
  } catch (err) {
    if (err.code !== '23503') throw err;     // foreign key: something still points at this account
    flash(req, `${u.full_name}'s account is linked to records, so it can't be deleted. Untick Active to deactivate it instead.`, 'bad');
    return res.redirect('/admin/users');
  }
  await audit(req, 'user.delete', 'staff_user', id, { username: u.username, full_name: u.full_name, email: u.email });
  flash(req, `Deleted the account “${u.username}”.`);
  res.redirect('/admin/users');
});

// Two kinds of reset (both give a temporary password and sign them out everywhere):
//   "Reset password"                   keeps their authenticator app
//   "Reset password + authenticator"   for a lost phone: they scan a new QR code at sign-in
router.post('/users/:id/reset', async (req, res) => {
  const id = Number(req.params.id);
  const u = Number.isInteger(id) ? await db.one('SELECT username, full_name, is_active FROM staff_users WHERE user_id = $1', [id]) : null;
  if (!u) { flash(req, 'That user no longer exists.', 'bad'); return res.redirect('/admin/users'); }
  if (!u.is_active) { flash(req, `${u.full_name}'s account is turned off. Tick Active and Save first, then reset.`, 'bad'); return res.redirect('/admin/users'); }
  if (req.body.confirm_reset !== 'yes') { flash(req, 'Press the confirm button to reset. Nothing was changed.', 'bad'); return res.redirect('/admin/users'); }
  if (id === req.session.user.user_id) {
    flash(req, 'To change your own password, use “Change password” in the menu. Lost your own authenticator? Ask another admin to reset you.', 'bad');
    return res.redirect('/admin/users');
  }
  const pw = accounts.tempPassword();
  const newApp = req.body.mfa === 'yes';
  await db.query(`UPDATE staff_users SET password_hash = $2, must_change_password = TRUE, temp_password_expires_at = $3
      ${newApp ? ', mfa_secret = NULL, mfa_last_step = NULL' : ''} WHERE user_id = $1`,
    [id, await bcrypt.hash(pw, 10), tempExpiry()]);
  await accounts.endSessions(id);
  await audit(req, newApp ? 'user.reset_password_mfa' : 'user.reset_password', 'staff_user', id);
  req.session.reveal = { username: u.username, password: pw, newApp, at: Date.now() };
  res.redirect('/admin/users');
});

router.get('/audit', async (req, res) => {
  const params = [];
  const where = [];
  if (req.query.action) { params.push(req.query.action + '%'); where.push(`a.action LIKE $${params.length}`); }
  if (req.query.user) { params.push(Number(req.query.user)); where.push(`a.user_id = $${params.length}`); }
  const rows = await db.many(`SELECT a.*, u.full_name FROM audit_log a LEFT JOIN staff_users u ON u.user_id = a.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.created_at DESC LIMIT 200`, params);
  const users = await db.many('SELECT user_id, full_name FROM staff_users ORDER BY full_name');
  const actions = ['auth', 'entry', 'inquiry', 'crm.export', 'content', 'consent', 'import', 'user', 'ai_update', 'metric', 'project', 'pillar', 'inquiry_email'];
  res.render('admin/audit', { title: 'Staff activity', rows, users, actions, q: req.query });
});

module.exports = router;
