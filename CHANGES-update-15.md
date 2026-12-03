# Update 15 — final push (Thu 12/3)

## Run on RDS (in order, once each)
- `db/15`, `db/16`, `db/17` — your teammates' (skip any already run)
- **`db/18_content_photos.sql`** — new table for uploaded photos. Changes nothing existing.
- **`db/19_filler_content.sql`** — sample names/text in place of "pending" placeholders.
  Edits fields inside the existing published version and draft only where they still hold
  the exact placeholder text. Adds/removes no versions, so Content editing and Review & publish
  keep working (tested on a copy of the old database: all 23 content tests pass afterwards).
  Safe to run twice.
- Next migration = 20.

## What changed
**Field app** (service worker v12 — phones update on next open)
- Pijin/English switch: only on the sign-in page and in Account. A choice made at sign-in carries into the app.
- The "Pijin is a first draft" warning shows only in Account (while Pijin is on).
- When an upload is refused, the badge now says why, e.g. "Couldn't upload: the office couldn't store
  photos right now. Your entries are safe on this phone."
- No longer downloads the public site's heading font.

**Impact map**
- Round pins, no rotation. The chosen pin grows to ~3x, sits on top, and the map zooms to it.
- All three columns always show; the chosen filter's column is outlined instead of taking over.
- A place now also lists its last 5 approved reports (date, type, numbers — no notes, names or GPS).

**Admin → Content: photo upload** (Corey's #9)
- "Upload a new photo" inside every photo picker, plus Content → Photo library (upload / remove).
- Resized in the browser to 480/960/1600 px; stored with the field photos (S3 on the live site).
- Requires a description (alt text) and a consent answer ("no recognisable people" or "everyone agreed").
- Removing a photo makes pages that used it fall back to their usual photo. Upload/remove are audited.
- Editors and admins only.

**Public site**
- Footer: three boxed sections, readable headings (they were invisible before), contact options
  as buttons, link to Accountability, quieter bottom bar.
- About: "Our founders" is now first. Board and leadership shows Corey Lindley, Janis Lindley
  and Grace Tanavalu (**fictional**) instead of "Name pending" cards.
- Contact: sample names Grace Tanavalu / Sarah Mitchell (**fictional**) instead of blank names.
- Accountability: document lists say "Available on request" (linked to the contact form).
- Contact confirmation says "We'll reply within N business days" (no staff name).
- No flowers on top of header photos (the vine on the photo's bottom edge stays; plain headers keep their sprig).
- Get involved: new "Problems we'd like help with" section for university teams. Each has
  "Apply as a team", which opens the contact form as a University inquiry with the problem filled in.
  Edit the list in Content → Get involved.
- `robots.txt` (keeps search engines out of /admin, /login, /account/, /field, /api/, /preferences/, /media/)
  and `favicon.ico`.

## Tests
All suites pass (sec 63, user 19, mfa 10, br 5, field UI 27, field 18, flow 20, stories 14, users 15,
content 23, form 9, map 24, menu 6, focus 7, projects 18, **upload 20**, **field-15 11**),
accessibility check 0 violations on 45 screens, form smoke 0 server errors.
