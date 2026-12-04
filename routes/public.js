// Public site (A1–A8). Serves donors, funders and partners — mostly US,
// desktop and phone. Decisions this file enforces:
//  - No donations / payments / donor accounts anywhere (decision 1).
//    Every "support us" path ends at the inquiry form (A8).
//  - Results come ONLY from approved field entries, with an as-of date (decision 4).
//  - Withdrawn or unconsented photos/stories never appear.
const express = require('express');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const db = require('../lib/db');
const ai = require('../lib/ai');
const aiPrivacy = require('../lib/aiPrivacy');
const map = require('../lib/map');
const fx = require('../lib/fx');
const photoStore = require('../lib/photoStore');
const mailer = require('../lib/mailer');
const inquiryEmails = require('../lib/inquiryEmails');
const { getPublished, people, helpers: contentHelpers } = require('../lib/content');
const fmt = require('../lib/format');
const { GIVING_RANGES, COUNTRIES, US_STATES, LABELS } = fmt;
const { PHOTOS, PILLAR_PHOTO, HOME_OPENING_PHOTO, PAGE_PHOTO, PILLAR_GALLERY, BUSINESS_PHOTO } = require('../lib/photos');

const router = express.Router();

// ---- shared bits for every public page ------------------------------
const isStaff = req => ['admin', 'editor', 'viewer'].includes(req.session.user?.role);

router.use(async (req, res, next) => {
  if (req.path.startsWith('/media/')) return next();
  res.locals.webFont = true;
  res.locals.aiPrivacyPolicy = aiPrivacy.policyBody;
  res.locals.contentHelpers = contentHelpers;
  res.locals.PHOTOS = PHOTOS;
  res.locals.PILLAR_PHOTO = PILLAR_PHOTO;
  res.locals.HOME_OPENING_PHOTO = HOME_OPENING_PHOTO;
  res.locals.PAGE_PHOTO = PAGE_PHOTO;
  // Staff can preview an unpublished draft through the real page.
  res.locals.previewId = isStaff(req) && /^\d+$/.test(req.query.preview || '') ? Number(req.query.preview) : null;
  const [contact, about, site] = await Promise.all([getPublished('contact'), getPublished('about'), getPublished('site', res.locals.previewId)]);
  res.locals.site = site;   // shared wording: footer, "Who we help"
  const contactPeople = people(contact.people);
  const placeholderContacts = !contactPeople.some(p => p.tel || p.email);
  if (placeholderContacts) contactPeople.push({
    name: 'SR&C Contact Team', role: 'Temporary sample contact details',
    phone: '+677 000 0000', tel: '+6770000000', email: 'contact@example.org',
  });
  res.locals.footer = { people: contactPeople, placeholderContacts, office: contact.office, legal: about.legal_status, replyDays: contact.reply_days || 5 };
  res.locals.hiddenContentKeys = isStaff(req) ? [] : (await db.many('SELECT item_key FROM content_items WHERE hidden_at IS NOT NULL')).map(row => row.item_key);
  // Hidden content stays in the CMS and history but is not served to public visitors.
  if (!isStaff(req)) {
    const p = req.path;
    let key = p === '/' ? 'home' : ({
      '/about': 'about', '/our-work': 'our-work', '/our-businesses': 'our-businesses',
      '/impact-map': 'impact-map', '/accountability': 'accountability', '/get-involved': 'get-involved',
      '/contact': 'contact', '/privacy': 'privacy', '/privacy/remove': 'privacy-remove',
      '/accessibility': 'accessibility', '/report-issue': 'report-issue'
    })[p];
    if (!key && /^\/our-work\/[^/]+$/.test(p)) key = 'pillar:' + p.split('/')[2];
    if (!key && /^\/our-businesses\/\d+$/.test(p)) key = 'business:' + p.split('/')[2];
    if (key) {
      const hidden = await db.one('SELECT hidden_at FROM content_items WHERE item_key=$1', [key]);
      if (hidden && hidden.hidden_at) return res.status(404).render('public/error', { title: 'Not found', message: 'This page is not currently available.' });
    }
  }
  next();
});

