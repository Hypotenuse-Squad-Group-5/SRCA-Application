# Update 3 — Reject flow, review map, field-form polish, one-use MFA codes, SR&C rename, real logo

**Baseline:** your latest `main` (SRCA-Application-main, Dec 1, 10 PM upload, with the Impact Map).
Built and tested on top of it, so every file in this zip already includes the team's latest work. Drag the folders in and replace.

## Do this after copying the files in

1. **Database (two new migration files, both safe on existing data, both safe to run twice):**
   - Local: `npm run db:reset` (runs 01 … 05). Or, to keep your local data, run `db/04_review_and_mfa.sql` and then `db/05_rename_sr_and_c.sql` in pgAdmin.
   - **RDS:** run `db/04_review_and_mfa.sql`, then `db/05_rename_sr_and_c.sql`, once each, in pgAdmin's Query Tool. **Don't** reset RDS.
2. Restart the server. **Everyone will be signed out once**, because the sign-in cookie was renamed to `srandc.sid`.
3. Field app: the offline storage was renamed (`srandc-field`), so any drafts sitting in a browser from **before** this update won't show up afterwards. You said nobody relies on those yet. Upload or discard test drafts first if you care about them. The service worker version is now `srandc-field-v4`, so phones pick up the new files automatically.
4. Optional cleanup: `public/img/srca-logo.png` (365 KB), `public/img/favicon-srca.png` and `public/img/icon.svg` are **no longer used**. You can delete them. The zip can't delete files for you.
5. Not changed on purpose: `.github/workflows/deploy.yml` (still says "Deploy SRCA" in its title, cosmetic only) and `package-lock.json` (its "name" updates itself the next time someone runs `npm install`).

## Database changes

| File | What it does |
|---|---|
| `db/04_review_and_mfa.sql` | Adds `staff_users.mfa_last_step` (blocks re-using an MFA code) and an index on `audit_log (entity, entity_id)` (fast entry history). No existing rows change. |
| `db/05_rename_sr_and_c.sql` | Replaces the text "SRCA" with "SR&C" in pillars, projects, page content (all saved versions) and the sample story. Inquiries, notes, the audit log, file names and staff emails are left alone. |
| `db/01_schema.sql` | Same two additions folded in, for fresh databases. |
| `db/02_seed.sql` | Text says SR&C; sample staff emails are `@srandc.example`. |

Rejecting an entry needs **no new columns**. The reason code, the note, who did it and when are stored in `audit_log`. The text the field worker reads is in `field_entries.review_reason` (same column as before).

## What changed, by item

**1. Rejecting a field report** (`routes/admin/entries.js`, `lib/review.js` new, `views/admin/entry.ejs`, `public/css/admin.css`)
- Reject now needs a **reason** (Already reported / Practice or test entry / Not an SR&C activity / Other + note) **and** a confirm tick box. Each choice shows the exact sentence the field worker will see. The server enforces both, so it works without JavaScript.
- A nudge in the form: *wrong project or wrong numbers? Use Save corrections instead*, so real work isn't thrown away.
- **History** card on every entry: uploaded, corrected (which fields), approved/sent back/rejected **by whom, when and why**, phone conflicts, consent edits. Read straight from the audit log.
- The banner at the top says "Rejected by Ruth Kabini · date" and shows what the field worker sees.
- **Undo: move back to Pending** (with a short required note) on any decided entry.
- Phone side (`sync.js`, `home.js`, `entries.js`, `views/field/entries.ejs`, `field.css`, `routes/fieldApi.js` adds `reviewed_at`): rejected entries show as **"Not counted"**, a neutral grey badge, not red. Home gets a "Not counted (no action needed)" group. The entry card says *"Not counted — nothing you need to do,"* gives the office's reason, and adds *"Thanks for sending it in."* A **Got it** button clears it from Home. There's also a new "Not counted" filter chip on My entries.

**2. Map on the admin entry review** (`views/admin/entry.ejs`, `public/js/admin-map.js` new, `views/partials/admin-top.ejs`)
- Same Leaflet + Esri tiles as the public Impact Map. A **red pin** marks where the entry was recorded, and a **white pin** marks the project's own location (when different), plus "4.4 km apart". Over 25 km apart, it adds "check this is the right project". Esri attribution is shown.
- If Leaflet can't load (no signal, CDN blocked), the old simple outline map shows instead.

