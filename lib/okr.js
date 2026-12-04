// Team OKR measurement for Admin → Metrics (update 17).
// Objective: empower field staff in the Solomon Islands to capture verified
// data regardless of current connectivity.
//   KR1  every two weeks: share of field reports that arrived complete
//   KR2  every month: approved reports added to the public website
// Both are worked out from data the app already keeps (field_entries,
// photos, audit_log), so nobody types the numbers in. Periods follow the
// Honiara calendar (Pacific/Guadalcanal, UTC+11), like the rest of the
// office rules. The same queries are in docs/okr-measurement.sql for pgAdmin.
const db = require('./db');

// KR1. A report counts as COMPLETE when every photo the phone said it would
// send has arrived AND the office never sent it back for changes (either it
// is "needs changes" now, or the audit log shows it was sent back before).
// Only reports from the field app count; spreadsheet imports are left out.
function kr1(periods = 6) {
  return db.many(`
    WITH bounds AS (
      -- Two-week windows starting on Mondays (Honiara), newest last.
      SELECT generate_series(
               date_trunc('week', (now() AT TIME ZONE 'Pacific/Guadalcanal')::date) - make_interval(weeks => 2 * ($1 - 1)),
               date_trunc('week', (now() AT TIME ZONE 'Pacific/Guadalcanal')::date),
               interval '2 weeks')::date AS starts
    ),
    reports AS (
      SELECT (e.created_at AT TIME ZONE 'Pacific/Guadalcanal')::date AS day,
             (SELECT count(*) FROM photos ph WHERE ph.entry_id = e.entry_id) >= e.photos_expected
             AND NOT (e.review_status = 'needs_changes'
                      OR EXISTS (SELECT 1 FROM audit_log a
                                  WHERE a.action = 'entry.needs_changes' AND a.entity_id = e.entry_id::text)) AS complete
        FROM field_entries e
       WHERE e.source = 'field'
    )
    SELECT b.starts, b.starts + 13 AS ends,
           count(r.day)::int AS reports,
           (count(r.day) FILTER (WHERE r.complete))::int AS complete
      FROM bounds b
      LEFT JOIN reports r ON r.day BETWEEN b.starts AND b.starts + 13
     GROUP BY b.starts ORDER BY b.starts`, [periods]);
}

// KR2. Approved reports by the month they were approved (Honiara calendar).
// Only approved reports feed the public results, so this is what reached the
// website. If a report somehow has no review date, its arrival date is used.
function kr2(months = 6) {
  return db.many(`
    WITH bounds AS (
      SELECT generate_series(
               date_trunc('month', (now() AT TIME ZONE 'Pacific/Guadalcanal')::date) - make_interval(months => $1 - 1),
               date_trunc('month', (now() AT TIME ZONE 'Pacific/Guadalcanal')::date),
               interval '1 month')::date AS month
    )
    SELECT b.month, count(e.entry_id)::int AS approved
      FROM bounds b
      LEFT JOIN field_entries e
        ON e.review_status = 'approved'
       AND e.withdrawn_at IS NULL          -- withdrawn reports no longer count publicly
       AND date_trunc('month', (COALESCE(e.reviewed_at, e.created_at) AT TIME ZONE 'Pacific/Guadalcanal'))::date = b.month
     GROUP BY b.month ORDER BY b.month`, [months]);
}

async function summary() {
  const [two, month] = await Promise.all([kr1(), kr2()]);
  // Percent complete per period; null when no reports came in (shown as "no reports").
  two.forEach(p => { p.pct = p.reports ? Math.round((100 * p.complete) / p.reports) : null; });
  return { kr1: two, kr2: month };
}

module.exports = { summary, kr1, kr2 };