const pillarsQ = () => db.many('SELECT * FROM pillars WHERE is_active ORDER BY sort_order');
const resultsQ = () => db.many('SELECT * FROM public_results ORDER BY sort_order');
// Each pillar's editable content (photos for tiles and rows), by slug.
async function pillarCopy(pillars, previewKey = null, previewId = null) {
  const out = {};
  for (const p of pillars) out[p.slug] = await getPublished(`pillar:${p.slug}`, previewKey === p.slug ? previewId : null);
  return out;
}
const photoOr = (name, fallback) => (PHOTOS[name] ? name : (PHOTOS[fallback] ? fallback : null));

// Approved, consented, not-withdrawn photos only.
// A photo is public only if its entry is approved, it isn't withdrawn, AND it
// was already there when the entry was approved (security review H1: a photo
// added later never skips review). Use with photos "ph" joined to entries "e".
const PUBLIC_PHOTO = `ph.withdrawn_at IS NULL AND e.review_status = 'approved' AND e.withdrawn_at IS NULL AND (e.reviewed_at IS NULL OR ph.created_at <= e.reviewed_at)`;
async function featuredStory(pillarId = null) {
  return db.one(`
    SELECT e.entry_id, e.story_text, e.entry_date, p.name AS project_name, p.place_name, pl.name AS pillar_name,
      (SELECT ph.photo_id FROM photos ph WHERE ph.entry_id = e.entry_id AND ${PUBLIC_PHOTO} ORDER BY ph.photo_id LIMIT 1) AS photo_id
    FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
    WHERE e.entry_type = 'story' AND e.review_status = 'approved' AND e.withdrawn_at IS NULL AND e.story_consent_confirmed = TRUE AND e.story_withdrawn_at IS NULL
      AND EXISTS (SELECT 1 FROM consent_people c WHERE c.entry_id = e.entry_id AND c.photo_id IS NULL)
      AND NOT EXISTS (SELECT 1 FROM consent_people c WHERE c.entry_id = e.entry_id AND c.photo_id IS NULL
                      AND c.is_child = TRUE AND NULLIF(trim(c.guardian_name), '') IS NULL)
      ${pillarId ? 'AND p.pillar_id = $1' : ''}
    ORDER BY e.entry_date DESC LIMIT 1`, pillarId ? [pillarId] : []);
}

// Map pins: every active project/business with its latest APPROVED entry.
async function mapPins() {
  const projects = await db.many(`
    SELECT p.project_id AS id, p.name AS label, p.kind, p.summary, p.place_name, p.latitude::float AS lat, p.longitude::float AS lng,
           pl.slug AS pillar_slug, pl.short_name AS pillar_name,
           le.entry_date AS latest_date, le.entry_type AS latest_type, le.people_served AS latest_people, le.employees AS latest_employees,
           le.photo_id
    FROM projects p JOIN pillars pl ON pl.pillar_id = p.pillar_id
    LEFT JOIN LATERAL (
      -- No field notes here: notes are written for the office and can hold
      -- personal details, so they never reach the public site (review M4).
      SELECT e.entry_date, e.entry_type, e.people_served, e.employees,
        (SELECT ph.photo_id FROM photos ph WHERE ph.entry_id = e.entry_id AND ${PUBLIC_PHOTO} ORDER BY ph.photo_id LIMIT 1) AS photo_id
      FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL
      ORDER BY e.entry_date DESC, e.entry_id DESC LIMIT 1) le ON TRUE
    WHERE p.is_active AND pl.is_active AND le.entry_date IS NOT NULL ORDER BY pl.sort_order, p.name`);
  return map.pinsFrom(projects);
}

