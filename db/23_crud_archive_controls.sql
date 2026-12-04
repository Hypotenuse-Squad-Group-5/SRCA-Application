-- Reversible archive controls for CRM and public content, plus field-entry withdrawal.
-- Existing records remain intact; no destructive data changes.
ALTER TABLE inquiries
  ADD COLUMN archived_at TIMESTAMPTZ,
  ADD COLUMN archived_by INT REFERENCES staff_users(user_id);

ALTER TABLE content_items
  ADD COLUMN hidden_at TIMESTAMPTZ,
  ADD COLUMN hidden_by INT REFERENCES staff_users(user_id);

ALTER TABLE field_entries
  ADD COLUMN withdrawn_at TIMESTAMPTZ,
  ADD COLUMN withdrawn_by INT REFERENCES staff_users(user_id),
  ADD COLUMN withdrawal_reason TEXT;

CREATE INDEX inquiries_archived_at_idx ON inquiries (archived_at) WHERE archived_at IS NOT NULL;
CREATE INDEX content_items_hidden_at_idx ON content_items (hidden_at) WHERE hidden_at IS NOT NULL;
CREATE INDEX field_entries_withdrawn_at_idx ON field_entries (withdrawn_at) WHERE withdrawn_at IS NOT NULL;
