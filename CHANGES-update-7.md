# Update 7: update 6 folded in, merged with main (12/2 12:24), plus push 3

**This zip replaces update 6.** It contains everything from update 6 (photos across
the site, business profile pages, inner pages restyled, photo-behind page tops) plus
the push 3 work. All of it is 3-way merged against your main from **12:58**.

The 12:58 main added one thing on top of 12:24: the "Interested in a future donor
account?" fold-out on Get Involved. It merged cleanly and is kept as written, with
styling added to match the page (a + / – toggle under the donor buttons).

How to use it:
1. Drag the files into your branch.
2. Run `db/08_business_profiles.sql` once, if you haven't already.
3. Set `UPLOAD_DIR` on Beanstalk (section 3).

## 1. Merge with your main: nothing of your teammate's was lost

Your teammate changed 16 files: the baseline results, the new 04 migration, and new
wording on About, Accountability, Businesses, Get Involved, the pillar pages and Home.
Five of those files overlapped with update 6. I combined them by hand:
**all of their content is kept, in the new page design.**

| Page | Your teammate's content kept | Shown as |
|---|---|---|
| About | Mission in action, Who we serve, How families are identified, How the organization operates, **The Solomon Islands at a glance** | Prose sections; the "at a glance" figures are a ruled number strip (now a proper `<dl>`, which screen readers need) |
| Accountability | Program areas, **Program results at a glance** (977 / 105 / 450+ / 65 / 110 / 600+), results that keep updating, reserved report/governance slots, financial transparency | Ruled columns and number strips instead of boxed cards |
| Our Businesses | New intro, "A job first, then a business", six-month pilot note, World Vision HER Project | Model statement, then the business rows, then HER as a "possible future pilot" |
| Get Involved | Updated checklist wording, the "Anyone, Anywhere" challenge | Challenge section with an evaluation side panel |
| Pillar pages | Per-pillar sections (school support, WASH/homes/food, the employment gap and microloans), baseline "Starting figure" line, empty-projects note | Ruled point grids instead of boxed cards |

These files merged on their own with no conflicts: `routes/public.js`, `lib/content.js`, `README.md`.

## 2. Changes since update 6

**Home cover photo.** The zoom photo is now the big beach group photo (SR&C staff with a
village community). It has a new 2400px-wide version, so it stays sharp at full screen
on big monitors. The old cover was 960px. Our Work's page top now uses the office team
photo, so the two don't repeat. The five photo-behind page tops also got large
versions (2048–2400px) so they don't blur on wide screens.

**Simple version of the new look for the field app, admin and logins** (no layout changes):
- the same navy, blue, green, gold and cream as the public site, replacing the teal;
- square corners, no shadows;
- serif headings using Georgia, which is already on every phone and PC, so nothing new to download;
- a gold marker on the current page in the admin sidebar and the field app's bottom bar.

The field app's offline cache is bumped to `srandc-field-v7`, so phones pick up the new look.

**`DEPLOYMENT.md` (new).** A step-by-step deployment guide:
- RDS;
- the first database load;
- Secrets Manager;
- Beanstalk;
- environment properties;
- GitHub auto-deploy (your `deploy.yml`);
- HTTPS and DNS;
- SES;
- locking it down after the first deploy;
- every later change;
- backups with a **tested restore** procedure;
- rollback;
- monthly costs;
- troubleshooting;
- a handoff checklist.

README section 6 now points to it.

## 3. Two things I fixed while writing the deploy guide (please read)

**A. Field photos were deleted on every deploy.**
- Photos were saved in the app's `uploads/` folder, and Beanstalk replaces the app folder on every deploy. So every merge to `main` wiped the photos the field app had uploaded.
- New `lib/uploads.js` reads an `UPLOAD_DIR` setting. New `.ebextensions/uploads.config` creates `/var/app/uploads` outside the app folder.
- **Action:** in Beanstalk → Configuration → Environment properties, add `UPLOAD_DIR` = `/var/app/uploads`.
- Without the setting, nothing changes. If the folder can't be used, the site logs a warning and falls back to the old folder instead of crashing.
- The photos still live on one server, so DEPLOYMENT.md §14 explains the move to S3 for later.

**B. The live exchange rate is back on Accountability.**
- Your teammate's Accountability rewrite removed it. It was the project's **"external API call" for IS 403**, and the README checklist still lists it.
- I put it back as a small "US dollars and Solomon dollars" note in the Financial transparency panel. I dropped the old claim that "our books are kept in SBD", which we can't back up.
- If your team chose a different external API for IS 403, delete those 6 lines in `views/public/accountability.ejs`. The route still passes `rate`.

## 4. Database
- `db/08_business_profiles.sql` (from update 6): run it once. It only fills empty boxes and is safe to re-run.
- Your teammate's `db/04_public_result_baselines.sql`: teammates with an existing database run it once, as their README note says.

## 5. Files in this zip

**New:**
- `DEPLOYMENT.md`, `CHANGES-update-6.md`, `CHANGES-update-7.md`
- `.ebextensions/uploads.config`, `lib/uploads.js`
- `db/08_business_profiles.sql`
- `views/partials/page-hero.ejs`, `views/public/business.ejs`
- `public/img/photos/*`

**Changed:**
- Public views: `about`, `accountability`, `businesses`, `get-involved`, `pillar`, `our-work-index`, `contact`, `privacy`, `impact-map`
- `views/partials/photo.ejs`, `views/admin/content-edit.ejs`
- `lib/photos.js`, `lib/content.js`, `lib/fx.js` (comment only)
- `routes/public.js`, `routes/fieldApi.js`, `routes/admin/importer.js`, `routes/admin/content.js`
- `public/css/base.css`, `public/css/admin.css`, `public/css/field.css`, `public/css/public.css`
- `public/js/impact-map.js`, `public/sw.js` (v7)
- `README.md`, `.env.example`

## 6. Worth a look by the team (not changed)

- **About:** your teammate's "Who we serve" and "How families are identified" say much
  the same as the "Who we help" box at the top of that page. Consider keeping one.
- **Home "Our impact":** two near-identical sentences about the starting figures
  ("Starting figures come from…" and "Starting figures from…"). Consider dropping one.
- **Home story:** with the new seed there is no consented sample story, so the home and
  pillar pages show no story. That's fine, but the demo won't show the story feature
  unless you approve one with consent on Friday.
- **Two files both start with 04** (`04_public_result_baselines.sql`, `04_review_and_mfa.sql`).
  They run in alphabetical order, which works. Number the next migration 09.