// ---- A1 Home ---------------------------------------------------------
// "Our impact" is live: every figure is recounted from approved field
// reports on each visit, with what changed in the last 30 days and the most
// recent approved reports underneath. Nothing here is typed into a page.
async function impactQ() {
  const [recent, totals, latest] = await Promise.all([
    // Per pillar: how much the headline figure grew in the last 30 days.
    db.many(`
      SELECT pl.pillar_id,
        COUNT(e.entry_id)::int AS reports_30d,
        COUNT(DISTINCT e.project_id)::int AS projects_30d,
        CASE pl.result_metric WHEN 'people_served' THEN COALESCE(SUM(e.people_served), 0)::int ELSE NULL END AS added_30d
      FROM pillars pl
      JOIN projects p ON p.pillar_id = pl.pillar_id
      LEFT JOIN field_entries e ON e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL
        AND e.entry_date >= CURRENT_DATE - 30
      WHERE pl.is_active GROUP BY pl.pillar_id`),
    db.one(`
      SELECT COUNT(*)::int AS reports,
        COUNT(DISTINCT e.project_id)::int AS projects,
        COUNT(DISTINCT p.place_name)::int AS places,
        MAX(COALESCE(e.reviewed_at::date, e.entry_date)) AS last_approved
      FROM field_entries e JOIN projects p ON p.project_id = e.project_id
      WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL`),
    // Latest approved reports: project, place and the numbers only — never
    // names or free-text notes (those can hold personal details).
    db.many(`
      SELECT e.entry_id, e.entry_date, e.entry_type, e.people_served, e.employees,
             p.project_id, p.name AS project_name, p.place_name, pl.slug AS pillar_slug, pl.short_name AS pillar_name
      FROM field_entries e JOIN projects p ON p.project_id = e.project_id JOIN pillars pl ON pl.pillar_id = p.pillar_id
      WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL AND pl.is_active
      ORDER BY e.entry_date DESC, e.entry_id DESC LIMIT 4`),
  ]);
  return { recent: Object.fromEntries(recent.map(r => [r.pillar_id, r])), totals, latest };
}

router.get('/', async (req, res) => {
  const [home, pillars, results, story, pins, impact] = await Promise.all([
    getPublished('home', res.locals.previewId), pillarsQ(), resultsQ(), featuredStory(), mapPins(), impactQ(),
  ]);
  const copy = await pillarCopy(pillars);
  res.render('public/home', { title: null, home, pillars, results, story, map, pins, impact, copy });
});

// ---- A2 Our Work (one template per pillar) ---------------------------
router.get('/our-work', async (req, res) => {
  const pillars = await pillarsQ();
  res.render('public/our-work-index', { title: 'Our Work', pillars, results: await resultsQ(), copy: await pillarCopy(pillars),
    page: await getPublished('our-work', res.locals.previewId) });
});
router.get('/our-work/:slug', async (req, res, next) => {
  const pillar = await db.one('SELECT * FROM pillars WHERE slug = $1 AND is_active', [req.params.slug]);
  if (!pillar) return next();
  const [page, result, projects, story, photos, pillars] = await Promise.all([
    getPublished(`pillar:${pillar.slug}`, res.locals.previewId),
    db.one('SELECT * FROM public_results WHERE pillar_id = $1', [pillar.pillar_id]),
    db.many(`SELECT p.*, (SELECT SUM(people_served) FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL AND e.entry_type = 'people_served')::int AS served
             FROM projects p WHERE p.pillar_id = $1 AND p.is_active
               AND EXISTS (SELECT 1 FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL)
             ORDER BY p.name`, [pillar.pillar_id]),
    featuredStory(pillar.pillar_id),
    db.many(`SELECT ph.photo_id, p.name AS project_name FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
             WHERE p.pillar_id = $1 AND ${PUBLIC_PHOTO} ORDER BY ph.created_at DESC LIMIT 6`, [pillar.pillar_id]),
    pillarsQ(),
  ]);
  const shared = await getPublished('our-work');
  const copy = await pillarCopy(pillars);
  const gallery = contentHelpers.lines(page.gallery).filter(n => PHOTOS[n]);
  res.render('public/pillar', { title: pillar.name, pillar, page, shared, copy, result, projects, story, photos, pillars, gallery });
});

// ---- A3 Impact Map ---------------------------------------------------
router.get('/impact-map', async (req, res) => {
  const pillars = await pillarsQ();
  const filter = pillars.some(p => p.slug === req.query.pillar) ? req.query.pillar : '';
  const all = await mapPins();
  const pins = filter ? all.filter(p => p.pillar_slug === filter) : all;
  // Low-data visitors get the list first; the map is one tap away.
  const view = req.query.view === 'list' || (res.locals.lowData && req.query.view !== 'map') ? 'list' : 'map';
  res.render('public/impact-map', { title: 'Impact Map', pillars, pins, filter, view, map, page: await getPublished('impact-map', res.locals.previewId) });
});

// ---- A4 Our Businesses -------------------------------------------------
// Each SR&C-owned business: its project row, the latest APPROVED head count,
// and its editable profile (Admin -> Site content -> "Business — ...").
const BUSINESS_SQL = `
  SELECT p.*, (SELECT e.employees FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL AND e.employees IS NOT NULL
               ORDER BY e.entry_date DESC LIMIT 1) AS employees,
         (SELECT MAX(COALESCE(e.reviewed_at::date, e.entry_date)) FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL) AS as_of
  FROM projects p WHERE p.kind = 'business' AND p.is_active`;
