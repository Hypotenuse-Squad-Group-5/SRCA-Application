-- =====================================================================
-- Migration 15 — Customizable inquiry confirmation emails (default +
--                optional per-inquiry-type overrides)
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
--   Local:  npm run db:reset           (runs every file in order)
--   RDS:    run once in pgAdmin/psql, OR let the app auto-create on start.
-- =====================================================================

CREATE TABLE IF NOT EXISTS inquiry_email_templates (
  template_key VARCHAR(30)  PRIMARY KEY
               CHECK (template_key IN ('default','donor','funder','university','business','volunteer','other')),
  use_custom   BOOLEAN      NOT NULL DEFAULT FALSE,
  subject      VARCHAR(255) NOT NULL,
  body         TEXT         NOT NULL,
  updated_by   INT          REFERENCES staff_users(user_id),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO inquiry_email_templates (template_key, use_custom, subject, body) VALUES
  ('default', TRUE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('donor', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('funder', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('university', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('business', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('volunteer', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care'),
  ('other', FALSE, 'We Received Your Inquiry – Solomon Rise and Care',
   E'Hello,\nThank you for contacting Solomon Rise and Care!\nWe have received your inquiry and appreciate you taking the time to reach out. Our team will review your message and respond as soon as possible.\nBest regards,\nSolomon Rise and Care')
ON CONFLICT (template_key) DO NOTHING;
