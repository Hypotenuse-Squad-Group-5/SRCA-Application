-- Daily donor-update generation allowances, shared by all app instances.
CREATE TABLE IF NOT EXISTS ai_donor_update_daily_usage (
  user_id INTEGER NOT NULL REFERENCES staff_users(user_id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  PRIMARY KEY (user_id, usage_date)
);
