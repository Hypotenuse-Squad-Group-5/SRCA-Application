// Account-security helpers shared by the sign-in routes, the Users page and
// the reset-login script. Added in update 8 after the security review.
//
// How sign-in works now:
//   1. An admin creates or resets an account. The admin is shown ONLY a
//      temporary password (random, expires after TEMP_PASSWORD_HOURS).
//   2. At first sign-in the person chooses their own password and scans a QR
//      code into their authenticator app, then types one code to prove it
//      worked. From then on the admin knows neither.
//   3. Every sign-in after that: password, then the 6-digit code.
const crypto = require('crypto');
const QRCode = require('qrcode');
const db = require('./db');

const TEMP_PASSWORD_HOURS = 72;
const MIN_PASSWORD = 10;

// The demo accounts in db/02_seed.sql share this published password and MFA
// key. They're fine on a laptop. On the live site (NODE_ENV=production) they
// are refused, because anyone who has read the README could sign in.
// Emergency override (e.g. locked out right after deploying): set the
// environment property ALLOW_DEMO_LOGINS=yes, reset the accounts in
// Admin -> Users, then REMOVE the property again.
const DEMO_MFA_SECRET = 'JBSWY3DPEHPK3PXP';
const DEMO_PASSWORD = 'Intex2026!';
const isProd = () => process.env.NODE_ENV === 'production';
const demoAllowed = () => !isProd() || process.env.ALLOW_DEMO_LOGINS === 'yes';
const usesDemoSignIn = (user, typedPassword) =>
  user.mfa_secret === DEMO_MFA_SECRET || typedPassword === DEMO_PASSWORD;

// 12 random characters people can read aloud (no 0/O, 1/l/I): ~70 bits.
const READABLE = 'abcdefghijkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789';
function tempPassword() {
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (const b of bytes) out += READABLE[b % READABLE.length];
  return out.slice(0, 4) + '-' + out.slice(4, 8) + '-' + out.slice(8);
}

// Returns a sentence explaining what's wrong, or null if the password is OK.
function passwordProblem(pw, { username, oldPassword } = {}) {
  pw = String(pw || '');
  if (pw.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters. A short sentence is easy to remember.`;
  if (pw.length > 200) return 'That password is too long (200 characters at most).';
  if (username && pw.toLowerCase().includes(String(username).toLowerCase())) return "Don't include your username in your password.";
  if (pw === DEMO_PASSWORD || /^(password|srandc|solomon)/i.test(pw)) return 'That password is too easy to guess. Try a short sentence.';
  if (oldPassword && pw === oldPassword) return 'Choose a password different from your temporary one.';
  return null;
}

// What the authenticator app needs: a link (tap to add on the same phone)
// and a QR code (scan with another phone). The secret never leaves this
// sign-in screen and is saved only after the person proves it works.
function otpauthUrl(secret, username) {
  const label = encodeURIComponent('SR&C:' + username);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('SR&C')}&algorithm=SHA1&digits=6&period=30`;
}
async function qrSvg(secret, username) {
  return QRCode.toString(otpauthUrl(secret, username), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#14294b', light: '#ffffff' } });
}
// "ABCD EFGH ..." is much easier to type than one 32-letter block.
const groupKey = secret => String(secret).replace(/(.{4})/g, '$1 ').trim();

// Sign someone out everywhere (optionally keeping the session they're using now).
async function endSessions(userId, exceptSid = null) {
  await db.query(`DELETE FROM "session" WHERE sess->'user'->>'user_id' = $1 ${exceptSid ? 'AND sid <> $2' : ''}`,
    exceptSid ? [String(userId), exceptSid] : [String(userId)]);
}

// On the live site, say loudly at start-up if demo accounts are still active.
async function warnAboutDemoAccounts() {
  if (!isProd()) return;
  try {
    const rows = await db.many('SELECT username FROM staff_users WHERE is_active AND mfa_secret = $1', [DEMO_MFA_SECRET]);
    if (rows.length) {
      console.error(`SECURITY: ${rows.length} active account(s) still use the published demo sign-in: ${rows.map(r => r.username).join(', ')}.`
        + (demoAllowed() ? ' ALLOW_DEMO_LOGINS=yes is set, so they CAN sign in. Reset them in Admin -> Users, then remove that property.'
                         : ' They are blocked from signing in. Reset them in Admin -> Users (see DEPLOYMENT.md step 10).'));
    }
  } catch (err) { /* the database may not be ready yet; the login check still applies */ }
}

module.exports = {
  TEMP_PASSWORD_HOURS, MIN_PASSWORD, DEMO_MFA_SECRET, DEMO_PASSWORD,
  demoAllowed, usesDemoSignIn, tempPassword, passwordProblem, otpauthUrl, qrSvg, groupKey,
  endSessions, warnAboutDemoAccounts,
};
