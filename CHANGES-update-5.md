# Update 5: Two logins, Public metrics page, field-entries CSV, footer fix

**Baseline:** the merged 4b you uploaded (main + 4b). **No database changes.** Restart the server afterwards.

## 1. Two separate logins
Both are linked at the bottom of every public page: **Field login · Admin login**.

| | Field login (`/field/login`) | Admin login (`/login`) |
|---|---|---|
| Field staff | ✓ go to the field app | ✗ "This is the admin login for office staff. Field staff: sign in with the Field login in your field app." |
| Admin | ✓ go to the field app | ✓ go to the admin site |
| Editor / viewer | ✗ "This account can't use the field app." | ✓ go to the admin site |
| Link to the other login | none (field workers never need the office side) | "Recording work in the field? Go to the field login" |

- A wrong-door sign-in is turned away right after the password, before the 6-digit code, so nobody wastes a code. Each one is recorded in the audit log (`auth.wrong_door`).
- In the admin sidebar, "Open the field app" (which looped back to the login page) is now **Field login**.
- Files: `routes/auth.js`, `views/auth/login.ejs`, `views/partials/public-bottom.ejs`, `views/partials/admin-top.ejs`

## 2. Admin page for the public metrics (new): **Admin → Public metrics**
- **The numbers:** each public number, with the wording donors see, its "as of" date and how many approved reports it comes from, plus a link to the public page.
- **How it's counted,** in plain words. For example, jobs use each project's *latest* employee count, so monthly reports don't count the same workers twice.
- **Waiting for review:** "1 report waiting (5 more people, not counted yet)", with a **Review them** button that opens the pending entries for that pillar.
- **By project:** what each project adds to the number, its approved and pending reports, and when it was last approved. Each project links to its entries.
- **People served each month:** a small bar chart of the last 6 months (approved reports only).
- **Change the wording** (admins and editors), e.g. "local jobs" → "local jobs created". It shows on the public site straight away and is saved in the audit log. The numbers themselves still can't be typed in.
- **Export breakdown (CSV)** (admins only, audit-logged).
- Files: `routes/admin/metrics.js` (new), `views/admin/metrics.ejs` (new), `routes/admin/index.js`, `views/partials/admin-top.ejs` (sidebar), `public/css/admin.css`

## 3. CSV export of field entries
- **Field entries → Export CSV** (admins only). It downloads exactly what the current tab and filters show, with no 300-row limit.
- **What's included:** date, status, project, place, pillar, the numbers, the note, who recorded it, photos received, GPS, who reviewed it and why, and open conflicts.
- **Left out on purpose:** story text and the names of people in stories and photos. Those are in the consent register export under Stories & consent.
- The export is audit-logged (`entry.export`). A shared helper, `lib/csv.js` (new), does the formula-safe quoting, so it's ready for future exports.
- Files: `routes/admin/entries.js`, `views/admin/entries.ejs`, `lib/csv.js`

## 4. Footer stays at the bottom
On short pages (Our Work, Privacy…) the footer now sits at the bottom of the window instead of floating mid-screen. Long pages are unchanged. File: `public/css/public.css`

## Tested
- **New checks (24):**
  - every login rule in the table above, plus the footer and sidebar links;
  - metrics page, pending numbers, label change showing on the home page, permissions;
  - both CSV exports (columns, filters, viewer blocked, audit log).
- **Regression:**
  - airplane test 10/10, 0 duplicates;
  - the field app's own checks, and the reject/undo and far-location checks;
  - every form submitted (85, 0 server errors);
  - accessibility check on 40 screens including the new metrics page: 0 violations.
