-- Track one successful overdue reminder per inquiry.
-- Apply this migration to existing databases; do not run db:reset in production.
CREATE TABLE IF NOT EXISTS inquiry_overdue_reminders (
  reminder_id   BIGSERIAL PRIMARY KEY,
  inquiry_id    INT NOT NULL UNIQUE REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  recipient_id  INT NOT NULL REFERENCES staff_users(user_id),
  recipient_email VARCHAR(255) NOT NULL,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inquiry_overdue_reminders_sent_at_idx
  ON inquiry_overdue_reminders (sent_at DESC);
