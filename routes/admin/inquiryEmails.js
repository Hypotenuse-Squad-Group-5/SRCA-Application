// Admin tab for viewing and updating inquiry confirmation email templates.
// Admins only: edits apply to the shared default template or per-inquiry-type overrides.
const express = require('express');
const audit = require('../../lib/audit');
const flash = require('../../lib/flash');
const mailer = require('../../lib/mailer');
const inquiryEmails = require('../../lib/inquiryEmails');
const { LABELS } = require('../../lib/format');
const { requireRole } = require('../../lib/auth');

const router = express.Router();
router.use(requireRole('admin'));

const SUBJECT_MAX = 255;
const BODY_MAX = 10000;

router.get('/', async (req, res) => {
  const templates = await inquiryEmails.listTemplates();
  const requested = String(req.query.type || 'default');
  const activeKey = inquiryEmails.isValidKey(requested) ? requested : 'default';
  const byKey = Object.fromEntries(templates.map(t => [t.template_key, t]));

  res.render('admin/inquiry-emails', {
    title: 'Inquiry emails',
    templates,
    byKey,
    activeKey,
    activeTemplate: byKey[activeKey],
    defaultTemplate: byKey.default,
    inquiryTypes: inquiryEmails.INQUIRY_TYPES,
    placeholders: inquiryEmails.PLACEHOLDERS,
    sesStatus: mailer.getSesStatus(),
    limits: { subject: SUBJECT_MAX, body: BODY_MAX },
    scripts: ['inquiry-emails'],
  });
});

router.post('/:key', async (req, res) => {
  const key = String(req.params.key || '');
  if (!inquiryEmails.isValidKey(key)) {
    return res.status(404).render('public/error', { title: 'Not found', message: 'No such inquiry email template.' });
  }

  const isDefault = key === 'default';
  const useCustom = isDefault ? true : req.body.mode === 'custom';
  const templates = await inquiryEmails.listTemplates();
  const existing = templates.find(t => t.template_key === key);

  const subject = useCustom
    ? String(req.body.subject || '').trim()
    : (existing && existing.subject) || inquiryEmails.DEFAULT_SUBJECT;
  const body = useCustom
    ? String(req.body.body || '').replace(/\r\n/g, '\n').trim()
    : (existing && existing.body) || inquiryEmails.DEFAULT_BODY;

  if (useCustom) {
    if (!subject || !body) {
      flash(req, 'Both an email subject and body are required.', 'bad');
      return res.redirect('/admin/inquiry-emails?type=' + encodeURIComponent(key));
    }
    if (subject.length > SUBJECT_MAX) {
      flash(req, `Please keep the subject under ${SUBJECT_MAX} characters.`, 'bad');
      return res.redirect('/admin/inquiry-emails?type=' + encodeURIComponent(key));
    }
    if (body.length > BODY_MAX) {
      flash(req, `Please keep the email body under ${BODY_MAX.toLocaleString('en-US')} characters.`, 'bad');
      return res.redirect('/admin/inquiry-emails?type=' + encodeURIComponent(key));
    }
  }

  await inquiryEmails.saveTemplate(key, {
    useCustom,
    subject,
    body,
    userId: req.session.user.user_id,
  });

  await audit(req, 'inquiry_email.update', 'inquiry_email_template', key, {
    use_custom: useCustom,
    subject,
  });

  const typeName = isDefault ? 'Default confirmation email' : `${LABELS.inquiry_type[key]} confirmation email`;
  flash(req, useCustom
    ? `${typeName} saved.`
    : `${typeName} set to use the Default confirmation email.`);
  res.redirect('/admin/inquiry-emails?type=' + encodeURIComponent(key));
});

router.post('/:key/reset', async (req, res) => {
  const key = String(req.params.key || '');
  if (!inquiryEmails.isValidKey(key)) {
    return res.status(404).render('public/error', { title: 'Not found', message: 'No such inquiry email template.' });
  }

  await inquiryEmails.resetTemplate(key, req.session.user.user_id);
  await audit(req, 'inquiry_email.reset', 'inquiry_email_template', key, {});

  const typeName = key === 'default' ? 'Default confirmation email' : `${LABELS.inquiry_type[key]} email`;
  flash(req, key === 'default'
    ? 'Default confirmation email restored to the original wording.'
    : `${typeName} reset to use the Default confirmation email.`);
  res.redirect('/admin/inquiry-emails?type=' + encodeURIComponent(key));
});

module.exports = router;
