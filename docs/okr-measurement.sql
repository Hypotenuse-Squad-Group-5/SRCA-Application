-- =====================================================================
-- OKR measurement (Team 2-05). Read-only: safe to run on RDS in pgAdmin.
-- Objective: empower field staff in the Solomon Islands to capture verified
-- data regardless of current connectivity.
--   KR1  bi-weekly ratio of complete vs incomplete reports
--   KR2  approved reports added to the website each month
-- "Complete" = every photo the phone said it would send arrived, and the office
-- never sent the report back for changes. Counts only reports from the field app
-- (spreadsheet imports are excluded from KR1).
-- =====================================================================

-- KR1: every two weeks, share of reports that arrived complete
-- (all promised photos arrived AND the office never sent it back for changes).
WITH periods AS (
  SELECT generate_series(date_trunc('week', CURRENT_DATE) - interval '10 weeks', date_trunc('week', CURRENT_DATE), interval '2 weeks') AS starts
),
reports AS (
  SELECT e.entry_id, e.created_at,
         (SELECT count(*) FROM photos ph WHERE ph.entry_id = e.entry_id) >= e.photos_expected AS photos_complete,
         (e.review_status = 'needs_changes'
          OR EXISTS (SELECT 1 FROM audit_log a WHERE a.action = 'entry.needs_changes' AND a.entity_id = e.entry_id::text)) AS sent_back
  FROM field_entries e
  WHERE e.source = 'field'
)
SELECT to_char(p.starts, 'Mon DD') || ' – ' || to_char(p.starts + interval '13 days', 'Mon DD') AS two_weeks,
       count(r.entry_id) AS reports,
       count(r.entry_id) FILTER (WHERE r.photos_complete AND NOT r.sent_back) AS complete,
       count(r.entry_id) FILTER (WHERE NOT (r.photos_complete AND NOT r.sent_back)) AS incomplete,
       round(100.0 * count(r.entry_id) FILTER (WHERE r.photos_complete AND NOT r.sent_back) / NULLIF(count(r.entry_id), 0)) AS pct_complete
FROM periods p
LEFT JOIN reports r ON r.created_at >= p.starts AND r.created_at < p.starts + interval '14 days'
GROUP BY p.starts ORDER BY p.starts;

-- KR2: approved reports added to the website each month (last 6 months).
-- Only approved reports feed the public results, so this counts what actually reached the site.
-- COALESCE: just in case a report has no review date, its arrival date is used.
SELECT to_char(m.month, 'YYYY-MM') AS month, count(e.entry_id) AS approved_reports
FROM generate_series(date_trunc('month', CURRENT_DATE) - interval '5 months', date_trunc('month', CURRENT_DATE), interval '1 month') AS m(month)
LEFT JOIN field_entries e
  ON e.review_status = 'approved'
 AND e.withdrawn_at IS NULL
 AND date_trunc('month', COALESCE(e.reviewed_at, e.created_at)) = m.month
GROUP BY m.month ORDER BY m.month;
