-- Reversible archive controls for CRM and public content, plus field-entry withdrawal.
-- Existing records remain intact; no destructive data changes.
-- Safe to run more than once (12/3 night: ADD COLUMN / CREATE INDEX now use IF NOT EXISTS).
ALTER TABLE inquiries
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS archived_by INT REFERENCES staff_users(user_id);

ALTER TABLE content_items
  ADD COLUMN IF NOT EXISTS hidden_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hidden_by INT REFERENCES staff_users(user_id);

ALTER TABLE field_entries
  ADD COLUMN IF NOT EXISTS withdrawn_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS withdrawn_by INT REFERENCES staff_users(user_id),
  ADD COLUMN IF NOT EXISTS withdrawal_reason TEXT;

CREATE INDEX IF NOT EXISTS inquiries_archived_at_idx ON inquiries (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS content_items_hidden_at_idx ON content_items (hidden_at) WHERE hidden_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS field_entries_withdrawn_at_idx ON field_entries (withdrawn_at) WHERE withdrawn_at IS NOT NULL;
