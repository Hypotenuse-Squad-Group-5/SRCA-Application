# Update 17 — OKR panel, Honiara times, hide built-in photos, docs (Thu 12/3 night)

## SQL for RDS
- **`db/25_hidden_library_photos.sql`** (was numbered 23; renumbered because your teammates' 23 and 24 came first) — one new table (hide built-in photos). Changes nothing
  existing; safe to run twice. Without it the site still works; only "Hide" shows a message.
- If not run yet: 15–22 (use the fixed 21 and 22). Next migration = 26.
- `db/srca_full.sql` rebuilt (now 26 files).

## Code
- **Admin → Metrics → Team OKR** (`lib/okr.js`): KR1 complete vs incomplete field reports per two
  weeks; KR2 approved reports reaching the website per month. Measured from existing data, Honiara
  calendar. Same queries for pgAdmin: `docs/okr-measurement.sql` (read-only).
- **Honiara time everywhere in admin** (`lib/format.js`): times show as "Dec 3, 3:15 PM (Honiara)";
  dates use the Honiara calendar. Before, admin showed the server's UTC clock. Field app unchanged
  (it uses the phone's clock).
- **Content → Photo library**: new "Built-in photos" section. *Hide* takes a built-in photo out of
  every photo picker (pages already using it keep it; *Show in choices* undoes). Uploaded photos
  still *Remove* as before. Audited.

## Docs
- `/admin/help` (admin guide): photo library, pillars, add a business, Metrics + OKR, Honiara times.
- **New `docs/RUNBOOK.md`**: common tasks — accounts, deploying, migrations, undoing a deploy,
  reading logs (with today's S3 / SES / NODE_ENV / cache problems and fixes), backups, exports.
- README: S3 and SES are live (was "later"/"logs to console"), migrations up to 23, link to the
  runbook, refreshed "Known gaps" (fictional sample people listed).
- DEPLOYMENT §3: migrations 20–23 and the one-file `srca_full.sql` option.

## Merge with your 10:01 PM main (final pass fixes)
- Your teammate's time change (each viewer sees their own device's time zone) is kept; my Honiara
  version was dropped. Admin guide text matches. OKR months still follow the Honiara calendar.
- **Migration renumbered:** mine is now `25_hidden_library_photos.sql` (your 23 and 24 came first).
- `23_crud_archive_controls.sql` made safe to re-run (ADD COLUMN / CREATE INDEX IF NOT EXISTS).
  It failed with "already exists" on a second run before.
- **Withdrawn reports were still public in some places.** Migration 24 removed them from the results
  view, but the Impact Map (photos, latest update, report counts), Metrics breakdown, Projects list
  counts, AI donor-update source data and the OKR still counted them. All now skip withdrawn reports.
- Field app files changed in your main, so the service worker is bumped to **v13** (phones update).
- `db/srca_full.sql` rebuilt from all 26 files.
