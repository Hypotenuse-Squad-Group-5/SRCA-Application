// "Overdue" = no staff response after 5 BUSINESS days (brief). Weekends
// don't count. (Public holidays could be added later.)
function businessDaysSince(date, now = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(0, 0, 0, 0);
  let count = 0;
  while (d < end) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}
const OVERDUE_DAYS = 5;
const isOverdue = inq => !inq.first_response_at && inq.status !== 'closed' && !inq.triage_is_spam
  && businessDaysSince(inq.created_at) > OVERDUE_DAYS;

module.exports = { businessDaysSince, isOverdue, OVERDUE_DAYS };
