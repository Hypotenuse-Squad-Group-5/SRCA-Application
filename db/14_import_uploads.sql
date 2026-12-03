-- =====================================================================
-- Migration 14 — Import uploads are kept in the database, not on one server
--
-- Admin → Import reads a spreadsheet in three steps (upload → match columns
-- → preview → import). The uploaded rows used to wait between steps in a
-- file on the server's disk. With 2 or more Beanstalk servers (needed for
-- S3 photos and high availability), the next step can land on a different
-- server that doesn't have that file. Keeping them here works on any server.
-- Rows are deleted when the import finishes, and anything older than a day
-- is cleared on the next upload.
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
--   Local:  npm run db:reset           (runs every file in order)
--   RDS:    run this file once in pgAdmin's Query Tool, connected to RDS.
-- =====================================================================
CREATE TABLE IF NOT EXISTS import_uploads (
  token       CHAR(32)    PRIMARY KEY,
  data        JSONB       NOT NULL,
  created_by  INT         REFERENCES staff_users(user_id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
