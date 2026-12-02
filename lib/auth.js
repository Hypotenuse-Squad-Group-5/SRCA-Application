// Role-based access. Roles (spec decision 2):
//   admin  – everything, incl. CSV export and user management
//   editor – edit + publish content, work inquiries and field entries
//   viewer – read only
//   field  – field app only
const db = require('./db');

const STAFF_ROLES = ['admin', 'editor', 'viewer'];
// How long a sign-in lasts. "Idle" resets with every request (rolling cookie).
const STAFF_IDLE_MS = 8 * 60 * 60 * 1000;            // office: 8 hours without using it
const FIELD_IDLE_MS = 30 * 24 * 60 * 60 * 1000;      // field: 30 days without signal is fine...
const FIELD_MAX_MS = 60 * 24 * 60 * 60 * 1000;       // ...but sign in again at least every 60 days

// The local-only MFA shortcut (MFA_DEV_BYPASS_CODE) works ONLY when this is a
// laptop: not production AND the database is on this machine. A forgotten
// NODE_ENV on a real server therefore can't switch it on.
function devBypassAllowed() {
  const host = String(process.env.DB_HOST || 'localhost').toLowerCase();
  return process.env.NODE_ENV !== 'production' && !!process.env.MFA_DEV_BYPASS_CODE
    && ['localhost', '127.0.0.1', '::1', ''].includes(host);
}

// Runs on EVERY request (app.js). The session only remembers WHO you are; your
// role and whether your account is still active are read fresh from the
// database each time. So an admin changing someone's role, deactivating them
// or resetting their password takes effect on their very next click.
async function refreshUser(req, res, next) {
  const s = req.session?.user;
  if (!s) return next();
  try {
    const row = await db.one('SELECT role, is_active, full_name, base_location FROM staff_users WHERE user_id = $1', [s.user_id]);
    const tooOld = s.role === 'field' && req.session.loginAt && Date.now() - req.session.loginAt > FIELD_MAX_MS;
    if (!row || !row.is_active || tooOld) {
      delete req.session.user;
      delete req.session.csrf;
      return next();
    }
    s.role = row.role;
    s.full_name = row.full_name;
    s.base_location = row.base_location;
    next();
  } catch (err) { next(err); }
}

function requireLogin(req, res, next) {
  if (req.session.user) return next();
  // API calls get a 401 instead of a redirect so the field app can show
  // "Sign in to upload" without losing anything saved on the phone.
  if (req.originalUrl.startsWith('/api/')) return res.status(401).json({ error: 'signed_out' });
  // Field app pages send people to the field login, which lives INSIDE the
  // installed app (/field/...), so Android never drops them into a browser bar.
  if (req.originalUrl.startsWith('/field')) return res.redirect('/field/login');
  req.session.returnTo = req.originalUrl;
  return res.redirect('/login');
}

// requireRole('admin','editor') -> only those roles may continue.
function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.session.user;
    if (!user) return requireLogin(req, res, next);
    if (roles.includes(user.role)) return next();
    if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'forbidden' });
    // Field staff who wander into /admin land back in their app.
    if (user.role === 'field') return res.redirect('/field');
    return res.status(403).render('admin/forbidden', { title: 'Not allowed' });
  };
}

const can = {
  edit: u => ['admin', 'editor'].includes(u?.role),     // change inquiries, entries, content
  publish: u => ['admin', 'editor'].includes(u?.role),
  admin: u => u?.role === 'admin',                       // export, users, audit, import
};

module.exports = { requireLogin, requireRole, refreshUser, can, devBypassAllowed, STAFF_ROLES, STAFF_IDLE_MS, FIELD_IDLE_MS, FIELD_MAX_MS };
