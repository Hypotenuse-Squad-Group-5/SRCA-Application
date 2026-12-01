// CSRF protection for signed-in staff: every form that changes data
// carries a hidden _csrf token that must match the one in the session.
// (The public inquiry form has no logged-in state to hijack, so it relies
// on rate limiting + a honeypot field instead.)
const crypto = require('crypto');

function ensureToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}

// Puts the token where views can use it: <%= csrfToken %>
function provide(req, res, next) {
  if (req.session.user) res.locals.csrfToken = ensureToken(req);
  next();
}

// Sign-in forms are exempt: on a shared phone the previous worker's session
// may still be alive (they signed out with no signal), and signing in
// replaces that session anyway (session.regenerate in routes/auth.js).
const LOGIN_PATHS = ['/login', '/login/mfa', '/field/login', '/field/login/mfa'];

function check(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.session.user) return next();
  if (LOGIN_PATHS.includes(req.path)) return next();
  const sent = req.body?._csrf || req.get('x-csrf-token');
  if (sent && req.session.csrf && sent === req.session.csrf) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'bad_csrf' });
  return res.status(403).send('Your form expired. Go back, refresh the page and try again.');
}

// Global version: skips multipart bodies (multer hasn't parsed them yet);
// those routes call `check` themselves after multer runs.
function checkUnlessMultipart(req, res, next) {
  if (req.is('multipart/form-data')) return next();
  return check(req, res, next);
}

module.exports = { provide, check, checkUnlessMultipart, ensureToken };
