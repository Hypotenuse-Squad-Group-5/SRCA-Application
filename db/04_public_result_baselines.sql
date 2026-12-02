-- =====================================================================
-- Migration 04 — Attributed historical baselines for public results
--
-- SAFE FOR EXISTING DATABASES: adds missing pillar columns, updates the
-- three baseline values from the November 2026 SR&C slides, and rebuilds
-- only the public_results VIEW. It does not drop or rewrite application
-- tables, field entries, users, inquiries, photos, or demo records.
--
-- Existing database: run this file ONCE in pgAdmin's Query Tool.
-- Fresh local database: db/reset.js runs this after 01, 02, and 03.
-- Re-running is safe.
-- =====================================================================

ALTER TABLE pillars
  ADD COLUMN IF NOT EXISTS result_suffix VARCHAR(5) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS baseline_value INT NOT NULL DEFAULT 0
    CHECK (baseline_value >= 0),
  ADD COLUMN IF NOT EXISTS baseline_as_of DATE,
  ADD COLUMN IF NOT EXISTS baseline_source VARCHAR(160);

-- Apply the attributed November 2026 slide figures to existing pillar rows.
UPDATE pillars
SET baseline_value = 977,
    result_suffix = '',
    baseline_as_of = DATE '2026-11-30',
    baseline_source = 'SR&C program data, November 2026 slides'
WHERE slug = 'education';

UPDATE pillars
SET baseline_value = 450,
    result_suffix = '+',
    baseline_as_of = DATE '2026-11-30',
    baseline_source = 'SR&C program data, November 2026 slides (450+)'
WHERE slug = 'water-shelter';

UPDATE pillars
SET baseline_value = 110,
    result_suffix = '',
    baseline_as_of = DATE '2026-11-30',
    baseline_source = 'SR&C program data, November 2026 slides'
WHERE slug = 'jobs';

-- Recreate the view because this migration adds result columns to its output.
-- Dropping/recreating this VIEW does not delete any application data.
DROP VIEW IF EXISTS public_results;

CREATE VIEW public_results AS
WITH approved AS (
  SELECT e.*, p.pillar_id
  FROM field_entries e
  JOIN projects p ON p.project_id = e.project_id
  WHERE e.review_status = 'approved'
),
latest_emp AS (
  SELECT DISTINCT ON (project_id)
    project_id, pillar_id, employees, entry_date
  FROM approved
  WHERE employees IS NOT NULL
  ORDER BY project_id, entry_date DESC, entry_id DESC
)
SELECT
  pl.pillar_id,
  pl.slug,
  pl.name,
  pl.short_name,
  pl.result_label,
  pl.result_suffix,
  pl.sort_order,
  CASE pl.result_metric
    WHEN 'people_served' THEN pl.baseline_value + COALESCE((
      SELECT SUM(a.people_served)
      FROM approved a
      JOIN projects ap ON ap.project_id = a.project_id
      WHERE a.pillar_id = pl.pillar_id
        AND a.entry_type = 'people_served'
        AND a.source = 'field'
        AND (pl.slug <> 'water-shelter' OR ap.name LIKE 'WASH stations%')
    ), 0)
    ELSE GREATEST(
      pl.baseline_value,
      COALESCE((
        SELECT SUM(l.employees)
        FROM latest_emp l
        WHERE l.pillar_id = pl.pillar_id
      ), 0)
    )
  END AS value,
  GREATEST(
    pl.baseline_as_of,
    (
      SELECT MAX(COALESCE(a.reviewed_at::date, a.entry_date))
      FROM approved a
      WHERE a.pillar_id = pl.pillar_id
        AND a.source = 'field'
    )
  ) AS as_of,
  pl.baseline_value,
  pl.baseline_source,
  (
    SELECT COUNT(*)
    FROM approved a
    WHERE a.pillar_id = pl.pillar_id
  ) AS entry_count
FROM pillars pl
WHERE pl.is_active;
