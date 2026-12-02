-- =====================================================================
-- Migration 03 — Photo / story removal requests
--
-- Anyone can ask SRCA to take a photo or story about them (or their child)
-- off the public site. The public form saves a request here; staff track
-- it in Admin → Stories & consent → Removal requests, and withdraw the item.
--
-- SAFE TO RUN ON AN EXISTING DATABASE (local or RDS): it only creates what
-- doesn't exist yet, and changes no existing table or row.
--   Local:  npm run db:reset           (runs 01, 02, 03 in order)
--   RDS:    run this file once in pgAdmin's Query Tool, connected to RDS.
-- =====================================================================

CREATE TABLE IF NOT EXISTS removal_requests (
  request_id      SERIAL PRIMARY KEY,
  requester_name  VARCHAR(120) NOT NULL,
  email           VARCHAR(255),
  phone           VARCHAR(40),
  relationship    VARCHAR(20)  NOT NULL CHECK (relationship IN ('me', 'my_child', 'family', 'other')),
  item_kind       VARCHAR(10)  NOT NULL CHECK (item_kind IN ('photo', 'story', 'not_sure')),
  where_seen      VARCHAR(300),                 -- page the person saw it on (pre-filled when they came from a link)
  description     TEXT         NOT NULL,        -- what the photo/story shows, so staff can find it
  status          VARCHAR(15)  NOT NULL DEFAULT 'new'
                  CHECK (status IN ('new', 'in_progress', 'done', 'not_found')),
  handled_by      INT          REFERENCES staff_users(user_id),
  resolution_note TEXT,                         -- what staff did (shown in admin only)
  photo_id        INT          REFERENCES photos(photo_id) ON DELETE SET NULL,          -- the item staff matched it to
  entry_id        INT          REFERENCES field_entries(entry_id) ON DELETE SET NULL,   -- (story)
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  resolved_at     TIMESTAMPTZ,
  CHECK (email IS NOT NULL OR phone IS NOT NULL)   -- we must be able to reply
);
CREATE INDEX IF NOT EXISTS removal_requests_status_idx ON removal_requests (status);
