// "Overdue" = no staff response after 5 complete BUSINESS days.
// Business-day boundaries use Solomon Islands (Honiara) calendar dates,
// regardless of the server's configured timezone. Public holidays are not
// excluded yet; weekends are.
const TIME_ZONE = 'Pacific/Guadalcanal';
const OVERDUE_DAYS = 5;

function localDateParts(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const result = {};
  for (const part of parts) if (part.type !== 'literal') result[part.type] = Number(part.value);
  return { year: result.year, month: result.month, day: result.day };
}

function businessDaysSince(date, now = new Date()) {
  const start = localDateParts(date);
  const end = localDateParts(now);
  if (!start || !end) return 0;

  // UTC is used only as a timezone-neutral calendar arithmetic mechanism.
  const cursor = new Date(Date.UTC(start.year, start.month - 1, start.day));
  const finish = Date.UTC(end.year, end.month - 1, end.day);
  let count = 0;
  while (cursor.getTime() < finish) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

const isOverdue = inq => !inq.first_response_at
  && inq.status !== 'closed'
  && !(inq.triage_is_spam && inq.triage_by_staff)
  && businessDaysSince(inq.created_at) > OVERDUE_DAYS;

module.exports = { businessDaysSince, isOverdue, OVERDUE_DAYS, TIME_ZONE };
