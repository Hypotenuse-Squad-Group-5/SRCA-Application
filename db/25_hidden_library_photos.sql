-- =====================================================================
-- Migration 25 — Hide built-in photos from the photo choices (update 17)
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
-- Adds one new table. Changes no existing table or content.
--
-- Built-in photos ship with the code (public/img/photos), so they can't be
-- deleted from the website. Staff can now HIDE one: it disappears from the
-- photo pickers in Admin → Content, while any page already using it keeps
-- showing it (so nothing breaks). Un-hiding brings it back.
-- =====================================================================
CREATE TABLE IF NOT EXISTS hidden_library_photos (
  photo_name  VARCHAR(60) PRIMARY KEY,                      -- e.g. 'beach-sunset' (a key in lib/photos.js)
  hidden_by   INT REFERENCES staff_users(user_id) ON DELETE SET NULL,
  hidden_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
