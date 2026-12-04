-- =====================================================================
-- SR&C (Solomon Rise & Care) — database schema  (DRAFT v0.1, mockup)
--
-- PROVISIONAL: this was drafted from the UI spec so the mockup runs on
-- real data. The IS 402 normalization work (3NF, ERD) should reshape it.
-- This file is for creating a NEW, EMPTY database. It drops and rebuilds
-- tables, so NEVER run it against a database whose data you need to keep.
-- For changes to an existing database, add a numbered, non-destructive
-- migration file (db/04_..., db/05_..., etc.) and merge it through a PR.
-- Teammates apply that migration to their existing local databases.
-- =====================================================================

-- removal_requests comes from 03_removal_requests.sql; dropped here so a reset starts clean.
DROP TABLE IF EXISTS hidden_library_photos, content_photos, import_uploads, inquiry_email_templates, inquiry_overdue_reminders, removal_requests, audit_log, ai_overrides, content_versions, content_items,
  import_batches, consent_people, photos, field_entries, inquiry_notes,
  inquiry_extra_contacts, inquiry_support_types, inquiry_pillars, inquiries,
  contacts, projects, pillars, staff_users, "session" CASCADE;
DROP VIEW IF EXISTS public_results CASCADE;

-- ---------------------------------------------------------------------
-- Staff accounts. Decision 2: only staff log in; one table, four roles.
-- ---------------------------------------------------------------------
CREATE TABLE staff_users (
  user_id        SERIAL PRIMARY KEY,
  username       VARCHAR(50)  NOT NULL UNIQUE,
  full_name      VARCHAR(100) NOT NULL,
  email          VARCHAR(255) NOT NULL UNIQUE,
  job_title      VARCHAR(100),
  base_location  VARCHAR(100),                 -- e.g. 'Auki, Malaita'
  password_hash  VARCHAR(100) NOT NULL,        -- bcrypt, never plain text
  role           VARCHAR(10)  NOT NULL CHECK (role IN ('admin','editor','viewer','field')),
  mfa_secret     VARCHAR(64),                  -- base32 TOTP secret (authenticator app)
  mfa_last_step  BIGINT,                       -- last 30-second step used to sign in (blocks re-using a code)
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Pillars are DATA, not hard-coded (decision 3), so SR&C can rename/add.
-- result_* columns say how the public headline result is calculated
-- from approved field entries (decision 4).
-- ---------------------------------------------------------------------
CREATE TABLE pillars (
  pillar_id      SERIAL PRIMARY KEY,
  slug           VARCHAR(50)  NOT NULL UNIQUE,
  name           VARCHAR(80)  NOT NULL,
  short_name     VARCHAR(40)  NOT NULL,
  summary        TEXT         NOT NULL,
  program_areas  TEXT         NOT NULL,        -- one per line (could become its own table in 3NF)
  result_metric  VARCHAR(20)  NOT NULL CHECK (result_metric IN ('people_served','employees')),
  result_label   VARCHAR(120) NOT NULL,        -- e.g. 'children and youth kept in school'
  result_suffix  VARCHAR(5) NOT NULL DEFAULT '',
  baseline_value INT NOT NULL DEFAULT 0 CHECK (baseline_value >= 0),
  baseline_as_of DATE,
  baseline_source VARCHAR(160),
  sort_order     INT          NOT NULL DEFAULT 0,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE
);

-- Projects AND businesses both live here (both are places field staff
-- report on, both get map pins). A business's public profile text
-- (what it does, stage, progress) is editable content -> content_versions.
CREATE TABLE projects (
  project_id     SERIAL PRIMARY KEY,
  pillar_id      INT          NOT NULL REFERENCES pillars(pillar_id),
  name           VARCHAR(120) NOT NULL,
  kind           VARCHAR(10)  NOT NULL CHECK (kind IN ('project','business')),
  summary        TEXT         NOT NULL,
  place_name     VARCHAR(100) NOT NULL,        -- 'Auki, Malaita'
  latitude       NUMERIC(8,5) NOT NULL,        -- fallback location when GPS fails
  longitude      NUMERIC(8,5) NOT NULL,
  start_date     DATE,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE
);

-- ---------------------------------------------------------------------
-- Field entries. client_uuid is generated ON THE PHONE and is UNIQUE:
-- re-sending the same entry after a dropped connection updates it
-- instead of creating a duplicate (acceptance test: nothing duplicated).
-- Pillar is NOT stored here: it comes from the project (avoids a
-- transitive dependency -> keeps 3NF).
-- ---------------------------------------------------------------------
CREATE TABLE import_batches (
  batch_id       SERIAL PRIMARY KEY,
  file_name      VARCHAR(255) NOT NULL,
  row_count      INT          NOT NULL,
  imported_by    INT          NOT NULL REFERENCES staff_users(user_id),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE field_entries (
  entry_id         SERIAL PRIMARY KEY,
  client_uuid      UUID         NOT NULL UNIQUE,
  project_id       INT          NOT NULL REFERENCES projects(project_id),
  entry_type       VARCHAR(20)  NOT NULL CHECK (entry_type IN ('visit','people_served','business_metrics','story')),
  entry_date       DATE         NOT NULL,
  latitude         NUMERIC(8,5),
  longitude        NUMERIC(8,5),
  location_source  VARCHAR(10)  NOT NULL DEFAULT 'gps' CHECK (location_source IN ('gps','project','import')),
  people_served    INT          CHECK (people_served >= 0),
  employees        INT          CHECK (employees >= 0),
  hours_worked     INT          CHECK (hours_worked >= 0),
  monthly_revenue  NUMERIC(12,2) CHECK (monthly_revenue >= 0),   -- SBD
  story_text       TEXT,
  story_consent_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  note             TEXT,
  story_withdrawn_at TIMESTAMPTZ,                   -- C6 withdraw: story comes off the public site
  recorded_by      INT          NOT NULL REFERENCES staff_users(user_id),
  -- Decision 7: field staff never set this. Entries arrive 'pending'.
  review_status    VARCHAR(15)  NOT NULL DEFAULT 'pending'
                   CHECK (review_status IN ('pending','approved','needs_changes','rejected')),
  review_reason    TEXT,                       -- shown to the field worker
  reviewed_by      INT          REFERENCES staff_users(user_id),
  reviewed_at      TIMESTAMPTZ,
  photos_expected  INT          NOT NULL DEFAULT 0,   -- lets admin see "2 of 3 photos uploaded"
  version          INT          NOT NULL DEFAULT 1,   -- bumps on every edit; used for conflict detection (B7)
  last_edit_id     UUID,                               -- id of the phone's last submit; a repeat = harmless retry
  source           VARCHAR(10)  NOT NULL DEFAULT 'field' CHECK (source IN ('field','import')),
  import_batch_id  INT          REFERENCES import_batches(batch_id),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ON field_entries (review_status);
CREATE INDEX ON field_entries (project_id, entry_date DESC);

-- Photos only reach the server once consent is resolved (decision 6):
-- 'needs_consent' photos never leave the phone, so it is not a valid status here.
CREATE TABLE photos (
  photo_id        SERIAL PRIMARY KEY,
  client_uuid     UUID         NOT NULL UNIQUE,
  entry_id        INT          NOT NULL REFERENCES field_entries(entry_id) ON DELETE CASCADE,
  file_name       VARCHAR(255) NOT NULL,       -- stored under /uploads (S3 in production)
  bytes           INT          NOT NULL,
  original_bytes  INT,                         -- size before on-phone compression
  consent_status  VARCHAR(20)  NOT NULL CHECK (consent_status IN ('no_people','consent_recorded')),
  withdrawn_at    TIMESTAMPTZ,                 -- C6 "Withdraw" -> off the public site
  withdrawn_by    INT          REFERENCES staff_users(user_id),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- One row per person who consented, for a photo OR a story.
-- Typed names, never a bare yes/no box (decision 6).
CREATE TABLE consent_people (
  consent_id     SERIAL PRIMARY KEY,
  photo_id       INT REFERENCES photos(photo_id) ON DELETE CASCADE,
  entry_id       INT REFERENCES field_entries(entry_id) ON DELETE CASCADE,  -- story consent
  person_name    VARCHAR(120) NOT NULL,
  is_child       BOOLEAN      NOT NULL DEFAULT FALSE,
  guardian_name  VARCHAR(120),
  consented_on   DATE         NOT NULL,
  recorded_by    INT          NOT NULL REFERENCES staff_users(user_id),
  CHECK (photo_id IS NOT NULL OR entry_id IS NOT NULL),
  CHECK (NOT is_child OR guardian_name IS NOT NULL)   -- children need a guardian
);

-- ---------------------------------------------------------------------
-- Lite CRM. A contact is matched by email so repeat submitters become
-- one record with many inquiries.
-- ---------------------------------------------------------------------
CREATE TABLE contacts (
  contact_id     SERIAL PRIMARY KEY,
  full_name      VARCHAR(120) NOT NULL,
  email          VARCHAR(255) NOT NULL UNIQUE,  -- stored lower-case
  phone          VARCHAR(40),
  organization   VARCHAR(160),
  org_role       VARCHAR(120),
  country_region VARCHAR(80)  NOT NULL,
  newsletter_opt_in BOOLEAN   NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE inquiries (
  inquiry_id        SERIAL PRIMARY KEY,
  contact_id        INT          NOT NULL REFERENCES contacts(contact_id),
  inquiry_type      VARCHAR(20)  NOT NULL CHECK (inquiry_type IN ('donor','funder','university','business','volunteer','other')),
  giving_range      VARCHAR(30),                -- donors & funders only
  university_program VARCHAR(160),              -- universities only
  message           TEXT         NOT NULL,
  consent_to_contact BOOLEAN     NOT NULL CHECK (consent_to_contact),
  source_page       VARCHAR(200) NOT NULL,
  status            VARCHAR(20)  NOT NULL DEFAULT 'new'
                    CHECK (status IN ('new','contacted','in_conversation','partner_donor','closed')),
  owner_id          INT          REFERENCES staff_users(user_id),
  first_response_at TIMESTAMPTZ,                -- drives the 5-business-day overdue flag
  ai_reply_generation_count INTEGER NOT NULL DEFAULT 0 CHECK (ai_reply_generation_count >= 0),
  -- Triage: filled by AI on arrival; staff can override (each override is
  -- logged in ai_overrides with the AI's original value, to measure accuracy).
  triage_type       VARCHAR(20),
  triage_pillar_id  INT          REFERENCES pillars(pillar_id),
  triage_value      VARCHAR(10)  CHECK (triage_value IN ('high','medium','low')),
  triage_is_spam    BOOLEAN,
  suggested_owner_id       INT          REFERENCES staff_users(user_id),
  triage_by_staff   BOOLEAN      NOT NULL DEFAULT FALSE,
  ai_draft_reply    TEXT,
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ON inquiries (status);

-- One successful overdue reminder per inquiry (prevents repeat emails).
CREATE TABLE inquiry_overdue_reminders (
  reminder_id   BIGSERIAL PRIMARY KEY,
  inquiry_id    INT NOT NULL UNIQUE REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  recipient_id  INT NOT NULL REFERENCES staff_users(user_id),
  recipient_email VARCHAR(255) NOT NULL,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX inquiry_overdue_reminders_sent_at_idx ON inquiry_overdue_reminders (sent_at DESC);

CREATE TABLE inquiry_pillars (           -- multi-select "pillars of interest"
  inquiry_id  INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  pillar_id   INT NOT NULL REFERENCES pillars(pillar_id),
  PRIMARY KEY (inquiry_id, pillar_id)
);

CREATE TABLE inquiry_support_types (     -- multi-select "type of support"
  inquiry_id   INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  support_type VARCHAR(20) NOT NULL CHECK (support_type IN ('funding','student_projects','mentoring','expertise','in_kind')),
  PRIMARY KEY (inquiry_id, support_type)
);

CREATE TABLE inquiry_notes (
  note_id     SERIAL PRIMARY KEY,
  inquiry_id  INT  NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  author_id   INT  NOT NULL REFERENCES staff_users(user_id),
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE inquiry_extra_contacts (
  extra_id    SERIAL PRIMARY KEY,
  inquiry_id  INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  full_name   VARCHAR(120) NOT NULL,
  email       VARCHAR(255),
  phone       VARCHAR(40),
  org_role    VARCHAR(120)
);

CREATE TABLE ai_overrides (              -- measures AI triage accuracy
  override_id  SERIAL PRIMARY KEY,
  inquiry_id   INT NOT NULL REFERENCES inquiries(inquiry_id) ON DELETE CASCADE,
  field_name   VARCHAR(20) NOT NULL,     -- 'type' | 'pillar' | 'value' | 'spam' | 'owner'
  ai_value     VARCHAR(60),
  staff_value  VARCHAR(60),
  user_id      INT NOT NULL REFERENCES staff_users(user_id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Site management (C5): every edit is a new version; one version per
-- item is 'published'. Fields are JSONB so the form-based editor can
-- serve pages, pillar pages and business profiles with one mechanism.
-- (IS 402 note: JSONB is a pragmatic exception to strict 3NF.)
-- ---------------------------------------------------------------------
CREATE TABLE content_items (
  item_id     SERIAL PRIMARY KEY,
  item_key    VARCHAR(60) NOT NULL UNIQUE,   -- 'home', 'about', 'pillar:education', 'business:3'
  kind        VARCHAR(20) NOT NULL CHECK (kind IN ('page','pillar','business','contact')),
  label       VARCHAR(120) NOT NULL
);

CREATE TABLE content_versions (
  version_id   SERIAL PRIMARY KEY,
  item_id      INT NOT NULL REFERENCES content_items(item_id) ON DELETE CASCADE,
  fields       JSONB NOT NULL,
  status       VARCHAR(10) NOT NULL CHECK (status IN ('draft','published','archived')),
  note         VARCHAR(200),
  created_by   INT NOT NULL REFERENCES staff_users(user_id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_by INT REFERENCES staff_users(user_id),
  published_at TIMESTAMPTZ
);
-- at most one published version per item
CREATE UNIQUE INDEX one_published_per_item ON content_versions (item_id) WHERE status = 'published';

-- ---------------------------------------------------------------------
-- Audit log: who changed or exported what (security requirement).
-- ---------------------------------------------------------------------
CREATE TABLE audit_log (
  audit_id    BIGSERIAL PRIMARY KEY,
  user_id     INT REFERENCES staff_users(user_id),
  action      VARCHAR(40)  NOT NULL,        -- 'entry.approve', 'crm.export', 'user.role_change', ...
  entity      VARCHAR(40)  NOT NULL,
  entity_id   VARCHAR(40),
  detail      JSONB,
  ip_address  VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON audit_log (created_at DESC);
CREATE INDEX audit_log_entity_idx ON audit_log (entity, entity_id);   -- entry history + conflict lookups

-- ---------------------------------------------------------------------
-- Sessions live in Postgres (connect-pg-simple), NOT in server memory:
-- Beanstalk runs several instances behind a load balancer, so an
-- in-memory session would "forget" you when the next request hits a
-- different instance.
-- ---------------------------------------------------------------------
CREATE TABLE "session" (
  "sid"    VARCHAR NOT NULL PRIMARY KEY,
  "sess"   JSON NOT NULL,
  "expire" TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON "session" ("expire");

-- ---------------------------------------------------------------------
-- Public results: begin with the leadership-provided historical baseline,
-- then add approved post-baseline reports. The baseline is attributed and
-- dated separately; it is not fabricated as imported field-entry rows.
-- For employee counts, the latest approved count per project is used.
-- ---------------------------------------------------------------------
CREATE VIEW public_results AS
WITH approved AS (
  SELECT e.*, p.pillar_id
  FROM field_entries e JOIN projects p ON p.project_id = e.project_id
  WHERE e.review_status = 'approved'
),
latest_emp AS (
  SELECT DISTINCT ON (project_id) project_id, pillar_id, employees, entry_date
  FROM approved WHERE employees IS NOT NULL
  ORDER BY project_id, entry_date DESC, entry_id DESC
)
SELECT pl.pillar_id, pl.slug, pl.name, pl.short_name, pl.result_label, pl.result_suffix, pl.sort_order,
  CASE pl.result_metric
    WHEN 'people_served' THEN pl.baseline_value + COALESCE((
      SELECT SUM(a.people_served)
      FROM approved a JOIN projects ap ON ap.project_id = a.project_id
      WHERE a.pillar_id = pl.pillar_id AND a.entry_type = 'people_served' AND a.source = 'field'
        AND (pl.slug <> 'water-shelter' OR ap.name LIKE 'WASH stations%')
    ), 0)
    ELSE GREATEST(pl.baseline_value, COALESCE((SELECT SUM(employees) FROM latest_emp l WHERE l.pillar_id = pl.pillar_id), 0))
  END AS value,
  GREATEST(pl.baseline_as_of, (SELECT MAX(COALESCE(a.reviewed_at::date, a.entry_date)) FROM approved a WHERE a.pillar_id = pl.pillar_id AND a.source = 'field')) AS as_of,
  pl.baseline_value,
  pl.baseline_source,
  (SELECT COUNT(*) FROM approved a WHERE a.pillar_id = pl.pillar_id) AS entry_count
FROM pillars pl
WHERE pl.is_active;
