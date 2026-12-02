# Branch: `feature/photo-removal-request`

**Built on and merged with:** your current `main` (Dec 1, ~9 PM: logo, About-us menu, Help page). Safe to drag in.
**Database change: yes, one new table.** **No new packages.** Shares **no files** with `feature/admin-bulk-filters`.
Best merged **after** `feature/admin-bulk-filters` (which fixes an inquiry bug on `main`), but either order works.

## Merged with the team's latest changes (no conflicts, both sides kept)
| File | Team's change (kept) | This branch (added) |
|---|---|---|
| `routes/admin/index.js` | `/admin/help` route | Removal-request count for the dashboard |
| `views/partials/public-bottom.ejs` | New logo in the footer | "Remove a photo or story" footer link |
| `public/css/public.css` | Logo, About-us dropdown and footer-logo styles | Dark-gold text for eyebrows, results-band text color |

## How to apply
1. Create the branch from `main` (after update 2 is merged), drag the folders in this zip over the project, replace when asked.
2. **Local database:** run `npm run db:reset` (it now runs `01`, `02` and the new `03`). Everyone on the team does this after pulling.
3. **AWS RDS (once, when this branch reaches `main`):** open pgAdmin connected to RDS → Query Tool → run `db/03_removal_requests.sql`. It only **adds** the new table; it changes no existing table or data, and running it twice is harmless. **Do not** run `db:reset` against RDS.

## Database: `db/03_removal_requests.sql` (new)
New table `removal_requests`: who asked, how to reach them (**email or phone required**, enforced by the database too), who is in the item (themselves / their child / family / other), photo or story, where they saw it, description, status (`new`, `in_progress`, `done`, `not_found`), staff notes, the photo/story staff matched it to, and timestamps.
`db/01_schema.sql` gets one line: `removal_requests` added to its `DROP` list so a local reset starts clean.

## Files (18)
**New (5):** `db/03_removal_requests.sql`, `views/public/remove-request.ejs`, `views/public/remove-thanks.ejs`, `views/admin/removal-requests.ejs`, `views/admin/removal-request.ejs`

**Modified (13):**
| File | Change |
|---|---|
| `routes/public.js` | `GET/POST /privacy/remove`: form, validation, rate limit (5/hour/IP), honeypot, confirmation + staff alert (logged by the dev mailer, like inquiries) |
| `views/public/privacy.ejs` | "Ask us to remove a photo or story" button (the policy already promised this) |
| `views/partials/public-bottom.ejs` | Footer link: "Remove a photo or story" |
| `views/public/home.ejs`, `views/public/pillar.ejs` | "Is this you? Ask us to remove it" under stories and photos (pre-fills which page and photo/story) |
| `routes/admin/stories.js` | Removal request list + detail + save. Matching + "Withdraw it now" withdraws the item and closes the request in one step. |
| `views/admin/stories.ejs` | Banner: "N open removal requests" with a link |
| `routes/admin/index.js`, `views/admin/dashboard.ejs` | Dashboard card: open removal requests (red when any are waiting) |
| `db/01_schema.sql` | See above |
| `app.js` | **Hardening:** a POST with no body no longer crashes a form handler (Express 5 leaves `req.body` undefined). This also fixed the same hidden crash in the existing contact form. |
| `public/css/base.css`, `public/css/public.css` | **Accessibility fix for the new palette**, see below |

## How staff use it
Admin → **Stories & consent** → banner → **Removal requests** → open one → the page lists **everything on the public site right now** (photo thumbnails and stories, with consent names) → pick the match → tick **"Withdraw it now"** → Save. The item leaves the public site immediately, the request is marked done, and both steps are in the audit log. Requests older than **2 business days** (what the form promises) show as overdue. Viewers can read but not change.

## Accessibility fix (team palette)
With the new gold accent, the small uppercase labels above headings ("eyebrows") used **gold as text**: 1.4–1.6 : 1 contrast, where WCAG AA needs 4.5 : 1 (5 public pages failed). Added `--c-sunset-text: #7A5A00` (dark gold, 5.6–6.4 : 1) for **text only**. Gold stays the accent for buttons, borders and highlights. The small text in the green results band also changed to the green-tint token (4.4 → 5.0 : 1).

## Tested
Migration on an existing database with data (adds the table, touches nothing else), run twice (harmless), via reset · DB rejects a request with no email and no phone · links on footer, privacy, home story, pillar photos · pre-fill from links; unsafe `from` values ignored · empty submit shows 6 clear errors (no crash) · no email or phone → clear error · valid request → thank-you page · honeypot → no row · rate limit → 429 · dashboard card + stories banner · withdraw with nothing picked → clear message · pick story + withdraw → story gone from the home page, request done, audit logged · viewer read-only (403 on save) · **every admin form submitted** (alone, the only errors are the existing inquiry-status bug that `feature/admin-bulk-filters` fixes) · on `main` + both branches: all tests pass, 0 server errors · accessibility (axe, WCAG 2.2 AA): 37 screens incl. the new Help page and menu, 0 violations.
