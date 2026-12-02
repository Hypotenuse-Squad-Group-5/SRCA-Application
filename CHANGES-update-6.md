# Update 6 — Photos across the site, business profile pages, inner pages restyled

Built on top of: your main from 12/2 11:30 + update 5 (merged). Drag the files in
this zip into your branch (same folders), then run the one SQL file below.

## 1. Database (run once on each database)

`db/08_business_profiles.sql`: no new tables or columns. It adds starter wording
for the two new boxes on each business profile ("Why this business" and "Ways a
partner can help").
- It only fills boxes that are empty, so it never overwrites anything staff wrote.
- It is safe to run more than once, and safe on RDS.
- Local: `npm run db:reset` picks it up automatically, or run `psql … -f db/08_business_profiles.sql`.
- RDS: run the file with psql. **Do not run db:reset against RDS.**

SR&C should read and adjust that wording in Admin → Site content before launch.

## 2. What changed for visitors

**Every inner page now matches the home page's look.** That covers Our Work,
the 3 pillar pages, Our Businesses, About, Accountability, Get Involved, Contact
and Privacy.
- A photo-led page top: the title on cream on the left, an SR&C photo running to
  the right edge. On phones the photo sits under the words.
- Thin rules instead of boxed cards.
- Square photos, and serif numbers for results.
- **About, Our Work, Our Businesses, Accountability and Get Involved** use their wide
  photo as the background of the whole page top instead. A navy wash sits under the white
  words on the left and fades out to the right, so the words are easy to read and the photo
  still shows. On phones the wash covers the whole photo evenly.
  - To use this on another page, add `bg: true` to its `page-hero` include.
  - To change which part of a photo shows when it's cropped, set `pos` on that photo in `lib/photos.js`.
- The Impact Map page only got links (it's a teammate's page; the layout is untouched).

**New: a business profile page for each business**, at `/our-businesses/9`
(café) and `/our-businesses/10` (farming). Each profile has:
- the photo, stage and what the business does;
- people employed, % of the way to paying its own way, start date and place;
- "Why this business";
- "Latest from the field": approved reports only, dates and numbers only, never names or notes;
- approved field photos;
- how a partner can help, with a "Talk to us" button that pre-fills the inquiry form;
- tiles linking to the other businesses.

The profile pages are linked from:
- the Our Businesses page;
- the Jobs pillar's project list;
- the Impact Map (cards and the detail panel).

**Pillar pages:**
- numbered goals;
- results in a side column;
- projects as a clean ruled list with people served;
- a "From the field" photo grid (approved field photos first, then SR&C's photos);
- photo tiles for the other two pillars.

The Clean water & shelter page also has a before/after pair of the same home.

**24 new photos from SR&C's folder.** They are processed into small, medium and
large web sizes. All camera data (including GPS location) is stripped, and none
are bigger than 400 KB. Low-data mode still shows none of them.

## 3. What changed for staff

Admin → Site content → "Business — …" has three new boxes:
- **Why this business**;
- **Ways a partner can help**;
- **Photo**: a dropdown of the site's photos, described in words, with a preview.
  "Default" lets the site pick. Only photos the site really has can be saved.

"View live page" and "Save & preview" for a business now open its profile page.

## 4. Files

**New:**
- `db/08_business_profiles.sql`
- `views/partials/page-hero.ejs`: the shared page top. Params: title, lead, photo, crumbs, stat.
- `views/public/business.ejs`: the profile page.
- `public/img/photos/*.jpg`: 24 photos × 2–3 sizes.

**Changed:**
- `lib/photos.js`: new photos with alt text; `PAGE_PHOTO` (the photo at the top of
  each page), `PILLAR_GALLERY` and `BUSINESS_PHOTO`. Swap any photo by changing a name here.
- `lib/content.js`: 3 new business fields; new field type `photo`.
- `routes/public.js`: the new `/our-businesses/:id` route; the businesses query is shared.
- `routes/admin/content.js`, `views/admin/content-edit.ejs`, `public/css/admin.css`: the photo picker.
- `views/partials/photo.ejs`: serves the large size when there is one.
- `views/public/`: our-work-index, pillar, businesses, about, accountability,
  get-involved, contact, privacy, impact-map (1 link).
- `public/js/impact-map.js`: the business profile link.
- `public/css/public.css`: a new "Inner pages (update 6)" section at the end. Nothing above it was removed.

No field-app files changed, so the field app's offline cache version stays the same.

**No longer used (safe to delete if you want):**
- `public/img/wash-team.jpg` and `public/img/wash-community.jpg`: the water page now uses SR&C's originals.
- `views/partials/ph-img.ejs`: no placeholder boxes are left on the public site.

## 5. Tested

- **New test (74 checks, all pass):** every page loads; the right photo is on top;
  low-data mode drops photos and keeps the words; every photo file loads and has no
  EXIF; bad business ids return 404; profiles show no staff names or notes.
- **The CMS photo picker:** preview works, and a draft isn't visible to visitors.
  A visitor can't use `?preview=`. A bad photo name is saved as Default, and
  nothing gets echoed back. A viewer sees the picker greyed out.
- **Migration 08:** re-running it changes nothing.
- **Accessibility (axe):** 0 violations on the public, field and admin screens,
  including the new pages and the business editor (45 screens).
- **Earlier suites, all still pass:**
  - two-door logins, metrics and CSV;
  - review and bulk approve;
  - removal requests;
  - inquiries;
  - API edge cases;
  - team conflicts;
  - Leaflet map + fallback;
  - MFA;
  - form smoke: 86 forms, 0 server errors;
  - airplane-mode field test: 10/10 synced.

## 6. Before launch: confirm with SR&C

- Every person shown agreed to be on the public website, **especially the
  children** (beach, classroom, tank and village photos).
- The alt text for "founders-village" names Corey and Janis Lindley; it's based on
  the file name "Corey & Janis - 1". Check that's them.
- There's no farm photo yet. The farming profile uses a woman in a flower garden.
  Pick a better one in the Photo box when SR&C sends one.
- The starter wording from migration 08.
