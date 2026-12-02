-- =====================================================================
-- Migration 05 — Rename "SRCA" to "SR&C" in site content already in a database
--
-- The client asked us to write the short name as "SR&C". The code and the
-- seed file (02_seed.sql) already say SR&C, so a fresh `npm run db:reset`
-- needs nothing here. This file fixes a database that was filled BEFORE the
-- rename (for example RDS), so pages built from the database match.
--
-- What it changes: the text of pillars, projects, page content (every saved
-- version, published or draft) and the sample story. Only the letters
-- "SRCA" become "SR&C"; nothing else is touched.
-- What it leaves alone: inquiries people sent, notes, the audit log, import
-- file names and staff email addresses (those are records, not site text).
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice
-- (the second run finds nothing left to change).
--   Local:  npm run db:reset           (runs 01 ... 05 in order; no-op here)
--   RDS:    run this file once in pgAdmin's Query Tool, connected to RDS.
-- =====================================================================

BEGIN;

UPDATE pillars
   SET summary       = replace(summary, 'SRCA', 'SR&C'),
       program_areas = replace(program_areas, 'SRCA', 'SR&C')
 WHERE summary LIKE '%SRCA%' OR program_areas LIKE '%SRCA%';

UPDATE projects
   SET name    = replace(name, 'SRCA', 'SR&C'),
       summary = replace(summary, 'SRCA', 'SR&C')
 WHERE name LIKE '%SRCA%' OR summary LIKE '%SRCA%';

-- Page content is JSON; "SR&C" is plain text inside JSON strings, so a text
-- replace keeps it valid.
UPDATE content_versions
   SET fields = replace(fields::text, 'SRCA', 'SR&C')::jsonb
 WHERE fields::text LIKE '%SRCA%';

-- The seeded sample story's placeholder text.
UPDATE field_entries
   SET story_text = replace(story_text, 'SRCA', 'SR&C')
 WHERE story_text LIKE 'SAMPLE STORY%SRCA%';

COMMIT;
