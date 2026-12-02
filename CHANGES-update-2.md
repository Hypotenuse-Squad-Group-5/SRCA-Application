# Update 2: edit consent, consent register export, field polish, local-date fix

**Baseline:** your current `main` (SRCA-Application-main, Dec 1 evening), including the team's
conflict-tracking work and the AWS deploy workflow. **Already merged — safe to drag in.**

## Merged with the team's changes (no conflicts)
Two files were changed both by the team and by this update, in different parts of each file.
They were combined with a three-way merge; **both sides are kept**:
| File | Team's change (kept) | This update's change (added) |
|---|---|---|
| `routes/fieldApi.js` | Conflict detect/resolve audit logging, `/conflict/resolve` endpoint, fuller `serverCopy` | Date helper import + 3 date fallbacks use Honiara's date |
| `views/admin/entry.ejs` | "Field worker conflict — action needed" banner | "Edit consent" link under each photo |

Every other team change (`base.css`, `public.css`, `conflict.js`, `admin/entries.js`, `admin/entries.ejs`, `.env.example`, `.github/workflows/`) is **not touched** by this update.

## Restored: `db/reset.js`
`db/reset.js` was missing from `main`, but `package.json` still runs it (`npm run db:reset`), so the command
fails on a fresh clone. It's included here unchanged from the original. **Please commit it.**

## Note: service worker version
The team's `public/js/field/conflict.js` change is a field-app file, so phones needed a new `VERSION` in `public/sw.js`.
This update bumps it to `srca-field-v3`, which covers both the team's change and this one.
**Database changes: none.** No SQL to run. **No new packages**, so no `npm install` needed.

## How to apply
1. On a new branch (e.g. `feature/consent-editing`), drag the folders in this zip over the project folder and replace when asked.
2. Restart the server. Phones/browsers with the field app pick up the new field files automatically (service worker version is now `srca-field-v3`).

## What changed (10 files + restored `db/reset.js`)

### New (1)
| File | What it is |
|---|---|
| `views/admin/consent-edit.ejs` | Edit-consent screen for one photo or story: fix people, add/remove people, change status, plus change history |

### Modified (9)
| File | Change |
|---|---|
| `routes/admin/stories.js` | **Edit consent** (GET/POST `/admin/stories/photo/:id/consent` and `/story/:id/consent`), **consent register CSV** (`/admin/stories/export.csv`, admins only, logged). Withdraw routes now use the shared editor check. |
| `views/admin/stories.ejs` | "Edit consent" / "View consent" on every row; "Export consent register (CSV)" button for admins |
| `views/admin/entry.ejs` | "Edit consent" link under each photo on the entry review screen |
| `public/css/admin.css` | Styles for the edit-consent screen |
| `lib/format.js` | New `honiaraToday()` and `latestToday()` date helpers (see bug fix below) |
| `routes/fieldApi.js` | Fallback dates use Honiara's date instead of UTC |
| `public/js/field/new-entry.js` | **Bug fix:** "today" now uses the phone's local date |
| `public/css/field.css` | Filter buttons wrap on wide screens (swipe on phones, no visible scrollbar); "✓ All" spacing fixed on chips and type tiles |
| `public/sw.js` | `VERSION` bumped to `srca-field-v3` (field files changed) |

## Consent editing rules (as agreed)
- **Who:** admins and editors. Viewers can open the page read-only.
- **What:** fix a name, guardian or date; add a missed person; remove a person; change a photo from "No people" to "Consent recorded".
- **Same rules as the field app:** typed names, a guardian's name for every child, no future dates.
- **Can't remove the last person** from a photo with recorded consent. Use **Withdraw** instead, so the public site updates and the reason is logged.
- **Withdrawn items are locked** (view only), kept for SRCA's records.
- **History:** every save writes the before and after values, plus an optional "why," to the audit log. The edit screen shows that history. No database change needed.

## Consent register export
- **Admins only** (editors and viewers get "Not allowed"). Every export is recorded in the audit log, because the file contains beneficiaries' names.
- **One row per person.** Photos marked "No people" get one row each, so every photo is accounted for. **Withdrawn items are included** with the date and who withdrew them.
- **Columns:** Type, Item, Field entry, Project, Entry date, Review status, Consent status, Person, Child, Guardian, Consented on, Recorded by, Withdrawn on, Withdrawn by, On public site.
- **CSV-injection safe:** a name like `=HYPERLINK(...)` is neutralized so Excel won't run it.

## Bug fix found during testing: dates
The field app took "today" from UTC. In the Solomon Islands (UTC+11) that means **yesterday's date for every entry made before 11 AM**. It now uses the phone's own date. On the server, "today" means Honiara's date, and "not in the future" checks allow for any time zone (up to UTC+14), so no real date is refused.

## Tested
- Consent edits: fix typo ✓ · child without guardian refused ✓ · child with guardian added ✓ · future date refused ✓ · remove a person ✓ · removing the last person refused (points to Withdraw) ✓ · names on a "No people" photo refused until status changes ✓ · "No people" → "Consent recorded" with a name ✓ · story consent edit ✓ · viewer can view but not save ✓ · withdrawn item locked ✓ · history shows before/after and the note ✓
- Export: admin 200 with all photos/stories, withdrawn marked ✓ · editor 403 ✓ · logged ✓ · formula neutralized ✓
- Tested on `main` + this update: airplane acceptance test (10/10, no duplicates, correct local dates), API edge cases (12/12), consent edits and export, and the **team's conflict feature** end to end (409 on an old version → admin banner and list badge → "Keep office version" resolves → banner clears; resolving twice is refused).
- Accessibility (axe, WCAG 2.2 AA): 31 screens including the new ones, 0 violations.
