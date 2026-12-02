// Give ONE staff account a fresh temporary password, so its owner can sign in
// and set up their own password and authenticator app (QR code).
// Use it when nobody can get into Admin -> Users, e.g. right after loading a
// new database, or if every admin lost their phone.
//
//   npm run reset-login -- admin            (keeps their authenticator app)
//   npm run reset-login -- admin --new-app  (they scan a new QR code too)
//
// It uses the database in your environment (.env locally). To run it against
// RDS, run it from somewhere that can reach the database with the same DB_*
// settings as Beanstalk (see DEPLOYMENT.md step 10). It changes ONE account
// and nothing else, and prints the temporary password once.
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const db = require('../lib/db');
const accounts = require('../lib/accounts');

(async () => {
  const username = String(process.argv[2] || '').trim().toLowerCase();
  const newApp = process.argv.includes('--new-app');
  if (!username || username.startsWith('-')) {
    console.error('Usage: npm run reset-login -- <username> [--new-app]');
    process.exit(1);
  }
  const user = await db.one('SELECT user_id, username, role, is_active, mfa_secret FROM staff_users WHERE lower(username) = $1', [username]);
  if (!user) { console.error(`No account called "${username}".`); process.exit(1); }
  // A demo-key account must scan a new key: the old one is published.
  const replaceApp = newApp || user.mfa_secret === accounts.DEMO_MFA_SECRET;
  const pw = accounts.tempPassword();
  await db.query(`UPDATE staff_users SET password_hash = $2, must_change_password = TRUE, is_active = TRUE,
      temp_password_expires_at = now() + interval '${accounts.TEMP_PASSWORD_HOURS} hours'
      ${replaceApp ? ', mfa_secret = NULL, mfa_last_step = NULL' : ''} WHERE user_id = $1`, [user.user_id, await bcrypt.hash(pw, 10)]);
  await accounts.endSessions(user.user_id);
  await db.query(`INSERT INTO audit_log (user_id, action, entity, entity_id, detail) VALUES (NULL, $1, 'staff_user', $2, $3)`,
    [replaceApp ? 'user.reset_password_mfa' : 'user.reset_password', String(user.user_id), { via: 'reset-login script' }]);
  console.log(`\n${user.username} (${user.role}) can now sign in with this temporary password (works for ${accounts.TEMP_PASSWORD_HOURS} hours):\n\n    ${pw}\n`);
  console.log(replaceApp ? 'They will choose their own password and scan a new QR code into their authenticator app.\n'
                         : 'They will choose their own password; their authenticator app stays the same.\n');
  await db.pool.end();
})().catch(err => { console.error(err.message); process.exit(1); });
