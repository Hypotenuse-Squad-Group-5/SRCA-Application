# SR&C — Solomon Rise & Care (INTEX Fall 2026)

Public site for donors and partners, an **offline-first field app** for SR&C staff in the Solomon Islands, and an **admin site** for the Honiara office. All three run from one **Node + Express + EJS + PostgreSQL** app.

> The core idea: results shown publicly come **only** from data that field staff record and an admin approves — never from text typed into a page.

---

## 1. Run it on your laptop (first time)

You need **Node 20+** and **PostgreSQL** (the server pgAdmin connects to).

```bash
git clone <our repo> && cd SRCA-Application
npm install
cp .env.example .env          # then put YOUR local Postgres password in .env
```

Create an empty database called `srandc` (pgAdmin → Databases → Create, or `createdb srandc`), then:

```bash
npm run db:reset              # builds every table + sample data from /db/*.sql
npm run dev                   # starts on http://localhost:3000 and restarts when you save
```

### Logins (sample data)

Every password is **`Intex2026!`**. On the code screen, type **`123456`** (local dev bypass, see `.env`).
These demo sign-ins work **only on your laptop**: the live site refuses them, and the `123456` shortcut only works with a local database. New accounts made in Admin → Users get a temporary password; at first sign-in the person picks their own password and scans a QR code into an authenticator app (see DEPLOYMENT.md step 10).

Two login doors, same accounts: **`/login`** for office staff on a computer, **`/field/login`** inside the installed field app (field workers never load the public site).

| Username | Role | Lands on | Use it to demo |
|---|---|---|---|
| `admin` | Admin (Ruth Kabini) | /admin | Everything: review, CRM export, import, users, audit |
| `editor` | Editor | /admin | Content publishing, inquiries, entries |
| `viewer` | Viewer (board) | /admin | Read-only |
| `joseph` | Field (Auki) | /field | The persona: offline entries with photos |
| `peter` | Field (Kirakira) | /field | A second field worker |

Want a real authenticator code instead of the bypass? Add the key `JBSWY3DPEHPK3PXP` to Google/Microsoft Authenticator.

---

## 2. Team workflow (how we agreed to work)

**Everyone runs everything locally.** Your own Postgres, your own Node app, your own branch.

1. `git checkout main && git pull`
2. `git checkout -b feature/short-name`
3. Build and test at `localhost:3000`
4. Push → open a PR → someone reviews → merge into `main` (IS 404 wants a merged PR from a feature branch)

### The one database rule

