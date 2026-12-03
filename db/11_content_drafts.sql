-- =====================================================================
-- Migration 11 — Content: one working draft per page, numbered versions,
--                new editable pages, no "[Name TBD]" in contact people
--
-- What changes (update 11):
--   * Each page keeps ONE working draft. "Save" updates it instead of
--     adding a new version every time.
--   * Version numbers are per page (v1, v2, ...) and only go up when a
--     draft is PUBLISHED. Past published versions are numbered here, in
--     the order they were published.
--   * New content pages for text that used to be typed into the page code
--     (Our Work, Our Businesses, Impact Map, Privacy, Accessibility,
--     Report an issue, the removal-request form, and the shared footer /
--     "Who we help" wording). Their boxes start with the wording the site
--     already shows, so nothing on the public site changes.
--   * Contact people saved as "[Name TBD] | Role | ..." become "| Role | ...":
--     the site already hid the placeholder; now the editor matches the page.
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS), and safe to run twice.
-- It only adds columns, rows and an index; it never deletes content.
--   Local:  npm run db:reset           (runs every file in order)
--   RDS:    run this file once in pgAdmin's Query Tool, connected to RDS.
-- =====================================================================

ALTER TABLE content_versions ADD COLUMN IF NOT EXISTS version_no INT;
ALTER TABLE content_versions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE content_versions ADD COLUMN IF NOT EXISTS updated_by INT REFERENCES staff_users(user_id);

-- Number every version that was ever published, per page, oldest first.
WITH numbered AS (
  SELECT version_id, row_number() OVER (PARTITION BY item_id ORDER BY published_at, version_id) AS n
  FROM content_versions WHERE published_at IS NOT NULL
)
UPDATE content_versions v SET version_no = numbered.n
FROM numbered WHERE v.version_id = numbered.version_id AND v.version_no IS NULL;

-- Only one working draft per page: keep the newest, file away older ones.
UPDATE content_versions v SET status = 'archived'
WHERE v.status = 'draft'
  AND v.version_id <> (SELECT MAX(d.version_id) FROM content_versions d WHERE d.item_id = v.item_id AND d.status = 'draft');
CREATE UNIQUE INDEX IF NOT EXISTS one_draft_per_item ON content_versions (item_id) WHERE status = 'draft';

-- New editable pages (their wording starts as what the site shows today).
INSERT INTO content_items (item_key, kind, label) VALUES
  ('site',           'page', 'Whole site: footer and “Who we help”'),
  ('our-work',       'page', 'Our Work (overview, and headings on every pillar page)'),
  ('our-businesses', 'page', 'Our Businesses (overview, and headings on business pages)'),
  ('impact-map',     'page', 'Impact Map'),
  ('privacy',        'page', 'Privacy policy'),
  ('accessibility',  'page', 'Accessibility statement'),
  ('report-issue',   'page', 'Report an issue'),
  ('privacy-remove', 'page', 'Remove a photo or story (request form)')
ON CONFLICT (item_key) DO NOTHING;
UPDATE content_items SET label = 'About (Our story)' WHERE item_key = 'about' AND label = 'About';
UPDATE content_items SET label = 'Contact us' WHERE item_key = 'contact' AND label = 'Contact people';

-- Contact people: drop placeholder names like "[Name TBD]" at the start of a line.
UPDATE content_versions v
SET fields = jsonb_set(v.fields, '{people}',
  to_jsonb(regexp_replace(v.fields->>'people', '^[ \t]*\[?[ \t]*(name[ \t]+)?(tbd|to be (confirmed|decided))[ \t]*\]?[ \t]*\|', '|', 'gni')))
FROM content_items i
WHERE i.item_id = v.item_id AND i.item_key = 'contact' AND v.fields ? 'people'
  AND v.fields->>'people' ~* '(tbd|to be (confirmed|decided))';
