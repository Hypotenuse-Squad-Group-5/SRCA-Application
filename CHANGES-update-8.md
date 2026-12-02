# Update 8: security review fixes, finished MFA set-up, contact page, Get Involved buttons

Built on top of update 7 and your main from 12:58. **Drag in the whole zip. It
includes everything from updates 6 and 7**, so you don't need them separately.

## ⚠ Do these BEFORE you merge (the live site will refuse the demo logins)

The live site now refuses the published demo sign-in (`Intex2026!` plus the shared
key). That was the review's Critical finding: anyone who had read the README could
sign in as admin. Your AWS site still uses those accounts, so do this first, on the
**live site, while it's still running the old version**:

1. Sign in as `admin` → **Admin → Users**.
2. For every account you'll use on Friday (admin, plus joseph/peter if you demo the
   field app), click **New password + authenticator**. Write down the temporary
   password and add the key to the phone that will be used for that account.
   Do **admin last**.
3. Then merge. Those accounts keep working.

Locked out anyway? Add the Beanstalk environment property `ALLOW_DEMO_LOGINS` = `yes`,
reset the accounts, then remove it. (DEPLOYMENT.md step 10 has the details.)

**Also before merging:**
- Run `db/09_account_security.sql` on RDS. It only adds columns and is safe to re-run.
  Run `db/08_business_profiles.sql` too if you haven't yet. `npm run db:reset` does both locally.
- Add the environment property `DB_SSL_CA` = `/etc/pki/rds/global-bundle.pem`
  (with `UPLOAD_DIR` from update 7).
- Copy **both** hidden `.ebextensions` files: `uploads.config` and the new `rds-ca.config`.
- `npm install` locally: there's one new package, `qrcode`, for the set-up QR code.

Teammates' laptops: nothing changes. Demo logins and the `123456` code still work
locally.

## MFA: what "finished" means now

| Before | Now |
|---|---|
| The admin saw each person's password **and** authenticator key, forever | The admin sees only a **temporary password**. It works for 72 hours and is shown once. |
| The key was typed in by hand; one typo locked the person out | At first sign-in the person **chooses their own password**, **scans a QR code** (or taps "Add to the authenticator app on this phone"), and types one code to prove it works. Nothing is saved until it does. |
| Nobody could change their own password | **Change password** in the admin menu, and **Account → Change my password** in the field app. Other devices are signed out. |
| Unlimited code guesses with a stolen password | 5 wrong codes and you start over. The code step expires after 5 minutes. Failed tries are limited per address *and* per username. |
| One admin who lost their phone had no way back in | `npm run reset-login -- <username>` gives a temporary password from any computer that can reach the database |

**Reset buttons** in Admin → Users:
- **Reset password**: keeps their authenticator app.
- **Reset password + authenticator**: for a lost phone.

Both sign the person out everywhere. Admins can't reset themselves; they use Change password instead.

## Every finding in the review, and what changed

