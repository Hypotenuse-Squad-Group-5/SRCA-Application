# Update 12 (Push C): clearer admin controls, focus points, menus, flowers and leaves

Built on main from 12/2 at 6:59 PM, and **includes updates 9, 10 and 11**.
- Drag this zip onto that main, or onto main plus any of those updates. It's the same result either way.
- **No new database migration.** Focus points are saved with the rest of the page content. If you haven't yet, run `db/10_…` and `db/11_…` on RDS (both safe to re-run).

S3 photo uploads are **not** in this update (waiting on your team).

## Admin
- **A dropdown never looks like a button any more.** "Withdraw this story…", "Reject…", "Needs changes…", "Undo this decision…", "Reset password…" and "Throw away draft…" are now:
  - a white bar with an arrow that turns when it opens (plus an "OPTIONS" hint);
  - with the button that actually does it inside, solid. It's red when it can't easily be undone, e.g. "Withdraw story now", "Reject E-12 now", "Delete account".
  - Where a confirm tick is needed, that button stays greyed out until the box is ticked.
- **Users → Edit details** opens a full-width panel right under that person's row: three columns on a wide screen, two on a tablet, stacked on a phone. Delete-account (for never-used accounts) sits beside it in its own box. Close or Edit details hides it again. No more tall, empty rows.
- On phones, tapping outside the open admin menu closes it.

## Public site
- **Menus close the way people expect.** Tapping or clicking anywhere else, or pressing Escape, closes the phone Menu and the "About us" dropdown. Opening one closes the other.
- **Focus points on every content photo** (Admin → Content):
  - Click the photo on what must stay in view. The crop keeps that spot visible on every screen.
  - Three small previews (wide, tall, square) show how it will crop. "Use automatic" goes back to the middle of the photo.
  - Choosing a different photo resets its focus point.
  - Focus changes show in Review & publish.
- **Home opening:**
  - The "o" starts on the opening photo's focus point.
  - As visitors scroll, the photo glides from there to fill the screen, cropped around that same spot.
  - It's worked out per screen, so it lands right on phones and desktops.
  - The photo is enlarged just enough while it glides that its edges never show, even for a corner.
  - With no focus point set it behaves as before (50% across, 40% down).
- **Flowers and leaves through the site**, the same frangipani-and-leaf line drawing as the home opening:
  - a sprig in the corner of each page top;
  - a small vine with a flower where page bands meet;
  - a faint leaf-and-flower watermark behind call-to-action boxes, "Who we help", the mission line and the footer;
  - a small frangipani before each section label;
  - leaf bullets in ticked lists.
  - Six tiny SVG files (2–4 KB, cached). Hidden in low-data mode and from screen readers.

## Tests run
- New: focus picker and opening (7 checks), menus (6), and the Users panel (15).
- Re-run: every earlier suite.
  - Security 63, users update 9 19, MFA 10, sign-out 5, field UI 27.
  - Field 18, review flow 20, stories 14, content 23, forms 9, map 24.
  - The form smoke test (0 server errors).
- Accessibility (axe): 45 screens, 0 violations.
- No side-scrolling on public pages at 390 px and 1280 px.

## Merged with main from 12/2 at 8:33 PM (updates 9, 10, 11 and 12 together)
Your teammate's changes are all kept:
- **Contact form:**
  - Country is now a type-ahead list of every country, with an optional U.S. state.
  - The giving-range hint is reworded, and there's the optional "how to divide your support" percentages (must total 100%).
  - Those percentages show on the inquiry in admin.
- **Impact Map:** the selected pin is highlighted. Clicking a pin, or "Explore this location", opens and focuses the detail panel. This works with the new pillar columns: a place hidden behind "Show all" opens its column.
- **Wording now in Content:** the new time zone line (Contact) and the new microloan wording (Accountability) became those boxes' starting wording, so the pages show the teammate's text.
- The form limits from update 11 apply to the new country box too.

Re-tested after the merge:
- Every suite passes.
- The new country, state and allocation checks work, and a test inquiry saved "United States, Utah" with 50/30/20.
- Axe: 0 violations. Form smoke test: 0 server errors.