async function withProfile(b, previewId) {
  const profile = await getPublished(`business:${b.project_id}`, previewId);
  const photo = PHOTOS[profile.photo] ? profile.photo : (BUSINESS_PHOTO[b.project_id] || null);
  return { ...b, profile, photo, pct: Math.max(0, Math.min(100, Number(profile.progress_pct) || 0)) };
}

router.get('/our-businesses', async (req, res) => {
  const list = await db.many(`${BUSINESS_SQL} ORDER BY p.start_date, p.name`);
  const businesses = [];
  for (const b of list) businesses.push(await withProfile(b, res.locals.previewId));
  const jobs = await db.one(`SELECT * FROM public_results WHERE slug = 'jobs'`);
  res.render('public/businesses', { title: 'Our Businesses', businesses, jobs, page: await getPublished('our-businesses', res.locals.previewId) });
});

// One business's public profile page.
router.get('/our-businesses/:id', async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const row = await db.one(`${BUSINESS_SQL} AND p.project_id = $1`, [Number(req.params.id)]);
  if (!row) return next();
  const [b, reports, photos, others] = await Promise.all([
    withProfile(row, res.locals.previewId),
    // Approved reports: dates and numbers only, never names or notes.
    db.many(`SELECT e.entry_id, e.entry_date, e.entry_type, e.employees, e.people_served, e.hours_worked
             FROM field_entries e WHERE e.project_id = $1 AND e.review_status = 'approved' AND e.withdrawn_at IS NULL
             ORDER BY e.entry_date DESC, e.entry_id DESC LIMIT 5`, [row.project_id]),
    db.many(`SELECT ph.photo_id, p.name AS project_name FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id JOIN projects p ON p.project_id = e.project_id
             WHERE p.project_id = $1 AND ${PUBLIC_PHOTO} ORDER BY ph.created_at DESC LIMIT 6`, [row.project_id]),
    db.many(`SELECT project_id, name, place_name FROM projects WHERE kind = 'business' AND is_active AND project_id <> $1 ORDER BY start_date, name`, [row.project_id]),
  ]);
  for (const o of others) { const w = await withProfile(o, null); o.photo = w.photo; o.focus = w.profile.photo_focus; }
  res.render('public/business', { title: b.name, b, reports, photos, others, shared: await getPublished('our-businesses') });
});

// ---- A5 About ------------------------------------------------------------
router.get('/about', async (req, res) => {
  res.render('public/about', { title: 'About', page: await getPublished('about', res.locals.previewId) });
});

// ---- A6 Accountability (uses the external exchange-rate API) -----------
router.get('/accountability', async (req, res) => {
  const [page, results, rate] = await Promise.all([getPublished('accountability', res.locals.previewId), resultsQ(), fx.getUsdToSbd()]);
  res.render('public/accountability', { title: 'Accountability', page, results, rate });
});

// ---- A7 Get Involved -------------------------------------------------------
router.get('/get-involved', async (req, res) => {
  res.render('public/get-involved', { title: 'Get Involved', page: await getPublished('get-involved', res.locals.previewId) });
});

// ---- A8 Contact & inquiry form -------------------------------------------
const TYPES = Object.keys(LABELS.inquiry_type);
const SUPPORT = Object.keys(LABELS.support_type);
const arr = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
// Form limits (inquiry and removal forms). The same numbers are on the form
// fields (maxlength) so people see the limit before they hit it; the server
// checks again because a browser can be bypassed. They also keep every value
// inside its database column (a too-long value used to cause a server error).
const LIMITS = { full_name: 120, email: 254, phone: 25, organization: 160, org_role: 120, university_program: 160, message: 5000,
  requester_name: 120, where_seen: 300, description: 2000 };
