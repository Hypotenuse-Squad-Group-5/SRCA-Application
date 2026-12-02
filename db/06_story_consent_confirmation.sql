-- Explicit field-worker confirmation that every person named in a story agreed
-- to share it (or that a parent/guardian agreed for a child).
-- Existing stories default to FALSE because their historical records cannot
-- establish that this explicit confirmation was given.
ALTER TABLE field_entries
  ADD COLUMN IF NOT EXISTS story_consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE;
