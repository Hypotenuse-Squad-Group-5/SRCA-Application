# Update 11 (Push B): every page's words and photos in Content, Review & publish, and the B list

Built on main from 12/2 at 6:59 PM, and **includes update 10 and update 9**.
- If you already merged update 10, drag this zip on top. It overwrites the same files and adds the new ones.
- If you didn't, drag only this zip.

## Database: run once on RDS

| File | What it does | Safe to re-run? |
|---|---|---|
| `db/10_reusable_staff_email.sql` | (update 9) a turned-off account's email can be reused | Yes |
| `db/11_content_drafts.sql` | One draft per page, version numbers, new content pages, removes "[Name TBD]" from saved contact people | Yes |

Migration 11 only adds columns, rows and an index. It never deletes content.

**Order matters:** run 11 **before** the new code goes live. The new Content screens use its columns.

## Content: everything on the public site is editable
- **Every public page's text and photos now live in Admin → Content.** That covers Home, About, Our Work, every pillar, Our Businesses, every business, Impact Map, Accountability, Get Involved, Contact (with its thank-you page), Privacy, Accessibility, Report an issue and the removal form, plus a "Whole site" item for the footer and "Who we help".
- **Boxes match the page.** They're grouped under the page's own headings, in page order, and each one starts with exactly what the page shows. Before going live, every page was checked word for word against the old site: only the intended About reorder differs.
- The "[Name TBD]" mismatch is fixed. The saved contact people no longer contain it (migration 11), so the editor and the page agree.
- **Photos:**
  - Every photo slot has *Choose a different photo*, a grid of the site's photo library with thumbnails.
  - Pillar galleries are a pick-several grid.
  - Uploading new photos to the library comes in Push C (it needs S3).
- **Formatting without HTML:** `**bold**` and `[link text](/page)`. The long pages also take `## Heading`, `- list`, `~ small print` and button links. Everything is escaped. Unsafe links (e.g. `javascript:`) are dropped.
- Form questions on Contact and the removal form are part of the forms, not Content.
- Pillar names, summaries and program areas still come from SR&C's project list, not Content.

## Content: drafts and publishing
- **One draft per page.** Save updates that draft instead of making a new version each time.
  - Save is greyed out until something changes.
  - If you change everything back to what's live, the draft disappears.
- Changed boxes are marked **"Changed, not live yet"**, with a "What's live now" peek.
- **Review & publish**, the new screen at Content → Review & publish:
  - It lists every page with unpublished changes.
  - It shows exactly what changed: removed words struck through in red, added words highlighted in green, and photo swaps side by side.
  - Untick any page you're not ready to publish, then **Publish ticked pages**.
- **Version numbers per page** (v1, v2, …). They only go up when a page is published.
- *Copy into my draft* brings back an older version. *Throw away draft* drops unpublished changes.
- Viewers can look but not save or publish (the server enforces it too).

## About (Our story)
- **Desktop:** the story is on the left. **Our values** are on the right, with **Current partners** (and Legal status) right under them.
- **Phones:** values come first, then "Who we help" and the story, then partners after "How the organization operates".
- **Icons** for each value (book, heart, shield, sprout, home) and each partner (church, school, charity, globe). They're picked from the name, so new entries get a sensible icon.
- Fixed the extra gap between "Who we help" and "Our history".

## Fixed photo frames everywhere
- Every photo frame has a set shape and crops the photo to fit, so a tall or odd-sized photo (like the 4th "at a glance" slide) can't stretch its box. This matters now that photos can be swapped in Content.

## Other items in this push
- **Pijin/English switch removed** from the field app (service worker v10).
- **Home → "Latest from the field":** each item links to that place on the Impact Map, already selected.
- **Impact Map:**
  - The filter boxes above the map are gone. **The column headings are the filters.**
    - Choose "Job creation" to show only those places on the map and in the list.
    - Choose it again to see every area.
  - The list sits in three columns, one per pillar, each under its heading. The per-card tags are gone.
  - Each column shows 3 places, then **Show all N**. On phones the columns stack.
  - `/impact-map?project=12` opens that place, and `?pillar=jobs` opens with that area.
- **Inquiry form and removal form limits:**
  - The phone box only accepts digits, spaces and + ( ) - . (letters are dropped as you type), and the number needs 6 to 15 digits.
  - Every box has a length limit, with a characters-left count on the message.
  - The server checks all of it again. A too-long value used to cause a server error; now it gets a friendly message.
- **Low-data mode:**
  - It turns on by itself for phones in data-saver mode (`Save-Data` header) until the visitor chooses.
  - On a slow connection (2G/3G), a one-time strip offers it ("Turn on low-data mode" / "No thanks").
  - The footer switch is unchanged.

## Tests run
- New:
  - Content drafts, publishing, escaping and permissions (23 checks).
  - Map columns and heading filters, desktop and phone (24).
  - Form limits (9).
  - The word-for-word page comparison.
- Re-run:
  - Update 10's suites: field 18, review flow 20, stories 14, users 14.
  - Security 63, users update 9 19, MFA 10, sign-out 5, field UI 27.
  - Airplane mode and the form smoke test (0 server errors).
- Accessibility (axe): 45 screens, 0 violations.
- No side-scrolling on the public pages checked at 390 px and 1280 px.
