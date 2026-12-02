# Branch: `feature/admin-bulk-filters`

**Built on and merged with:** your current `main` (Dec 1, ~9 PM: logo, About-us menu, Help page). Safe to drag in.
**Database changes: none. No new packages.** Shares **no files** with `feature/photo-removal-request`.
**Merge this branch first:** it fixes the inquiry Status/Owner save bug that exists on `main` today.

## Merged with the team's latest changes
`public/css/admin.css`: the team added the Help-bar styles at the end of the file, and this branch added the bulk/filter styles at the end too. **Both are kept.**

## How to apply
Create the branch from `main` (after update 2 is merged), drag the folders in this zip over the project, replace when asked, restart the server.

## Files (7, all modified)
| File | Change |
|---|---|
| `routes/admin/entries.js` | Filters for the field-entry list + `POST /admin/entries/bulk-approve`. The team's conflict check is kept (now shared by the list, detail page and bulk approve). |
| `views/admin/entries.ejs` | Filter panel, checkboxes + "Approve selected" (Pending tab, editors/admins), tab links keep filters |
| `routes/admin/inquiries.js` | Quick views, received-date range, sortable columns, `POST /admin/inquiries/bulk`. **Bug fix**, see below. |
| `views/admin/inquiries.ejs` | Quick-view buttons, date fields, sortable headings, checkboxes + bulk action bar |
| `public/js/admin.js` | Select-all, live "N selected" count, bulk buttons enable only when something is ticked |
| `public/css/admin.css` | Styles for the bulk bar, quick views, sort links, filter panel (team's Help-bar styles kept) |
| `routes/fieldApi.js` | **Fix:** simultaneous uploads of the same new entry (see below) |

## Field entries: what's new
- **Filters** (combine with the status tabs; they live in the URL, so a filtered view can be bookmarked): search notes and stories, project, pillar, recorded by, source (field app / imported), entry date range.
- **Bulk approve** on the Pending tab. It uses the same rules as approving one entry, and **skips and names** any entry that is still waiting for photos, has an open phone conflict (the worker still has to choose a version), or is no longer pending. Each approval is in the audit log (`via: bulk`).
- Entry type and location stay non-editable on purpose: changing them would quietly move where results are counted.

## Inquiries: what's new
- **Quick views:** All open · My open · Unassigned · Overdue · New · Everything.
- **Received-date range** (in Honiara time) and a **"Me"** owner option.
- **Sortable columns:** Received, Name, Type, Likely value, Status, Owner (click again to reverse).
- **Bulk actions** (editors/admins): assign owner (or unassign), set status, mark spam, mark not spam. Every change is audit-logged per inquiry; spam changes are also recorded as AI overrides, like single overrides. Field workers can't be made owners.
- **CSV export** follows whatever filters/view/sort are on screen.

## Bug fix found while testing (existing since the first build)
Saving **Status / Owner on a single inquiry** returned "Something went wrong": Postgres couldn't tell whether a value was `text` or `varchar`. Fixed with an explicit type, in both the single save and the new bulk action.

## Fix found while testing: simultaneous uploads
If a phone uploaded the same new entry twice at the same instant (it can happen when the app reconnects while a screen is reloading), both requests tried to create it. The database refused the second, so **nothing was ever lost or duplicated**, but that request failed with a server error and the phone had to retry. The create step is now idempotent (`ON CONFLICT DO NOTHING`). Stress test: 8 simultaneous uploads → all answered normally, exactly one row.

## Tested
Filters alone and combined · bulk approve (approved 17, correctly skipped the photo-waiting and conflicted entries, public results updated) · viewers can't bulk-act (403, and no checkboxes shown) · quick views · date range · sort asc/desc by name and value · bulk assign/status/spam with audit + AI-override rows · field-worker owner refused · export with "My open" · single status save fixed · **every admin form submitted with no server errors** · on `main` + both branches: airplane acceptance test, API edge cases, shared-phone test, team conflict feature all pass · accessibility (axe, WCAG 2.2 AA): 37 screens incl. the new Help page and menu, 0 violations.
