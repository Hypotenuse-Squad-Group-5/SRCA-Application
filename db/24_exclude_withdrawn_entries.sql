-- Withdrawn entries remain in the audit trail but no longer contribute to public impact.
CREATE OR REPLACE VIEW public_results AS
WITH approved AS (
  SELECT e.*, p.pillar_id
  FROM field_entries e JOIN projects p ON p.project_id = e.project_id
  WHERE e.review_status = 'approved' AND e.withdrawn_at IS NULL
),
latest_emp AS (
  SELECT DISTINCT ON (project_id) project_id, pillar_id, employees, entry_date
  FROM approved WHERE employees IS NOT NULL
  ORDER BY project_id, entry_date DESC, entry_id DESC
)
SELECT pl.pillar_id, pl.slug, pl.name, pl.short_name, pl.result_label, pl.result_suffix, pl.sort_order,
  CASE pl.result_metric
    WHEN 'people_served' THEN pl.baseline_value + COALESCE((
      SELECT SUM(a.people_served)
      FROM approved a JOIN projects ap ON ap.project_id = a.project_id
      WHERE a.pillar_id = pl.pillar_id AND a.entry_type = 'people_served' AND a.source = 'field'
        AND (pl.slug <> 'water-shelter' OR ap.name LIKE 'WASH stations%')
    ), 0)
    ELSE GREATEST(pl.baseline_value, COALESCE((SELECT SUM(employees) FROM latest_emp l WHERE l.pillar_id = pl.pillar_id), 0))
  END AS value,
  GREATEST(pl.baseline_as_of, (SELECT MAX(COALESCE(a.reviewed_at::date, a.entry_date)) FROM approved a WHERE a.pillar_id = pl.pillar_id AND a.source = 'field')) AS as_of,
  pl.baseline_value,
  pl.baseline_source,
  (SELECT COUNT(*) FROM approved a WHERE a.pillar_id = pl.pillar_id) AS entry_count
FROM pillars pl
WHERE pl.is_active;
