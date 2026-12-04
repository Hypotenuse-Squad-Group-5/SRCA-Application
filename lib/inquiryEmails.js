// Customizable confirmation email templates for public inquiry submissions.
// Supports a shared default template and optional per-inquiry-type overrides
// ('donor', 'funder', 'university', 'business', 'volunteer', 'other').
const db = require('./db');
const { LABELS } = require('./format');
const { fill } = require('./rich');

const INQUIRY_TYPES = Object.keys(LABELS.inquiry_type);
const TEMPLATE_KEYS = ['default', ...INQUIRY_TYPES];

const DEFAULT_SUBJECT = 'We Received Your Inquiry – Solomon Rise and Care';
const DEFAULT_BODY = [
  'Hello,',
  'Thank you for contacting Solomon Rise and Care!',
  'We have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.',
  'Best regards,',
  'Solomon Rise and Care',
].join('\n');

const PLACEHOLDERS = [
  { token: '{first_name}', description: 'The visitor’s first name. If they did not provide one, the email says “there”.', example: 'Lilly' },
  { token: '{full_name}', description: 'The visitor’s full name, exactly as entered on the contact form.', example: 'Lilly Esplin' },
  { token: '{inquiry_type}', description: 'The kind of inquiry they selected on the contact form.', example: 'Donor' },
  { token: '{organization}', description: 'The organization they entered. This may be blank for an individual.', example: 'ABC Foundation' },
  { token: '{reply_days}', description: 'The target number of business days for a reply, based on the site setting.', example: '5' },
];

let schemaReadyPromise = null;

/**
 * Ensure inquiry_email_templates exists and is seeded with defaults.
 * Memoized after success so normal requests do not re-run DDL.
 */
async function ensureSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS inquiry_email_templates (
          template_key VARCHAR(30)  PRIMARY KEY
                       CHECK (template_key IN ('default','donor','funder','university','business','volunteer','other')),
          use_custom   BOOLEAN      NOT NULL DEFAULT FALSE,
          subject      VARCHAR(255) NOT NULL,
          body         TEXT         NOT NULL,
          updated_by   INT          REFERENCES staff_users(user_id),
          updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
        )
      `);
      for (const key of TEMPLATE_KEYS) {
        await db.query(
          `INSERT INTO inquiry_email_templates (template_key, use_custom, subject, body)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (template_key) DO NOTHING`,
          [key, key === 'default', DEFAULT_SUBJECT, DEFAULT_BODY]
        );
      }
    })().catch(err => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

const isValidKey = key => TEMPLATE_KEYS.includes(key);

function normalizeNewlines(value) {
  return String(value || '').replace(/\r\n/g, '\n').trim();
}

function defaultRow(key) {
  return {
    template_key: key,
    use_custom: key === 'default',
    subject: DEFAULT_SUBJECT,
    body: DEFAULT_BODY,
    updated_by: null,
    updated_by_name: null,
    updated_at: null,
  };
}

/**
 * Load all templates ordered as ['default', ...INQUIRY_TYPES].
 */
async function listTemplates() {
  await ensureSchema();
  const rows = await db.many(
    `SELECT t.template_key, t.use_custom, t.subject, t.body, t.updated_by, t.updated_at,
            u.full_name AS updated_by_name
     FROM inquiry_email_templates t
     LEFT JOIN staff_users u ON u.user_id = t.updated_by`
  );
  const byKey = new Map(rows.map(r => [r.template_key, r]));
  return TEMPLATE_KEYS.map(key => byKey.get(key) || defaultRow(key));
}

/**
 * Save updates to either the default template or one inquiry-type override.
 */
async function saveTemplate(key, { useCustom, subject, body, userId }) {
  if (!isValidKey(key)) throw new Error('Invalid inquiry email template key.');
  await ensureSchema();
  const cleanSubject = String(subject || '').trim();
  const cleanBody = normalizeNewlines(body);
  const effectiveCustom = key === 'default' ? true : Boolean(useCustom);

  await db.query(
    `INSERT INTO inquiry_email_templates (template_key, use_custom, subject, body, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (template_key) DO UPDATE SET
       use_custom = EXCLUDED.use_custom,
       subject    = EXCLUDED.subject,
       body       = EXCLUDED.body,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()`,
    [key, effectiveCustom, cleanSubject, cleanBody, userId || null]
  );
}

/**
 * Reset a template back to the original wording (and inherit default for non-default types).
 */
async function resetTemplate(key, userId) {
  if (!isValidKey(key)) throw new Error('Invalid inquiry email template key.');
  return saveTemplate(key, {
    useCustom: key === 'default',
    subject: DEFAULT_SUBJECT,
    body: DEFAULT_BODY,
    userId,
  });
}

/**
 * Resolve the subject and plain-text body for a submitted inquiry.
 * Falls back cleanly to the default wording if database lookup fails so an
 * inquiry submission is never interrupted.
 */
async function buildConfirmationEmail({ inquiryType, fullName, organization, replyDays }) {
  let subject = DEFAULT_SUBJECT;
  let body = DEFAULT_BODY;
  let sourceKey = 'default';

  try {
    await ensureSchema();
    const keysToFetch = INQUIRY_TYPES.includes(inquiryType) ? ['default', inquiryType] : ['default'];
    const rows = await db.many(
      `SELECT template_key, use_custom, subject, body
       FROM inquiry_email_templates
       WHERE template_key = ANY($1::varchar[])`,
      [keysToFetch]
    );
    const byKey = new Map(rows.map(r => [r.template_key, r]));
    const customRow = INQUIRY_TYPES.includes(inquiryType) ? byKey.get(inquiryType) : null;
    const defaultTemplate = byKey.get('default');

    if (customRow && customRow.use_custom && customRow.subject && customRow.body) {
      subject = customRow.subject;
      body = customRow.body;
      sourceKey = inquiryType;
    } else if (defaultTemplate && defaultTemplate.subject && defaultTemplate.body) {
      subject = defaultTemplate.subject;
      body = defaultTemplate.body;
    }
  } catch (err) {
    console.error('[inquiryEmails] Falling back to default template:', err.message);
  }

  const trimmedName = String(fullName || '').trim();
  const firstName = trimmedName ? trimmedName.split(/\s+/)[0] : 'there';
  const values = {
    first_name: firstName,
    full_name: trimmedName || 'there',
    inquiry_type: LABELS.inquiry_type[inquiryType] || inquiryType || 'Inquiry',
    organization: String(organization || '').trim(),
    reply_days: String(replyDays || 5),
  };

  return {
    sourceKey,
    subject: fill(subject, values),
    text: fill(body, values),
  };
}

module.exports = {
  INQUIRY_TYPES,
  TEMPLATE_KEYS,
  DEFAULT_SUBJECT,
  DEFAULT_BODY,
  PLACEHOLDERS,
  isValidKey,
  ensureSchema,
  listTemplates,
  saveTemplate,
  resetTemplate,
  buildConfirmationEmail,
};
