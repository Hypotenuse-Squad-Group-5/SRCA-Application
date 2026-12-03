-- =====================================================================
-- Migration 18 — Photos uploaded in Admin → Content (update 15)
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
-- Adds one new table. Changes no existing table or content.
--   Local:  npm run db:reset   (runs every file in order)
--   RDS:    run this file once in pgAdmin / psql.
--
-- The picture files themselves live in S3 (or the uploads folder on a
-- laptop) as content-up-<id>-480.jpg, -960.jpg and, for wide photos,
-- -1600.jpg. This table holds what the site needs to show them.
-- =====================================================================
CREATE TABLE IF NOT EXISTS content_photos (
  photo_id      SERIAL PRIMARY KEY,
  alt_text      VARCHAR(250) NOT NULL,             -- describes the photo for screen readers
  width         INT NOT NULL CHECK (width BETWEEN 1 AND 4000),
  height        INT NOT NULL CHECK (height BETWEEN 1 AND 4000),
  has_large     BOOLEAN NOT NULL DEFAULT FALSE,    -- a 1600px copy exists
  consent_note  VARCHAR(30) NOT NULL CHECK (consent_note IN ('no_people', 'consent_recorded')),
  uploaded_by   INT REFERENCES staff_users(user_id) ON DELETE SET NULL,
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at    TIMESTAMPTZ,                       -- hidden from the picker; pages using it fall back to their default photo
  removed_by    INT REFERENCES staff_users(user_id) ON DELETE SET NULL
);
