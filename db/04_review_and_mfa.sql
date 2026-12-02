-- =====================================================================
-- Migration 04 — One-use MFA codes + faster entry history
--
-- 1. staff_users.mfa_last_step: the 30-second step of the last code used to
--    sign in. The login refuses a code from that step (or older), so a code
--    can't be used twice. The same six digits showing up again later are a
--    different step and still work.
-- 2. An index on audit_log (entity, entity_id): the entry page now shows the
--    entry's full history (who approved / rejected / corrected it, and why),
--    and the review list checks for phone conflicts the same way.
--
-- Rejecting an entry needs NO table change: the reason code, note, who and
-- when are stored in audit_log; the text the field worker reads is stored in
-- field_entries.review_reason (as before).
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice:
-- it only adds what doesn't exist yet and changes no existing row.
--   Local:  npm run db:reset           (runs 01, 02, 03, 04 ... in order)
--   RDS:    run this file once in pgAdmin's Query Tool, connected to RDS.
-- =====================================================================

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS mfa_last_step BIGINT;

CREATE INDEX IF NOT EXISTS audit_log_entity_idx ON audit_log (entity, entity_id);