// Phone: digits, spaces, + ( ) - . only, with 6 to 15 digits.
const phoneProblem = p => {
  if (!p) return null;
  if (!/^[+\d\s().-]+$/.test(p)) return 'Use only numbers, spaces and + ( ) - in the phone number.';
  const digits = p.replace(/\D/g, '').length;
  return digits < 6 || digits > 15 ? 'Check the phone number: it should have 6 to 15 digits.' : null;
};
function tooLong(v, e, keys) {
  for (const k of keys) if (v[k] && String(v[k]).length > LIMITS[k]) e[k] = e[k] || `Please keep this under ${LIMITS[k].toLocaleString('en-US')} characters (it has ${String(v[k]).length.toLocaleString('en-US')}).`;
}

router.get('/contact', async (req, res) => {
  const type = TYPES.includes(req.query.type) ? req.query.type : '';
  const from = String(req.query.from || req.get('referer') || '/contact').replace(/^https?:\/\/[^/]+/, '').slice(0, 200);
  res.render('public/contact', {
    title: 'Contact us', pillars: await pillarsQ(), values: { inquiry_type: type, source_page: from, pillars: [], support_types: [],
      // From an "open problem" on Get Involved: start the message for them (update 15).
      message: type === 'university' && req.query.problem ? 'Our team would like to work on: ' + String(req.query.problem).replace(/[\r\n]+/g, ' ').slice(0, 150) + '\n\n' : '' },
    errors: {}, TYPES, SUPPORT, GIVING_RANGES, COUNTRIES, US_STATES, LIMITS, page: await getPublished('contact', res.locals.previewId),
  });
});

// Spam protection: max 10 inquiries per hour per IP + a hidden honeypot field.
const inquiryLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('public/error', { title: 'Please wait', message: 'Too many messages from this connection. Please try again in an hour, or email us directly.' }) });