| ID | Fix | Where |
|---|---|---|
| C1 | Demo sign-in refused on the live site, with an emergency override. A start-up log line names any demo accounts. Admin → Users flags them "! Demo sign-in". Set-up flow above. | `lib/accounts.js`, `routes/auth.js`, `routes/admin/users.js` |
| H1 | No photo uploads to approved or rejected entries (409 `locked`). Public pages, the map and `/media/photo` only show photos that existed when the entry was approved. | `routes/fieldApi.js`, `routes/public.js`, `routes/impactMapApi.js` |
| H2 | `?fresh=` is now a one-time code tied to that sign-in, so typing `/field?fresh=1` does nothing. A waiting offline sign-out is finished as soon as the login screen has signal. Field sign-ins last 30 days idle and 60 days at most (was 90). | `routes/auth.js`, `routes/fieldApi.js`, `public/js/field/sync.js`, `login.js`, `lib/auth.js` |
| H3 | Role and active status are re-read from the database on every request. Changing a role, deactivating someone or resetting them signs them out everywhere. | `lib/auth.js`, `routes/admin/users.js` |
| M1 | The CSRF skip for file uploads now applies only to the two real upload routes. Token compare is constant-time. | `lib/csrf.js` |
| M2 | Visitor address read safely behind the load balancer and can't be faked. Limits per username and per account for codes. Only failed tries count, so a shared office address isn't locked out. | `app.js`, `routes/auth.js` |
| M3 | The server checks consent names: a name for everyone, a guardian for every child, real and not-future dates. Applies to stories and photos. | `routes/fieldApi.js` |
| M4 | Field notes removed from the public map, the map API and the map page script. | `routes/public.js`, `routes/impactMapApi.js`, `public/js/impact-map.js` |
| M5 | On sign-out, or when a different person signs in, the phone deletes work that's already on the server. Unfinished drafts are never deleted. | `public/js/field/sync.js` |
| L1 | The `123456` shortcut works only with NODE_ENV not production **and** a local database | `lib/auth.js` |
| L2 | No guessable fallback session key in production: random key plus a loud log line | `app.js` |
| L3 | Content-Security-Policy allows only `unpkg.com/leaflet@1.9.4/`, not all of unpkg | `app.js` |
| L4 | Half-finished sign-ins expire (5 minutes; 15 for first-time set-up) | `routes/auth.js` |
| L5 | Temporary password shown once, for up to 10 minutes, then removed from the session. The admin never sees an authenticator key. | `routes/admin/users.js` |
| L6 | The public form no longer overwrites a saved contact. What was typed is kept on the inquiry, and staff see "Sent with different details". | `routes/public.js`, `views/admin/inquiry.ejs`, migration 09 |
| L7 | One `isLocalPath()` check for redirects and "Seen on" links: blocks `//`, `/\`, backslashes and control characters | `lib/format.js` |
| L8 | Uploads must really be JPEG or WebP (checked by the file's first bytes). At most 30 photos per entry. | `routes/fieldApi.js` |
| L9 | CSV guard also covers a leading tab or carriage return (all 3 exporters) | `lib/csv.js`, `inquiries.js`, `stories.js` |
| L10 | The exchange-rate answer is validated; a bad answer falls back instead of crashing | `lib/fx.js` |
| L11 | RDS certificate verified when `DB_SSL_CA` is set; `.ebextensions/rds-ca.config` downloads the bundle | `lib/db.js` |
| L12 | Sign-in errors go to the error page instead of crashing Node. Unknown usernames take as long as wrong passwords. Missing ids give a message, not a 500. The importer no longer shows raw parser errors. **Approve, reject and edit apply only to the version on screen.** | several |

**Not done, on purpose:**
- **Re-encoding photos on the server (L8).** It needs a native image library on
  Beanstalk. The phone already re-encodes photos, which strips GPS, and the server now
  checks the file type.
- **Dropping thumbnails right after upload (M5).** The edit screen still uses them;
  they're deleted at sign-out instead.
- **The viewer role seeing beneficiary names (the review's design note).** That's
  SR&C's call. Add it to the handoff questions.

## Other changes
- **Contact page:**
  - No more "[Name TBD]". The site shows the role ("Partnerships, Honiara office")
    until SR&C adds names in Site content. The footer does the same.
  - The people are now a clean list with a big phone number and Call / Text / WhatsApp / Email.
  - New quick facts: email, office, time zone, reply time.
  - The form starts with "what happens next" in three steps.
- **Get Involved:** the three yellow buttons now line up.
- **Admin help:** a section on users and passwords.

## Database
`db/09_account_security.sql`: new columns only.
- `staff_users.must_change_password`
- `staff_users.temp_password_expires_at`
- `staff_users.password_changed_at`
- `inquiries.submitted_details`

Safe on RDS, and safe to re-run. Existing accounts keep working exactly as before.

## Field app
The cache version is bumped to **`srandc-field-v8`**. Phones pick up the fixes the
next time the app opens with signal.

## Tested
- **New `sec8_test` (63 checks, all pass).** It re-runs every Check from the review
  against localhost and records "safe". It also covers the whole set-up flow with real
  authenticator codes, and starts a second production-mode server for the C1, L1 and L2 checks.
- **New `br8_test` (browser, 5 checks).** Offline sign-out, then `/field?fresh=1`,
  lands on the login page. The old session is closed. A shared phone keeps only
  unfinished drafts.
- **All the earlier suites still pass.** That includes the airplane test (10/10),
  accessibility (0 issues on 45 screens) and the form smoke test (0 server errors).
- Two older checks now report differently, as expected:
  - the service worker is now v8;
  - the entries-CSV row count depends on your teammate's smaller sample data.
