// Public Impact Map API.
// The browser requests approved project data from this route; it never
// queries the database directly. Coordinates are stored on each project,
// so no external geocoding service is needed.
const express = require('express');
const db = require('../lib/db');

const router = express.Router();

router.get('/', async (req, res) => {
  const projects = await db.many(`
    SELECT
      p.project_id AS id,
      p.name AS label,
      p.kind,
      p.summary,
      p.place_name,
      p.latitude::float AS lat,
      p.longitude::float AS lng,
      pl.slug AS pillar_slug,
      pl.name AS pillar_name,
      latest.entry_date,
      latest.entry_type,
      latest.people_served,
      latest.employees,
      latest.story_text,
      COALESCE((
        SELECT json_agg(json_build_object('photo_id', gallery.photo_id) ORDER BY gallery.created_at DESC)
        FROM (
          SELECT ph.photo_id, ph.created_at
          FROM photos ph
          JOIN field_entries photo_entry ON photo_entry.entry_id = ph.entry_id
          WHERE photo_entry.project_id = p.project_id
            AND photo_entry.review_status = 'approved'
            AND photo_entry.withdrawn_at IS NULL   -- withdrawn reports never show publicly (migration 24)
            AND ph.withdrawn_at IS NULL
            -- only photos that were there when the entry was approved (review H1)
            AND (photo_entry.reviewed_at IS NULL OR ph.created_at <= photo_entry.reviewed_at)
            AND ph.consent_status IN ('no_people', 'consent_recorded')
          ORDER BY ph.created_at DESC
          LIMIT 6
        ) gallery
      ), '[]'::json) AS photos,
      -- Up to 5 recent approved reports: summary numbers only (no notes,
      -- names or exact GPS), so visitors see activity over time.
      COALESCE((
        SELECT json_agg(r ORDER BY r.entry_date DESC, r.entry_id DESC)
        FROM (
          SELECT e.entry_id, e.entry_date, e.entry_type, e.people_served, e.employees
          FROM field_entries e
          WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL
          ORDER BY e.entry_date DESC, e.entry_id DESC
          LIMIT 5
        ) r
      ), '[]'::json) AS recent,
      (SELECT count(*)::int FROM field_entries e WHERE e.project_id = p.project_id AND e.review_status = 'approved' AND e.withdrawn_at IS NULL) AS report_count
    FROM projects p
    JOIN pillars pl ON pl.pillar_id = p.pillar_id
    LEFT JOIN LATERAL (
      SELECT
        e.entry_date,
        e.entry_type,
        e.people_served,
        e.employees,
        -- no field notes: written for the office, may hold personal details (review M4)
        CASE
          WHEN e.entry_type = 'story'
            AND e.story_consent_confirmed = TRUE
            AND e.story_withdrawn_at IS NULL
            AND EXISTS (SELECT 1 FROM consent_people cp WHERE cp.entry_id = e.entry_id AND cp.photo_id IS NULL)
          THEN e.story_text
          ELSE NULL
        END AS story_text
      FROM field_entries e
      WHERE e.project_id = p.project_id
        AND e.review_status = 'approved'
        AND e.withdrawn_at IS NULL
      ORDER BY e.entry_date DESC, e.entry_id DESC
      LIMIT 1
    ) latest ON TRUE
    WHERE p.is_active AND pl.is_active
    ORDER BY pl.sort_order, p.name
  `);

  res.set('Cache-Control', 'public, max-age=60');
  res.json({ projects });
});

module.exports = router;