router.post('/contact', inquiryLimiter, async (req, res) => {
  const b = req.body;
  const v = {
    inquiry_type: b.inquiry_type, full_name: String(b.full_name || '').trim(), email: String(b.email || '').trim().toLowerCase(),
    phone: String(b.phone || '').trim(), organization: String(b.organization || '').trim(), org_role: String(b.org_role || '').trim(),
    country: String(b.country || '').trim(), state: String(b.state || '').trim(), country_region: '',
    pillars: arr(b.pillars).map(Number), support_types: arr(b.support_types).filter(s => SUPPORT.includes(s)),
    giving_range: b.giving_range, allocation_percentages: null, university_program: String(b.university_program || '').trim(), message: String(b.message || '').trim(),
    newsletter: b.newsletter === 'yes', consent: b.consent === 'yes', source_page: String(b.source_page || '/contact').slice(0, 200),
    is_individual: b.is_individual === 'yes',
  };
  // Honeypot: real people never fill this hidden field. Pretend success.
  if (b.website) return res.render('public/contact-thanks', { title: 'Thank you', owner: null, replyDays: res.locals.footer.replyDays, type: v.inquiry_type, page: await getPublished('contact') });

  const pillars = await pillarsQ();
  const e = {};
  v.country_region = COUNTRIES.includes(v.country)
    ? [v.country, v.country === 'United States' && US_STATES.includes(v.state) ? v.state : null].filter(Boolean).join(', ')
    : '';
  const allocation = {};
  let allocationTouched = false;
  for (const p of pillars) {
    const raw = String(b['allocation_' + p.slug] || '').trim();
    if (raw !== '') allocationTouched = true;
    allocation[p.slug] = raw === '' ? null : Number(raw);
  }
  if (['donor', 'funder'].includes(v.inquiry_type) && allocationTouched) v.allocation_percentages = allocation;
  if (!TYPES.includes(v.inquiry_type)) e.inquiry_type = 'Choose what best describes you.';
  if (!v.full_name) e.full_name = 'Add your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Add an email address like name@example.com.';
  if (!COUNTRIES.includes(v.country)) e.country = 'Choose a country from the list.';
  if (v.country === 'United States' && v.state && !US_STATES.includes(v.state)) e.state = 'Choose a U.S. state from the list, or leave it blank.';
  if (['donor', 'funder'].includes(v.inquiry_type) && allocationTouched) {
    const values = pillars.map(p => allocation[p.slug]);
    const valid = values.every(value => Number.isInteger(value) && value >= 0 && value <= 100)
      && values.reduce((sum, value) => sum + value, 0) === 100;
    if (!valid) e.allocation = 'If you set an allocation, enter a whole percentage for each area and make sure the total is 100%.';
  }
  if (!v.pillars.length || !v.pillars.every(id => pillars.some(p => p.pillar_id === id))) e.pillars = 'Choose at least one area.';
  if (!v.support_types.length) e.support_types = 'Choose at least one type of support.';
  if (!v.message) e.message = 'Tell us a little about what you have in mind.';
  if (!v.consent) e.consent = 'We need your permission to contact you.';
  if (!v.is_individual && !v.organization) e.organization = 'Add your organization, or tick "I\'m contacting you as an individual".';
  const pe = phoneProblem(v.phone); if (pe) e.phone = pe;
  tooLong(v, e, ['full_name', 'email', 'phone', 'organization', 'org_role', 'university_program', 'message']);
  // Conditional fields only kept when they apply.
  if (!['donor', 'funder'].includes(v.inquiry_type) || !GIVING_RANGES.includes(v.giving_range)) v.giving_range = null;
  if (v.inquiry_type !== 'university') v.university_program = null;

  if (Object.keys(e).length) {
    return res.status(400).render('public/contact', { title: 'Contact us', pillars, values: v, errors: e, TYPES, SUPPORT, GIVING_RANGES, COUNTRIES, US_STATES, LIMITS, page: await getPublished('contact') });
  }

  const staff = await db.many("SELECT user_id, full_name, role, email, job_title FROM staff_users WHERE is_active AND role IN ('admin','editor')");
  let triage = { type: null, pillar_id: null, value: null, is_spam: null, owner_id: null };

  const inquiryId = await db.tx(async c => {
    // Repeat submitters: one contact per email address. A public form must
    // never CHANGE a saved contact (anyone who knows an email address could
    // rename that person), so we only fill in details that were blank. What
    // this person typed is kept on the inquiry (submitted_details) and staff
    // see it there if it differs.
    const submitted = { full_name: v.full_name, phone: v.phone || null, organization: v.is_individual ? null : v.organization || null,
      org_role: v.is_individual ? null : v.org_role || null, country_region: v.country_region,
      allocation_percentages: v.allocation_percentages };
    const contact = (await c.query(`
      INSERT INTO contacts (full_name, email, phone, organization, org_role, country_region, newsletter_opt_in)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (email) DO UPDATE SET phone = COALESCE(contacts.phone, EXCLUDED.phone),
        organization = COALESCE(contacts.organization, EXCLUDED.organization), org_role = COALESCE(contacts.org_role, EXCLUDED.org_role),
        country_region = COALESCE(contacts.country_region, EXCLUDED.country_region),
        newsletter_opt_in = contacts.newsletter_opt_in OR EXCLUDED.newsletter_opt_in
      RETURNING contact_id`,
      [submitted.full_name, v.email, submitted.phone, submitted.organization, submitted.org_role, submitted.country_region, v.newsletter])).rows[0];
    const inq = (await c.query(`
      INSERT INTO inquiries (contact_id, inquiry_type, giving_range, university_program, message, consent_to_contact, source_page,
        triage_type, triage_pillar_id, triage_value, triage_is_spam, suggested_owner_id, submitted_details)
      VALUES ($1,$2,$3,$4,$5,TRUE,$6,$7,$8,$9,$10,$11,$12) RETURNING inquiry_id`,
      [contact.contact_id, v.inquiry_type, v.giving_range, v.university_program, v.message.slice(0, 5000), v.source_page,
       triage.type, triage.pillar_id, triage.value, triage.is_spam, triage.owner_id, submitted])).rows[0];
    for (const p of v.pillars) await c.query('INSERT INTO inquiry_pillars VALUES ($1,$2)', [inq.inquiry_id, p]);
    for (const s of v.support_types) await c.query('INSERT INTO inquiry_support_types VALUES ($1,$2)', [inq.inquiry_id, s]);
    return inq.inquiry_id;
  });

  // Preserve the inquiry even if AI is disabled, slow, or unavailable.
  try {
    // Only actual owners of earlier inquiries for this email-matched contact.
    // Keep the most recent relationship per eligible owner; no old messages
    // or contact identifiers are sent to the AI provider.
    const previousOwners = await db.many(`
      SELECT owner_id, inquiry_type FROM (
        SELECT DISTINCT ON (i.owner_id) i.owner_id, i.inquiry_type, i.created_at, i.inquiry_id
        FROM inquiries i JOIN staff_users u ON u.user_id = i.owner_id
        WHERE i.contact_id = (SELECT contact_id FROM inquiries WHERE inquiry_id = $1)
          AND i.inquiry_id < $1 AND NOT COALESCE(i.triage_is_spam, false)
          AND u.is_active AND u.role IN ('admin','editor')
        ORDER BY i.owner_id, i.created_at DESC, i.inquiry_id DESC
      ) recent ORDER BY created_at DESC, inquiry_id DESC LIMIT 5`, [inquiryId]);
    triage = await ai.triage({ ...v }, pillars, staff, previousOwners);
    await db.query(`UPDATE inquiries SET triage_type=$2, triage_pillar_id=$3, triage_value=$4,
      triage_is_spam=$5, suggested_owner_id=$6 WHERE inquiry_id=$1 AND NOT COALESCE(triage_by_staff, false)`,
      [inquiryId, triage.type, triage.pillar_id, triage.value, triage.is_spam, triage.owner_id]);
  } catch (err) {
    if (!(err instanceof ai.AiUnavailable)) console.error('Could not save AI suggestions for inquiry', inquiryId);
  }

  const owner = staff.find(s => s.user_id === triage.owner_id) || null;
  const replyDays = res.locals.footer.replyDays;
  // Emails go out in the background: the visitor's thank-you page doesn't
  // wait for them, and a mail problem is logged, never shown (lib/mailer.js).
  // AI spam is a review suggestion; validation/honeypot/rate limits remain enforced.
  const appUrl = process.env.APP_URL || 'http://localhost:3000';
  const confirmation = await inquiryEmails.buildConfirmationEmail({
    inquiryType: v.inquiry_type,
    fullName: v.full_name,
    organization: v.is_individual ? '' : v.organization,
    replyDays,
  });
  mailer.deliver({ to: v.email, subject: confirmation.subject, text: confirmation.text });
  // The suggested owner, or every admin if nobody was suggested.
  const alertTo = triage.is_spam ? staff.filter(s => s.role === 'admin')
    : owner ? [owner] : staff.filter(s => s.role === 'admin');
  for (const s of alertTo) {
    mailer.deliver({ to: s.email, subject: `${triage.is_spam ? '[Spam review] ' : ''}New ${v.inquiry_type} inquiry #${inquiryId}${owner ? ' (suggested for you)' : ''}`,
      text: `Hi ${s.full_name.split(' ')[0]},\n\nA new ${v.inquiry_type} inquiry came in from ${v.full_name}.\nOpen it: ${appUrl}/admin/inquiries/${inquiryId}\n\nPlease reply within ${replyDays} business days.` });
  }
  res.render('public/contact-thanks', { title: 'Thank you', owner, replyDays, type: v.inquiry_type, page: await getPublished('contact') });
});

