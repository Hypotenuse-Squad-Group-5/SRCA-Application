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
const { can } = require('./lib/auth');
const { startOverdueReminderSchedule } = require('./lib/overdueInquiryReminders');

const app = express();
const isProd = process.env.NODE_ENV === 'production';

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
// Beanstalk puts a load balancer in front of the app; trust its
// X-Forwarded-* headers so req.ip, req.secure and secure cookies work.
app.set('trust proxy', 1);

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
      scriptSrc: ["'self'", 'https://unpkg.com'],
      styleSrc: ["'self'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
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

app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(express.json({ limit: '1mb' }));
// Express 5 leaves req.body undefined when a POST has no body at all (bots,
// broken clients). Give every request at least {} so form handlers never crash.
app.use((req, res, next) => { if (req.body === undefined) req.body = {}; next(); });
app.use(express.static(path.join(__dirname, 'public'), { maxAge: isProd ? '7d' : 0 }));
app.get('/health', (req, res) => res.send('ok'));   // Beanstalk health check

// Sessions are stored in Postgres so every Beanstalk instance shares them.
app.use(session({
  store: new PgSession({ pool: db.pool, tableName: 'session' }),
  name: 'srandc.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  rolling: true,   // each request extends the session (field phones stay signed in)
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProd, maxAge: 8 * 60 * 60 * 1000 },
}));

// Tiny cookie reader for our own preference cookies (low-data mode).
function readCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]));
}

// Things every view can use.
app.use((req, res, next) => {
  const cookies = readCookies(req);
  res.locals.user = req.session.user || null;
  res.locals.lowData = cookies.lowdata === '1';   // COOKIE: low-data mode (IS 403 cookie requirement)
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
  console.error(err);
  if (req.originalUrl.startsWith('/api/')) return res.status(500).json({ error: 'server_error' });
  res.status(500).render('public/error', { title: 'Something went wrong', message: 'Please try again in a moment.' });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`SR&C running on http://localhost:${port}`));
startOverdueReminderSchedule();
