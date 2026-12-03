# Update 16 — Accountability under About us; add businesses and pillars from Content

**Includes update 15.** If you already merged update 15, this zip just overwrites the same files.

## SQL
No new migrations in update 16. RDS still needs update 15's `db/18_content_photos.sql` and
`db/19_filler_content.sql` (plus your teammates' 15–17) if they aren't run yet. Next migration = 20.

## What changed
- **Menu:** Accountability moved under **About us** (desktop and phone menus). The page and its address are unchanged.
- **Content → Businesses → "Add a business":** opens the Add form with "SR&C business" already chosen.
  A business needs a map pin like any project; its business page appears in Content straight away,
  and it shows on Our businesses and the Impact Map.
- **Content → Pillars → "Add or change pillars"** (new page, editors and admins):
  - Add a pillar: name, short name, summary, program areas, what its headline number counts.
    It gets a web address (/our-work/<name>), its own page in Content for wording and photos,
    and appears on Our Work, the home page results, the Impact Map, Metrics, the field app's
    project choices and the inquiry form's interests. No code changes needed.
  - Edit: rename (the web address stays the same, so links never break), reorder, turn off/on.
    Turning off hides it everywhere public; its projects and history stay. At least one stays on.
  - Audited ("Added a pillar" / "Changed a pillar") and filterable in Staff activity.
- New pillars with no starting figure say "Counted from approved field reports" instead of an empty "As of".
- Staff activity now has readable labels for photo uploads/removals and pillar changes.

## Tip
Our Work's line under the title says "Three pillars, one goal…". If you add a pillar, change it in
Content → Our Work.

## Tests
All suites pass, including new **pillars16** (33 checks: add, duplicate, every public and admin page
with 4 pillars, a project in the new pillar on the map and in the field app, rename, turn off,
permissions, audit). Accessibility: 0 violations (45 screens + the new pages). Form smoke: 0 server errors.