**The SQL files in `/db` are the only source of truth for the schema.**
- For a **new, empty local database**, use `db/01_schema.sql`, `db/02_seed.sql`, and all numbered SQL files in order (the `npm run db:reset` script does this).
- **One-file version:** `db/srca_full.sql` is all of those files joined in order: a single SQL script that creates and populates the whole database (run it in pgAdmin's Query Tool or with `psql -v ON_ERROR_STOP=1 -f db/srca_full.sql`). It gives exactly the same database as `npm run db:reset`. It starts by dropping every SR&C table, so it is for a new, empty database only, never RDS. After adding a migration, run `npm run db:full` to rebuild it.
- For a database that already contains data, **never run `npm run db:reset` just to receive a schema change**. Use the new numbered migration file(s) in `db/` instead.
- Every database change must be committed as SQL in this repository and merged through a PR. Never make a pgAdmin-only change.
- When a PR adds a migration, tell the group which migration to apply. Each teammate applies that numbered migration once in pgAdmin's Query Tool, connected to their own local database, unless the migration explicitly says it is safe to rerun.
- Keep demo records if you need them for the presentation. A migration must not delete or overwrite existing demo/application records unless the PR explicitly documents that behavior and the team agrees.

**For the current accountability/results update:** after pulling this branch, teammates with an existing database should run `db/04_public_result_baselines.sql` once in pgAdmin. It adds the baseline columns if missing, updates the three pillar baselines from the November 2026 slides, and recreates only the `public_results` view. It does not reset tables or remove existing demo data. Fresh databases receive the same changes through the numbered SQL files during initial setup.

`db:reset` is for rebuilding a disposable local database only. It refuses to run against anything except localhost unless explicitly overridden; that safety check does not make resetting a data-containing local database safe.

pgAdmin is still great for **looking** at data, running the documented migrations, and testing queries.

---

## 3. What's where

```
app.js                 Express setup: security headers, sessions (stored in Postgres), routes
db/01_schema.sql       All tables + the public_results view          ← IS 402 reshapes this
db/02_seed.sql         Sample data (figures from the client deck)
lib/                   Shared helpers: db, auth/roles, CSRF, MFA (TOTP), AI, exchange-rate API, audit log
routes/public.js       A1–A8  public site
routes/auth.js         B1     login + authenticator code
routes/field.js        B2–B7  field app pages (shells)
routes/fieldApi.js            field sync API (idempotent, conflict-safe)
routes/admin/*.js      C1–C9  admin site
views/                 EJS templates (public/, field/, admin/, partials/)
public/css/base.css    Design system. BRAND TOKENS ARE AT THE TOP — rebrand by editing ~15 lines
public/js/field/       Field app: IndexedDB storage, sync engine, photo compression, screens
public/sw.js           Service worker: lets the field app open with no signal
```

### Screen map

| ID | Screen | URL |
|---|---|---|
| A1 | Home | `/` |
| A2 | Our Work (one template per pillar) | `/our-work/:slug` |
| A3 | Impact Map (+ list view) | `/impact-map` |
| A4 | Our Businesses | `/our-businesses` |
| A5 | About | `/about` |
| A6 | Accountability | `/accountability` |
| A7 | Get Involved | `/get-involved` |
| A8 | Contact & inquiry form | `/contact?type=donor` |
| B1 | Login + MFA | `/login` |
| B2 | Field home | `/field` |
| B3–B5 | New entry → Photos & consent → Review & submit | `/field/new` |
| B6 | My entries | `/field/entries` |
| B7 | Conflict | `/field/conflict?id=…` |
| C1 | Dashboard | `/admin` |
| C2–C3 | Inquiries + detail (AI triage, AI draft reply) | `/admin/inquiries` |
| C4 | Field entry review | `/admin/entries` |
| C5 | Content (Draft → Preview → Publish, history) | `/admin/content` |
| C6 | Stories & consent | `/admin/stories` |
| C7 | AI donor update | `/admin/ai-update` |
| C8 | Import Excel/CSV | `/admin/import` |
| C9 | Users & roles / Audit log | `/admin/users`, `/admin/audit` |

---

## 4. The demo story (Friday walkthrough)

1. **Phone (Joseph):** open `/field` on a phone-sized window → turn on airplane mode (DevTools → Network → Offline) → **New entry**, add a photo, skip consent → Review shows Submit blocked → record consent → Submit → "Saved on phone." The badge shows *Offline · 1 saved on phone*.
2. **Reconnect:** the badge goes *Uploading → All synced* by itself.
3. **Admin:** `/admin/entries` → open it → **Approve**.
4. **Public:** the Home results and the Impact Map pin update (each with an "as of" date).
5. **Emily (donor):** Get Involved → *I'm an individual donor* → form arrives with type filled in → send.
6. **Admin:** Inquiries → AI triage + AI draft → edit → *Mark as responded*.
7. **Dashboard** ties it together. **Content:** edit the Home headline → Preview → Publish, no code.

Acceptance test (from the brief): 10 entries with photos in airplane mode → reconnect → all 10 appear in admin, nothing lost or duplicated. ✅ Tested.

---

## 5. How the hard parts work

**Offline field app.** Every entry saves to the phone first (IndexedDB), then `sync.js` uploads it. That's one path whether online or offline. Each entry and photo gets an ID made on the phone, so re-sending after a dropped connection **updates instead of duplicating**. Photos upload one at a time, so an interrupted upload resumes at the next photo.

**Installable app.** `/field` is a Progressive Web App: "Install SR&C Field" (Account screen or home card) adds an icon that opens straight to `/field`. Field screens load from the phone (cache-first), so normal use costs zero data. **Team rule: when you change any field-app file, bump `VERSION` in `public/sw.js`.** Phones pick up the update next time they open with signal, and it switches on the next open (or "Restart now"). While developing, tick DevTools → Application → Service Workers → "Update on reload".

**Shared phones.** Who is signed in comes from the server, and every entry on the phone is tagged with its owner. Workers only see and upload their own entries; other accounts' unfinished work shows on the home screen as counts only. Sign-out works with no signal (the phone locks at once; the server session is cleared when signal returns) and warns about unfinished work, which stays on that phone. Field screens contain nothing personal, so a saved copy never shows one worker's details to the next.

**Battery and data.** No timers or background tasks. Sync runs when a screen opens (only if something is waiting or the last sync is over 10 minutes old), when signal returns, after a submit, or on "Upload now". Workers choose **Automatically / Only on Wi-Fi / Only when I tap Upload now** on the Account screen. Saved work is protected from automatic storage cleanup (`navigator.storage.persist()`). Server responses are gzipped (~70% smaller text).

**Photo compression.** Photos are resized on the phone, with no signal needed (max 1024 px, JPEG 65%): a 4 MB photo becomes ~80–150 KB. Raise `MAX`/`QUALITY` in `public/js/field/compress.js` if the office needs sharper photos.

**Consent (decision 6).** Adding photos is never blocked. Submit is blocked until each photo is *No people*, *Consent recorded* (typed names, plus a guardian for a child), or removed. Unresolved photos never leave the phone; the server refuses them too.

**Conflicts (B7).** Every office edit bumps the entry's `version`. If a phone resubmits an older version, the server answers 409 and the phone shows both versions side by side. Office edits keep their before/after values in the audit log.

**Results (decision 4).** The `public_results` view in `01_schema.sql` calculates every public number from approved entries, with an "as of" date. Nothing is typed in.

**AI.** Set `AI_MODE=mock` for sample output, `off` to disable AI, or `gemini` to use Gemini with `GEMINI_API_KEY`. Automatic triage and first reply drafts include the submitted message; separate identifying contact fields remain withheld. `AI_ALLOW_INQUIRY_TEXT=false` withholds messages and reviewed summaries. Staff may supply a separately reviewed safe summary and review edited text before an AI revision. Staff review all output. Existing databases must apply `db/12_inquiry_ai_reply_limit.sql` and `db/13_donor_update_limit.sql`. Each inquiry permits three reply-generation attempts; older inquiries start at zero because past usage is unknown. Donor updates are limited per staff member per Solomon Islands day (default 10 attempts; configure `AI_DONOR_DAILY_LIMIT`). Failed attempts may count. Triage has no overall daily cap. Contact form requests are limited to 10 per IP per hour per app instance.

All-feature data flows, privacy review, costs and fallback behavior are documented in [docs/ai-features.md](docs/ai-features.md). Donor-update workflow, anonymous AI inputs, source/consent checks, session recovery and cost assumptions are documented in [docs/ai-donor-updates.md](docs/ai-donor-updates.md).

### IS 403 checklist
- Professional public landing page → `/`
- Login controlling staff features → roles in `lib/auth.js`
- Meaningful metric for logged-in users → Dashboard `/admin`
- Cookies → session cookie + **low-data mode cookie** (footer toggle)
- External API → **live USD→SBD exchange rate** on `/accountability` (`lib/fx.js`, falls back safely)
- Comments explaining decisions → throughout

### Security
HTTPS redirect, Helmet security headers with a strict Content-Security-Policy (no inline scripts), bcrypt passwords, TOTP MFA, rate-limited login and inquiry form, honeypot spam field, CSRF tokens on every staff form, session regeneration on login, role checks on every admin route, an audit log of changes and exports, and CSV-injection-safe export.

---

## 6. Deploying to AWS (IS 404)

**The full step-by-step guide is [`DEPLOYMENT.md`](DEPLOYMENT.md).** It covers RDS, Secrets Manager, Beanstalk, GitHub auto-deploy, HTTPS + DNS, email, backups with a tested restore, rollback, costs and troubleshooting. The short version:

- **Elastic Beanstalk, Node.js platform.** It runs `npm start` (see `Procfile`). The health check path is `/health`.
- **Environment properties:** `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`, `SESSION_SECRET`, `AI_MODE`, `APP_URL`, `UPLOAD_DIR=/var/app/uploads`, `DB_SSL_CA=/etc/pki/rds/global-bundle.pem`. DB credentials are pulled from **Secrets Manager**. **Do not** set `MFA_DEV_BYPASS_CODE` (it's ignored in production anyway).
- **RDS PostgreSQL:** run `db/01_schema.sql` and `02_seed.sql` once against RDS (e.g. from pgAdmin connected through a bastion, or `ALLOW_REMOTE_RESET=yes npm run db:reset` from a machine that can reach it). After real data exists, **never** reset RDS again; make schema changes with `ALTER TABLE` scripts.
- **Sessions are stored in Postgres**, so multiple instances across AZs work. Don't change this to memory.
- **Photos (field photos and photos uploaded in Admin → Content) are stored in S3** when `S3_BUCKET` is set (live site: `srandc-photos-team2-05`); the Beanstalk instance role needs `s3:PutObject`, `s3:GetObject` and `s3:ListBucket` on it (DEPLOYMENT.md §14). Without `S3_BUCKET` they go to `UPLOAD_DIR` on the server's disk, which is fine on a laptop only.
- **Email** goes through Amazon SES when `AWS_REGION` and `SES_FROM_EMAIL` are set; the instance role needs `ses:SendEmail` / `ses:SendRawEmail` (DEPLOYMENT.md §9).
- **Database changes after the first load** come as numbered migration files (`db/03_…` up to `db/25_…`, listed in DEPLOYMENT.md §3). Each is safe to run on an existing database; run each new one once on RDS in pgAdmin. Never run `01_schema.sql` or `srca_full.sql` on RDS (they drop every table).
- **Step-by-step for common tasks** (accounts, deploys, migrations, backups, logs): [`docs/RUNBOOK.md`](docs/RUNBOOK.md).
- **Build vs configure vs buy** (CRM, site management, email and the rest): [`docs/BUILD-VS-BUY.md`](docs/BUILD-VS-BUY.md).
- **Brand kit** (logo, heart icon and wordmark in color/navy/black/white as SVG, PDF and PNG, plus a one-page brand guide): [`docs/brand-kit/`](docs/brand-kit/).
- Bump `VERSION` in `public/sw.js` whenever field-app files change, so phones pick up the update.
- MFA uses an authenticator app (Google/Microsoft Authenticator, Authy). Ideally each worker keeps it on their own phone; if every worker's codes live on one shared field phone, MFA protects less.
- Field data waiting on a phone is not encrypted. The app hides it from other accounts, but someone with the phone and technical skill could read it. Train workers to upload when they can.

### Accounts SR&C must own (handoff draft — IS 404, please finish)

If SR&C adopts this build, every outside service it depends on must be in **SR&C's name**, on a plan they can pay for themselves (no student-only credits or perks). Costs are estimates for a small nonprofit site; confirm before the handoff.

| Service | What it does here | Account SR&C creates | Est. monthly cost | To switch it over |
|---|---|---|---|---|
| AWS (Elastic Beanstalk, RDS Postgres, Secrets Manager, S3, SES) | Runs the site and stores the data | AWS account in SR&C's name | IS 404 cost estimate | Recreate the environment from this README, or transfer the account |
| Domain + DNS (Route 53 or a registrar) | `https://` web address | Registrar account | ~$1–2 (domain ~$12–20/yr) | Transfer the domain to SR&C's registrar account |
| Email sending (Amazon SES) | Inquiry auto-replies and staff alerts | Inside SR&C's AWS account; needs SR&C's own domain (SPF/DKIM/DMARC) | ~$0 at this volume | Verify the domain in SES |
| Map images (Esri World Street Map, used by Leaflet) | Street map on the Impact Map and the admin entry page | Free ArcGIS Location Platform account (API key) — or switch to OpenStreetMap-based tiles | $0 at this traffic | Put the key in config; keep the map attribution visible |
| Gemini API (`AI_MODE=gemini`) | Inquiry triage, reply drafts, donor-update drafts | API account + key | Usage-based | Put SR&C's key in Secrets Manager |
| GitHub | Code and auto-deploy (`.github/workflows/deploy.yml`) | GitHub organization | $0 | Transfer the repo to SR&C's organization |
| Authenticator apps | Staff MFA codes | None (free apps on staff phones) | $0 | — |

---

## 7. Known gaps / open questions

- **Sample people:** the Contact names (Grace Tanavalu, Sarah Mitchell) and the third About profile are **fictional**, and the Lindleys' board titles are assumed. Replace them in Admin → Content when SR&C confirms.
- **Waiting on SR&C:** annual reports, governance files and the "where the money goes" split (Accountability says "Available on request" for now).
- **Photos** on the public site are SR&C's own (`lib/photos.js`). Confirm consent with SR&C before launch, especially for children. Staff can hide any built-in photo in Content → Photo library.
- **Map outlines** are simplified and Temotu isn't shown. Pins use real coordinates.
- **Email** needs SR&C's own domain (SPF/DKIM/DMARC) and SES production access; in the SES sandbox only verified addresses receive mail.
- **Pijin** in the field app is a first draft that needs a fluent speaker's review (the app says so in Account).
- **Times:** the admin site shows Honiara time; the field app shows the phone's own clock.
- **Schema is a draft.** IS 402's 3NF work should drive the final version. JSONB in `content_versions` is a deliberate, documented exception.
