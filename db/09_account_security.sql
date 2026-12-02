-- 09 — Account security and review fixes (update 8, from the security review).
-- Adds first-sign-in setup: an admin gives a TEMPORARY password; at first
-- sign-in the person chooses their own password and sets up their
-- authenticator app (QR code). After that the admin knows neither.
--   must_change_password      true = choose a new password at next sign-in
--   temp_password_expires_at  a temporary password stops working after this
--   password_changed_at       when the person last set their own password
-- An account with mfa_secret = NULL sets up a new authenticator at next sign-in.
-- Safe on RDS and safe to run more than once: only ADDs columns; existing
-- accounts keep working exactly as before.

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS temp_password_expires_at TIMESTAMPTZ;
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;

-- inquiries.submitted_details: the name/phone/organization typed on THIS
-- inquiry. The public form no longer overwrites a saved contact's details
-- (anyone who knows someone's email could otherwise rename them); staff see
-- the submitted details on the inquiry and can update the contact themselves.
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS submitted_details JSONB;
