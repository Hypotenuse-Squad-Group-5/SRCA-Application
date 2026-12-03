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
const LOGIN_PATHS = ['/login', '/login/mfa', '/login/setup', '/field/login', '/field/login/mfa', '/field/login/setup'];

// Constant-time compare, so the time taken doesn't hint at how much matched.
function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function check(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.session.user) return next();
  if (LOGIN_PATHS.includes(req.path)) return next();
  const sent = req.body?._csrf || req.get('x-csrf-token');
  if (sent && req.session.csrf && same(sent, req.session.csrf)) return next();
  if (req.originalUrl.startsWith('/api/')) return res.status(403).json({ error: 'bad_csrf' });
  return res.status(403).send('Your form expired. Go back, refresh the page and try again.');
}

// Global version. Multipart (file upload) bodies aren't parsed yet at this
// point, so the token is checked later by the route itself, after multer runs.
// That exception applies ONLY to the two upload routes below. Any other
// request sent as multipart is checked here (its body is empty, so the token
// must come in the x-csrf-token header) and is refused without one.
const MULTIPART_ROUTES = [
  { method: 'PUT', path: /^\/api\/field\/photos\/[0-9a-f-]{36}$/i },   // field photos (routes/fieldApi.js)
  { method: 'POST', path: /^\/admin\/import\/upload$/ },                 // spreadsheet import (routes/admin/importer.js)
  { method: 'POST', path: /^\/admin\/content\/photos$/ },               // content photo upload (routes/admin/contentPhotos.js)
];
function checkUnlessMultipart(req, res, next) {
  if (req.is('multipart/form-data') && MULTIPART_ROUTES.some(r => r.method === req.method && r.path.test(req.path))) return next();
  return check(req, res, next);
}

module.exports = { provide, check, checkUnlessMultipart, ensureToken };