**3. Photos that wouldn't add** (`public/js/field/compress.js`, `new-entry.js`)
- "IMG_1234" photos are usually iPhone **HEIC** files. iPhone Safari converts them automatically when you take or choose a photo from the form, but Chrome, Edge, Brave and Android can't open HEIC at all. The app now says exactly that and what to do (export as JPEG on a computer). Non-photos get their own message.
- **Formats that work:** JPEG, PNG, WebP and GIF, plus HEIC on Safari. All are saved as a small JPEG.

**4. Save draft shows whether it's saved** (`new-entry.js`)
- The button is greyed and says **"Saved ✓"** when the phone already has everything. It turns active ("Save draft") the moment something changes, and goes grey again if you undo the change. The line underneath says "Changes not saved yet" or "Draft saved on phone at 10:45 PM."

**5. Step progress** (`new-entry.js`, `views/field/new.ejs`, `field.css`)
- Steps show what's really done: **✓** complete, **!** needs something (e.g. a photo still needs consent), plain = not started. Screen readers hear the same states.
- Steps are tappable, so you can jump to any one.
- Reopening a draft goes straight to the **first step that still needs something**, or to Review if everything is done.

**6. MFA codes are one-use** (`lib/totp.js`, `routes/auth.js`, `routes/admin/users.js`)
- After a sign-in, that code's 30-second step is stored. The same code, or an older one, is refused with: "That code was already used. Wait for the next code…". Attempts are written to the audit log.
- The check is by **time step, not by the six digits**, so if the same digits come up again later, they still work.
- The clock window is now ±2 steps (about a minute either way), for laptops or phones whose clocks run slightly off. Resetting a user's MFA clears the stored step. The dev bypass code is unchanged.

**7. SRCA → SR&C everywhere** (many files, see the table below)
- Visible text, help pages, emails, AI draft text, seed data and code comments now say SR&C.
- Internal names changed too: cookie `srandc.sid`, offline storage `srandc-field`, service worker cache `srandc-field-v4`, install reminder key, package name `srandc-intex`, temp passwords `SRandC-…`.
- Download names are now readable: `solomon-rise-care-inquiries-2026-12-01.csv`, `…-consent-register-…`, `…-donor-update-…`.

**8. Real logo, no more teal** (`public/img/*` new, `head.ejs`, `field-top.ejs`, `admin-top.ejs`, login/help/error pages, `manifest.webmanifest`, `base.css`, `admin.css`)
- The heart mark replaces the teal placeholder in the field header, field login, help, and the admin sidebar (on a white tile, because the blue half disappears on navy). The office login and error page show the full logo.
- The public header and footer now use a **7 KB** copy of the logo instead of the **365 KB** original, which matters a lot on the Solomon Islands' first-load budget.
- New PWA icons (192/512, safe for Android's round/square masks), favicon and Apple touch icon.
- New color token `--c-navy` (#01122f), taken from the logo's wordmark. It's used for the phone status bar (was teal), the admin sidebar and brand text. The rest of the team's palette is untouched. Item 9 (the bigger restyle) is still to come.

Also: `README.md` has a new **"Accounts SR&C must own"** table for the IS 404 handoff (AWS, domain, SES, map tiles, AI key, GitHub), and a note about running numbered migrations on RDS. `views/admin/help.ejs` explains the new review steps.

## Tested

- New tests: reject flow (24 checks: blocked without reason / confirm / note for Other / bad code; audit detail; banner; history; phone status; phone can't reopen a rejected entry; undo; viewers get 403), MFA (10 checks: reuse refused, older step refused, next step OK, rule by step not digits, ±2 window, 4 steps old refused, bypass OK, reset clears), field UI (27 checks: logo, names, cookie, storage, cache, Save-draft states, step states, HEIC and non-photo messages, reopen jumps to the right step, "Not counted" on phone + Got it + filter), admin map (Leaflet draws 2 pins + tiles + attribution; falls back to the outline map when blocked; public map still works).
- Migrations: ran 04 + 05 on a copy of the **old** database (as on RDS today): every "SRCA" in content was replaced, both columns/indexes added, and a second run changes nothing.
- Regression: airplane acceptance test 10/10 with photos, 0 duplicates; shared phone; API edge cases; team conflict; consent edit; branch tests b1/b2; every-form smoke test (95 forms, 0 server errors); accessibility scan of 39 screens (WCAG 2.2 AA, review panels opened): **0 violations**.
