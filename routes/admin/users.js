// C9 — Users & roles, and the audit log. Admins only.
const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../../lib/db');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const totp = require('../../lib/totp');
const { requireRole } = require('../../lib/auth');

const router = express.Router();
router.use(['/users', '/audit'], requireRole('admin'));
const ROLES = ['admin', 'editor', 'viewer', 'field'];
// Temporary passwords are random and shown ONCE; the admin passes them on.
const tempPassword = () => 'SRandC-' + crypto.randomBytes(4).toString('hex');

router.get('/users', async (req, res) => {
  const users = await db.many('SELECT user_id, username, full_name, email, job_title, base_location, role, is_active, last_login_at, (mfa_secret IS NOT NULL) AS has_mfa FROM staff_users ORDER BY is_active DESC, role, full_name');
  res.render('admin/users', { title: 'Users & roles', users, ROLES, reveal: req.session.reveal || null });
  delete req.session.reveal;
});

router.post('/users', async (req, res) => {
  const b = req.body;
  const username = String(b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,50}$/.test(username) || !b.full_name || !b.email || !ROLES.includes(b.role)) {
    flash(req, 'Fill in username (3+ letters/numbers), name, email and role.', 'bad');
    return res.redirect('/admin/users');
  }
  const pw = tempPassword();
  const secret = totp.generateSecret();
  try {
    const u = await db.one(`INSERT INTO staff_users (username, full_name, email, job_title, base_location, password_hash, role, mfa_secret)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING user_id`,
      [username, b.full_name.slice(0, 100), b.email.toLowerCase().slice(0, 255), b.job_title || null, b.base_location || null, await bcrypt.hash(pw, 10), b.role, secret]);
    await audit(req, 'user.create', 'staff_user', u.user_id, { username, role: b.role });
    req.session.reveal = { username, password: pw, secret };
  } catch (err) {
    flash(req, err.code === '23505' ? 'That username or email is already used.' : 'Could not add user.', 'bad');
  }
  res.redirect('/admin/users');
});

router.post('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const before = await db.one('SELECT role, is_active FROM staff_users WHERE user_id = $1', [id]);
  if (!before) return res.redirect('/admin/users');
  if (id === req.session.user.user_id && (req.body.role !== 'admin' || req.body.is_active !== 'on')) {
    flash(req, "You can't remove your own admin access or deactivate yourself.", 'bad');
    return res.redirect('/admin/users');
  }
  const role = ROLES.includes(req.body.role) ? req.body.role : before.role;
  const active = req.body.is_active === 'on';
  await db.query('UPDATE staff_users SET role = $2, is_active = $3 WHERE user_id = $1', [id, role, active]);
  if (!active) await db.query(`DELETE FROM "session" WHERE sess->'user'->>'user_id' = $1`, [String(id)]);   // sign them out everywhere
  await audit(req, 'user.update', 'staff_user', id, { before, after: { role, is_active: active } });
  flash(req, 'User updated.');
  res.redirect('/admin/users');
});

router.post('/users/:id/reset', async (req, res) => {
  const id = Number(req.params.id);
  const u = await db.one('SELECT username FROM staff_users WHERE user_id = $1', [id]);
  const pw = tempPassword();
  const secret = req.body.mfa === 'yes' ? totp.generateSecret() : null;
  await db.query(`UPDATE staff_users SET password_hash = $2 ${secret ? ', mfa_secret = $3, mfa_last_step = NULL' : ''} WHERE user_id = $1`, secret ? [id, await bcrypt.hash(pw, 10), secret] : [id, await bcrypt.hash(pw, 10)]);
  await audit(req, secret ? 'user.reset_password_mfa' : 'user.reset_password', 'staff_user', id);
  req.session.reveal = { username: u.username, password: pw, secret };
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
  const actions = ['auth', 'entry', 'inquiry', 'crm.export', 'content', 'consent', 'import', 'user', 'ai_update'];
  res.render('admin/audit', { title: 'Audit log', rows, users, actions, q: req.query });
});

module.exports = router;