// Plain text pages: all wording from Admin -> Content.
[['/privacy', 'privacy', 'Privacy policy'], ['/accessibility', 'accessibility', 'Accessibility statement'], ['/report-issue', 'report-issue', 'Report an issue']]
  .forEach(([url, key, title]) => router.get(url, async (req, res) => res.render(`public/${key}`, { title, page: await getPublished(key, res.locals.previewId) })));

// ---- Photo / story removal request ------------------------------------------
// The privacy policy promises anyone can ask us to take down a photo or story
// about them (or their child). This form saves a request for staff
// (Admin → Stories & consent → Removal requests). Same spam protection as the
// inquiry form: rate limit + hidden honeypot field.
const RELATIONSHIPS = { me: 'It\'s me', my_child: 'My child, or someone I care for', family: 'A family member', other: 'Someone else' };
const KINDS = { photo: 'A photo', story: 'A story', not_sure: 'Not sure' };
const removalLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).render('public/error', { title: 'Please wait', message: 'Too many requests from this connection. Please try again in an hour, or call our office.' }) });

const safeFrom = v => (fmt.isLocalPath(String(v || '')) ? String(v) : '');

router.get('/privacy/remove', async (req, res) => {
  res.render('public/remove-request', {
    title: 'Ask us to remove a photo or story', RELATIONSHIPS, KINDS, LIMITS, errors: {}, page: await getPublished('privacy-remove', res.locals.previewId),
    values: { where_seen: safeFrom(req.query.from), item_kind: KINDS[req.query.kind] ? req.query.kind : '' },
  });
});

