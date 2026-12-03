// =====================================================================
// SR&C — Solomon Rise & Care  ·  Node + Express + EJS + PostgreSQL
// Entry point. Run locally with `npm run dev`; Beanstalk runs `npm start`.
// =====================================================================
require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const compression = require('compression');

const db = require('./lib/db');
const csrf = require('./lib/csrf');
const fmt = require('./lib/format');
const { can, refreshUser } = require('./lib/auth');
const { warnAboutDemoAccounts } = require('./lib/accounts');
const { startOverdueReminderSchedule } = require('./lib/overdueInquiryReminders');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
// Who is the visitor? On AWS each request passes through the load balancer
// and nginx before reaching Node, and each adds the address it saw to the
// X-Forwarded-For header. We trust ONLY those private/internal hops, so
// req.ip is the real visitor (used for sign-in rate limits and the audit log)
// whether or not there's a load balancer, and a visitor can't fake it by
// sending their own X-Forwarded-For. On a laptop nothing is in front, so we
// trust nothing (set TRUST_PROXY to override, e.g. "2").
app.set('trust proxy', process.env.TRUST_PROXY
  ? (/^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY)
  : (isProd ? 'loopback, linklocal, uniquelocal' : false));

// HTTP -> HTTPS (the load balancer also does this; belt and braces).
app.use((req, res, next) => {
  if (isProd && req.get('x-forwarded-proto') === 'http') return res.redirect(301, `https://${req.get('host')}${req.originalUrl}`);
  next();
});

// Security headers. The Content-Security-Policy only allows our own
// scripts, which is why every page script lives in /public/js (no inline JS).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // Only the exact Leaflet version we load (not all of unpkg.com, which
      // would allow any npm package's JavaScript).
      scriptSrc: ["'self'", 'https://unpkg.com/leaflet@1.9.4/'],
      styleSrc: ["'self'", 'https://unpkg.com/leaflet@1.9.4/'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://server.arcgisonline.com'],
      connectSrc: ["'self'"],
      workerSrc: ["'self'"],
      upgradeInsecureRequests: isProd ? [] : null,
    },
  },
}));

// gzip: text (HTML/CSS/JS/JSON) gets ~70% smaller on the wire — a big deal
// on expensive Solomon Islands data. Photos are already compressed, and
// the middleware skips them automatically.
app.use(compression());

// Bounded donor reports can exceed 200 KB after URL encoding. Other forms
// retain their smaller limit; the donor route enforces a 60,000-character cap.
app.use('/admin/ai-update', express.urlencoded({ extended: false, limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '1mb' }));
// Express 5 leaves req.body undefined when a POST has no body at all (bots,
// broken clients). Give every request at least {} so form handlers never crash.
app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); });
app.use(express.static(path.join(__dirname, 'public'), { maxAge: isProd ? '7d' : 0 }));
// Photos uploaded in Admin → Content: same addresses as built-in photos (update 15).
const contentPhotos = require('./lib/contentPhotos');
app.use(contentPhotos.keepFresh);
app.get(/^\/img\/photos\/up-\d+-(480|960|1600)\.jpg$/, (req, res, next) => contentPhotos.serve(req, res, next).catch(next));
app.get('/health', (req, res) => res.send('ok'));   // Beanstalk health check

// The key that signs session cookies. On the live site it MUST come from
// SESSION_SECRET (Secrets Manager). If it's missing we don't fall back to a
// guessable value: we make a random one and say so loudly. (Sign-ins then end
// whenever the server restarts, which makes the missing setting obvious.)
let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  if (isProd) {
    console.error('SECURITY: SESSION_SECRET is not set. Using a random key until it is (everyone is signed out on each restart). See DEPLOYMENT.md step 4.');
    sessionSecret = require('crypto').randomBytes(32).toString('hex');
  } else sessionSecret = 'dev-only-change-me';
}

// Sessions are stored in Postgres so every Beanstalk instance shares them.
app.use(session({
  store: new PgSession({ pool: db.pool, tableName: 'session' }),
  name: 'srandc.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: true,   // each request extends the session (field phones stay signed in)
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 8 * 60 * 60 * 1000 },
}));

// Tiny cookie reader for our own preference cookies (low-data mode).
function readCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]));
}

// Re-read the signed-in person's role and active status (lib/auth.js).
app.use(refreshUser);

// Things every view can use.
app.use((req, res, next) => {
  const cookies = readCookies(req);
  res.locals.user = req.session.user || null;
  // COOKIE: low-data mode (IS 403 cookie requirement). With no choice saved
  // yet, a phone in data-saver mode (it sends "Save-Data: on") gets it on.
  res.locals.lowDataChosen = cookies.lowdata === '1' || cookies.lowdata === '0';
  res.locals.lowData = cookies.lowdata === '1' || (!res.locals.lowDataChosen && /^on$/i.test(req.get('save-data') || ''));
  res.locals.path = req.path;
  res.locals.can = can;
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  Object.assign(res.locals, fmt);
  next();
});
app.use(csrf.provide);
app.use(csrf.checkUnlessMultipart);

app.use('/', require('./routes/auth'));
app.use('/api/impact-map', require('./routes/impactMapApi'));
app.use('/', require('./routes/public'));
app.use('/field', require('./routes/field'));
app.use('/api/field', require('./routes/fieldApi'));
app.use('/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).render('public/error', { title: 'Page not found', message: 'We couldn\'t find that page.' }));
app.use((err, req, res, next) => {
  // A record number that isn't a number (/admin/entries/abc) or is far too big
  // is just a page that doesn't exist, not a server error.
  if (req.method === 'GET' && (err.code === '22P02' || err.code === '22003')) {
    if (req.originalUrl.startsWith('/api/')) return res.status(404).json({ error: 'not_found' });
    return res.status(404).render('public/error', { title: 'Page not found', message: 'We couldn\'t find that page.' });
  }
  console.error(err);
  if (req.originalUrl.startsWith('/api/')) return res.status(500).json({ error: 'server_error' });
  res.status(500).render('public/error', { title: 'Something went wrong', message: 'Please try again in a moment.' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`SR&C running on http://localhost:${port}`));
startOverdueReminderSchedule();
warnAboutDemoAccounts();
