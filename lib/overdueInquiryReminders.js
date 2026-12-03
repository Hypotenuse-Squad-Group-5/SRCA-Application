// Sends one overdue reminder per inquiry to its assigned staff owner.
const db = require('./db');
const mailer = require('./mailer');
const { isOverdue, businessDaysSince } = require('./businessDays');
const LOCK_ID = 741205;

async function runOverdueReminders() {
  if (!(process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION) || !process.env.SES_FROM_EMAIL) {
    console.log('[overdue-reminders] SES is not configured yet; skipping this run.');
    return { checked: 0, sent: 0, failed: 0, skipped: 'SES is not configured.' };
  }
  const client = await db.pool.connect();
  let locked = false;
  const result = { checked: 0, sent: 0, failed: 0, skipped: 0 };
  try {
    const lock = await client.query('SELECT pg_try_advisory_lock($1) AS locked', [LOCK_ID]);
    locked = lock.rows[0].locked;
    if (!locked) return { ...result, skipped: 'Another application instance is running the reminder job.' };

    const candidates = await client.query(
      'SELECT i.inquiry_id, i.created_at, i.status, i.first_response_at, i.triage_is_spam, i.triage_by_staff, ' +
      'c.full_name AS contact_name, c.email AS contact_email, ' +
      'u.user_id AS owner_id, u.full_name AS owner_name, u.email AS owner_email ' +
      'FROM inquiries i JOIN contacts c ON c.contact_id = i.contact_id ' +
      'JOIN staff_users u ON u.user_id = i.owner_id ' +
      'WHERE i.first_response_at IS NULL AND i.status <> $1 ' +
      'AND COALESCE(i.triage_is_spam, i.triage_by_staff, FALSE) = FALSE AND u.is_active = TRUE ' +
      'AND u.role IN ($2, $3) ' +
      'AND NOT EXISTS (SELECT 1 FROM inquiry_overdue_reminders r WHERE r.inquiry_id = i.inquiry_id) ' +
      'ORDER BY i.created_at ASC, i.inquiry_id ASC',
      ['closed', 'admin', 'editor']
    );
    const now = new Date();
    const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

    for (const inquiry of candidates.rows) {
      result.checked++;
      if (!isOverdue(inquiry)) continue;

      const current = await client.query(
        'SELECT i.first_response_at, i.status, i.triage_is_spam, i.triage_by_staff, i.owner_id, ' +
        'u.email AS owner_email, u.full_name AS owner_name ' +
        'FROM inquiries i JOIN staff_users u ON u.user_id = i.owner_id ' +
        'WHERE i.inquiry_id = $1 AND u.is_active = TRUE',
        [inquiry.inquiry_id]
      );
      const latest = current.rows[0];
      if (!latest || latest.first_response_at || latest.status === 'closed' || (latest.triage_is_spam && latest.triage_by_staff)
          || latest.owner_id !== inquiry.owner_id || latest.owner_email !== inquiry.owner_email) {
        result.skipped++;
        continue;
      }
      if (!isOverdue({ ...inquiry, ...latest })) continue;

      const age = businessDaysSince(inquiry.created_at, now);
      const subject = 'Overdue inquiry #' + inquiry.inquiry_id + ' — staff response needed';
      const text = [
        'Hi ' + latest.owner_name + ',',
        '',
        'This inquiry has been waiting ' + age + ' business days without a recorded staff response.',
        '',
        'Inquiry: #' + inquiry.inquiry_id,
        'From: ' + inquiry.contact_name,
        'Contact email: ' + inquiry.contact_email,
        'Received: ' + new Date(inquiry.created_at).toLocaleString('en-NZ', { timeZone: 'Pacific/Guadalcanal' }) + ' (Solomon Islands time)',
        'Current status: ' + inquiry.status,
        '',
        'Please review the inquiry and contact the submitter if appropriate:',
        appUrl + '/admin/inquiries/' + inquiry.inquiry_id,
        '',
        'This is the only automatic overdue reminder for this inquiry. The overdue flag remains until a staff response is recorded.',
      ].join('\n');

      try {
        await mailer.sendSes({ to: latest.owner_email, subject, text });
        await client.query(
          'INSERT INTO inquiry_overdue_reminders (inquiry_id, recipient_id, recipient_email) ' +
          'VALUES ($1, $2, $3) ON CONFLICT (inquiry_id) DO NOTHING',
          [inquiry.inquiry_id, latest.owner_id, latest.owner_email]
        );
        result.sent++;
        console.log('[overdue-reminders] Sent reminder for inquiry #' + inquiry.inquiry_id + ' to ' + latest.owner_email);
      } catch (error) {
        result.failed++;
        console.error('[overdue-reminders] Could not send inquiry #' + inquiry.inquiry_id + ':', error.message);
      }
    }
    console.log('[overdue-reminders] Batch complete:', result);
    return result;
  } finally {
    if (locked) {
      try { await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]); } catch (_) { /* release clears lock */ }
    }
    client.release();
  }
}

function honiaraClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Pacific/Guadalcanal', weekday: 'short', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  return Object.fromEntries(parts.filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}

function startOverdueReminderSchedule() {
  let lastAttemptDate = '';
  const check = () => {
    const t = honiaraClock();
    const dateKey = t.year + '-' + t.month + '-' + t.day;
    if (!['Sat', 'Sun'].includes(t.weekday) && t.hour === '09' && lastAttemptDate !== dateKey) {
      lastAttemptDate = dateKey;
      runOverdueReminders().catch(error => console.error('[overdue-reminders] Job failed:', error));
    }
  };
  check();
  const timer = setInterval(check, 30 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
  console.log('[overdue-reminders] Scheduler started (weekdays at 9:00 a.m. Solomon Islands time).');
  return timer;
}

module.exports = { runOverdueReminders, startOverdueReminderSchedule };
