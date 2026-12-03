-- 10 — A deactivated staff account no longer blocks its email address (update 9).
-- Before: email had to be unique across ALL accounts, so a mistaken account,
-- even once deactivated, stopped you adding the right one with that email.
-- Now: email must be unique among ACTIVE accounts only (ignoring capitals).
-- Reactivating an old account whose email is now used by someone else is
-- refused by the database, and the Users page explains why.
-- Usernames stay unique across all accounts, so the audit log never mixes two people up.
-- Safe on RDS and safe to run more than once.

ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_email_key;
CREATE UNIQUE INDEX IF NOT EXISTS staff_users_active_email_key ON staff_users (lower(email)) WHERE is_active;
