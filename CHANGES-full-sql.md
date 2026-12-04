# Full SQL script + two migration fixes (12/3 evening)

## New
- `db/srca_full.sql` — ONE script that creates and populates the whole database (all 23 files in /db,
  in order). Tested: run on an empty database it gives exactly the same tables and data as
  `npm run db:reset` (compared with pg_dump), it can be run twice, and the app works on it.
  NEW, EMPTY DATABASE ONLY — it drops every SR&C table first. Never run it on RDS.
- `db/build-full-sql.js` + `npm run db:full` — rebuilds srca_full.sql after any new migration.
- README: one paragraph explaining the file.

## Fixed (these two migrations failed with an error, in db:reset too)
- `db/21_about_sample_profiles_pending.sql` and `db/22_update_about_leadership_intro.sql`:
  added `::text` so to_jsonb() knows the type ("could not determine polymorphic type").
- `db/21`: its last statement only ever filled ONE of the nine sample-profile fields
  (an UPDATE ... FROM VALUES changes each row once). Now fills all blank ones in one change.
Both are still safe to run more than once and still skip anything staff have edited.

## RDS
If 21 or 22 were run on RDS before this fix, they stopped at the error and changed nothing.
Run the fixed 21 and then 22 once each.