router.post('/privacy/remove', removalLimiter, async (req, res) => {
  const b = req.body;
  const v = {
    requester_name: String(b.requester_name || '').trim(),
    email: String(b.email || '').trim().toLowerCase(),
    phone: String(b.phone || '').trim(),
    relationship: b.relationship, item_kind: b.item_kind,
    where_seen: String(b.where_seen || '').trim(),
    description: String(b.description || '').trim(),
    consent: b.consent === 'yes',
  };
  const days = res.locals.footer.replyDays;
  if (b.website) return res.render('public/remove-thanks', { title: 'Request received', days: 2, page: await getPublished('privacy-remove') });   // honeypot: pretend success
  const e = {};
  if (!v.requester_name) e.requester_name = 'Add your name.';
  if (!v.email && !v.phone) e.email = 'Add an email address or a phone number so we can reply.';
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) e.email = 'Add an email address like name@example.com.';
  if (!RELATIONSHIPS[v.relationship]) e.relationship = 'Tell us who is in the photo or story.';
  if (!KINDS[v.item_kind]) e.item_kind = 'Choose photo, story or not sure.';
  const pe = phoneProblem(v.phone); if (pe) e.phone = pe;
  tooLong(v, e, ['requester_name', 'email', 'phone', 'where_seen', 'description']);
  if (!v.description) e.description = 'Describe what it shows, so we can find it.';
  if (!v.consent) e.consent = 'We need your permission to contact you about this request.';
  if (Object.keys(e).length) {
    return res.status(400).render('public/remove-request', { title: 'Ask us to remove a photo or story', RELATIONSHIPS, KINDS, LIMITS, errors: e, values: v, page: await getPublished('privacy-remove') });
  }
  const row = await db.one(`
    INSERT INTO removal_requests (requester_name, email, phone, relationship, item_kind, where_seen, description)
    VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING request_id`,
    [v.requester_name, v.email || null, v.phone || null, v.relationship, v.item_kind, v.where_seen || null, v.description]);
  if (v.email) {
    mailer.deliver({ to: v.email, subject: 'We received your request — Solomon Rise & Care',
      text: `Hi ${v.requester_name.split(' ')[0]},\n\nThank you for telling us. We will look for the ${v.item_kind === 'story' ? 'story' : 'photo'} and contact you within 2 business days.\n\nSolomon Rise & Care` });
  }
  // Every active admin hears about it: removals are promised within 2 business days.
  const admins = await db.many("SELECT full_name, email FROM staff_users WHERE is_active AND role = 'admin'");
  for (const a of admins) {
    mailer.deliver({ to: a.email, subject: `Removal request #${row.request_id}: please act within 2 business days`,
      text: `Hi ${a.full_name.split(' ')[0]},\n\nSomeone asked us to take down a ${v.item_kind === 'not_sure' ? 'photo or story' : v.item_kind}.\nOpen it: ${process.env.APP_URL || 'http://localhost:3000'}/admin/stories/requests/${row.request_id}` });
  }
  res.render('public/remove-thanks', { title: 'Request received', days: 2, page: await getPublished('privacy-remove') });
});

// Low-data mode: a COOKIE remembers the choice for a year (IS 403 cookie use).
router.post('/preferences/low-data', (req, res) => {
  const on = req.body.lowdata === '1';
  res.cookie('lowdata', on ? '1' : '0', { maxAge: 365 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  const back = String(req.body.back || '/');
  res.redirect(fmt.isLocalPath(back) ? back : '/');
});

// ---- Photos ---------------------------------------------------------------
// Public visitors only see approved, non-withdrawn photos. Staff see all.
router.get('/media/photo/:id', async (req, res, next) => {
  if (!/^\d{1,9}$/.test(req.params.id)) return next();
  const ph = await db.one(`SELECT ph.file_name, (${PUBLIC_PHOTO}) AS is_public FROM photos ph JOIN field_entries e ON e.entry_id = ph.entry_id WHERE ph.photo_id = $1`, [Number(req.params.id)]);
  if (!ph) return next();
  const staff = isStaff(req);
  if (!staff && !ph.is_public) return res.status(404).end();
  const file = await photoStore.read(ph.file_name);   // S3 or disk (lib/photoStore.js)
  if (!file) return res.status(404).end();
  res.set('Cache-Control', staff ? 'private, no-store' : 'public, max-age=86400');
  res.type(file.contentType).send(file.body);
});

module.exports = router;
