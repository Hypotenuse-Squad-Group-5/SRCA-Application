# SR&C runbook: common tasks, step by step

For whoever looks after the site. Staff tasks (inquiries, field reports,
website content) are in the admin guide at **/admin/help**. Full AWS setup is
in [DEPLOYMENT.md](../DEPLOYMENT.md); this page is the short "how do I…" list.

Live site: Elastic Beanstalk app `src-web-app`, environment `Src-web-env`
(us-east-1), RDS PostgreSQL, photos in S3 bucket `srandc-photos-team2-05`,
email through Amazon SES. All times in the admin site are Honiara time.

---

## Accounts and sign-in

**Add a staff member** — Admin → Users → *Add a staff member*. Pick the smallest role
that fits (viewer < field < editor < admin). They get a temporary password
(72 hours) and set up their own password and authenticator app at first sign-in.

**Someone forgot their password or lost their phone** — Admin → Users →
*Reset password + authenticator* next to their name → confirm. Give them the
temporary password in person or by phone, never by email.

**Nobody can get into Admin** (e.g. every admin lost their phone) — from a
machine that can reach RDS, with the same `DB_*` settings as Beanstalk:
`npm run reset-login -- <username> --new-app`. It changes that one account only
and prints a temporary password once. (DEPLOYMENT.md §10)

**Someone leaves** — Admin → Users → untick *Active*. Their history stays;
they're signed out everywhere.

---

## Deploying a change

1. Merge the pull request into `main` on GitHub. The GitHub Action deploys it
   to Beanstalk (about 3–5 minutes). Watch Beanstalk → Events until *Health: Ok*.
2. **If the PR added a `db/NN_….sql` file:** take a manual RDS snapshot first
   (RDS → Actions → Take snapshot), then run **only that new file** once in
   pgAdmin against RDS. Never run `01_schema.sql` or `srca_full.sql` on RDS —
   both drop every table.
3. **If field-app files changed:** check `VERSION` in `public/sw.js` was bumped,
   or phones keep the old app.
4. Open the live site in a private window (or press Ctrl+Shift+R) and click
   through: home, Contact, sign in to Admin, open the field app.

**Undo a bad deploy** — Beanstalk → Application versions → pick the last good
version → Deploy (about 2 minutes). Then revert the PR in GitHub. (DEPLOYMENT.md §13)

**Check which migrations RDS already has** — there's no tracking table, so look
for each one's change, e.g. `SELECT to_regclass('hidden_library_photos');`
(empty = migration 25 not run yet).

---

## When something is wrong

**Read the logs** — Beanstalk → Logs → *Request logs* → *Last 100 lines* →
Download. The app's own messages are in the `web.stdout.log` part. Ignore the
"CloudWatch isn't enabled" note.

| You see | Look for in the log | Usually means | Fix |
|---|---|---|---|
| Field app stuck on "Waiting", says the office couldn't store photos | `[photos] save failed: AccessDenied` | The server isn't allowed to use the S3 bucket | IAM → Roles → `aws-elasticbeanstalk-ec2-role`: allow `s3:PutObject`, `s3:GetObject` on `arn:aws:s3:::srandc-photos-team2-05/*` and `s3:ListBucket` on the bucket. Check for stray spaces in the ARNs. |
| Inquiry emails don't arrive | `[mailer] SES failed … not authorized to perform 'ses:SendEmail'` | Same role can't send email | Add `ses:SendEmail` and `ses:SendRawEmail` to the role |
| Emails arrive for some people only | `Email address is not verified` | SES sandbox: only verified addresses get mail | Verify the address in SES → Identities, or request production access |
| Everyone gets "too many attempts" | `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` | `NODE_ENV` isn't `production`, so every visitor looks like one person | Beanstalk → Configuration → Environment properties: `NODE_ENV=production` |
| A page looks like an old version after a deploy | — | Your browser kept old CSS (cached up to 7 days in production) | Ctrl+Shift+R, or a private window |
| Admin → Content or Photo library errors | `relation "…" does not exist` | A migration wasn't run on RDS | Run the missing `db/NN_….sql` file (DEPLOYMENT.md §3 lists them) |
| Site down, health "Severe" | `Error: connect` / `password authentication failed` | Database unreachable or secret changed | Check RDS is *Available*, the security group, and the Secrets Manager values |

---

## Backups

**Before any risky change:** RDS → `srandc-db` → Actions → Take snapshot.

**Restore test (before handoff, then every 6 months):** DEPLOYMENT.md §12 —
restore to a new instance `srandc-db-restore-test`, compare the row counts,
write down the date and counts, then **delete** the test instance.

**Photos** are in S3, not in the database backup. Turn on S3 versioning if SR&C
wants deleted photos to be recoverable.

---

## Data tasks

**Export inquiries (CRM)** — Admin → Inquiries → filter if needed → *Export CSV*
(admins). The export is recorded in Staff activity.

**Import old spreadsheet records** — Admin → Import (admins). Upload the CSV,
check the preview, then confirm. Imported rows arrive as **pending** reports: review them like field reports before they count on the public site.

**Measure the team OKR** — Admin → Metrics → *Team OKR* panel. The same
queries are in `docs/okr-measurement.sql` for pgAdmin (read-only, safe on RDS).

**Rebuild a local database from scratch** — `npm run db:reset` (localhost only),
or run `db/srca_full.sql` on an empty database. After adding a migration, run
`npm run db:full` to rebuild that file.

**Move photos saved on a server's disk into S3** (only if `S3_BUCKET` was
added after photos were already uploaded) — run `npm run photos-to-s3` once on
the server.
