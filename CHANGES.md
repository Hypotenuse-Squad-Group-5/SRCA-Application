# Field app update: offline install, sign-out, shared phones, data saving

**Baseline:** the first zip (`srca-intex.zip`). **Database changes: none.** No SQL to run.

## How to apply
1. On a new branch (e.g. `feature/field-offline`), drag the folders in this zip over the project folder and replace when asked. Paths match the project exactly.
2. Run `npm install`. This adds one package, `compression` (gzip).
3. `npm run dev`, then open `http://localhost:3000/field/login`.
4. Phones/browsers that already opened the old field app pick up this version automatically (the service worker version changed to `srca-field-v2`). If you want a clean slate in your own browser: DevTools → Application → Clear site data.

## What changed (29 files)

### New (5)
| File | What it is |
|---|---|
| `views/field/account.ejs` | Account screen: who's signed in, upload setting, install, storage protection, sign out |
| `public/js/field/account.js` | Its logic, including the sign-out warning about unfinished work |
| `public/js/field/login.js` | Field login helper: "no signal" note, signed-out message, saves the app for offline early |
| `public/img/icon-192.png`, `public/img/icon-512.png` | App icons Android needs before it offers "Install" (placeholder mark) |

### Modified: server (6)
| File | Change |
|---|---|
| `app.js` | gzip compression added (`compression` middleware) |
| `package.json`, `package-lock.json` | + `compression` |
| `routes/auth.js` | Two login doors with one shared implementation: `/login` (office) and `/field/login` (inside the app). New `POST /field/logout`. Field sign-in lands on `/field?fresh=1` |
| `routes/field.js` | + `/field/account` page; comment explaining that field screens must hold nothing personal |
| `lib/auth.js` | Signed-out visits to `/field/...` go to `/field/login` instead of the office login |
| `lib/csrf.js` | Login forms are exempt from the CSRF check (a previous worker's session may still exist on a shared phone; signing in replaces it) |

### Modified: views (6)
| File | Change |
|---|---|
| `views/auth/login.ejs`, `views/auth/help.ejs` | Work for both doors; the in-app version doesn't link to the public site |
| `views/partials/head.ejs` | Optional `noCsrf` so cached field screens don't contain a security token |
| `views/partials/field-top.ejs`, `field-bottom.ejs` | No personal data in the cached screens; update banner; 4th nav item "Account" |
| `views/field/home.ejs` | Name filled on the phone; "Upload now" + settings; install card; **"Other people's work on this phone"** table (counts only) |
| `views/field/new.ejs` | "Recorded by" name filled on the phone |

### Modified: field app scripts (8)
| File | Change |
|---|---|
| `public/js/field/sync.js` | **Rewritten.** Identity from the server; entries tagged by owner; only your own entries upload; offline-safe sign-out; upload modes (auto / Wi-Fi only / manual); **no 60-second polling**; `navigator.storage.persist()`; install prompt; update banner |
| `public/js/field/home.js` | Own entries only; other-people table; install card; "Upload now" ignores the setting once |
| `public/js/field/new-entry.js` | New entries tagged with their owner; can't open someone else's entry |
| `public/js/field/entries.js`, `conflict.js` | Own entries only |
| `public/js/field/compress.js` | Photos **1024 px, quality 0.65** (~80–150 KB each, all on the phone, no signal needed) |
| `public/sw.js` | Cache-first (zero data in normal use); saves any missing screens right after sign-in; updates apply on next open or "Restart now"; version `srca-field-v2` |
| `public/manifest.webmanifest` | PNG icons + `id` so Chrome offers Install |
| `public/css/field.css` | 4-item nav, update banner, install card, table, wrapping long buttons |

### Docs
`README.md`: two login doors, install/update rule, shared phones, battery & data settings, MFA and on-phone data notes.

## Team rules introduced
- **Changed any field-app file? Bump `VERSION` in `public/sw.js`.** Otherwise phones keep the old copy.
- **Field screens must never contain personal data** (names, tokens). Fill them in with JavaScript from the phone's stored identity.
- **Changing how entries are stored on the phone?** Add upgrade code in `public/js/field/db.js` (`onupgradeneeded`).

## Tested
- Acceptance test: 10 entries with photos in airplane mode → reconnect → 10 on the server, 0 duplicates, all recorded by the right person.
- Shared phone: Joseph signs out **with no signal**, with 2 drafts + 1 unsent entry → warning shown → Peter signs in → sees only his own work plus "Joseph Maeli: 2 drafts, 1 not uploaded" → Peter's sync does **not** upload Joseph's entry → Peter can't open Joseph's draft by URL → Joseph signs back in → his entry uploads as Joseph, drafts intact.
- Manual upload mode holds entries until "Upload now"; Wi-Fi mode explains when the phone can't detect Wi-Fi.
- 0 network requests while idle for 70 seconds (battery).
- Chrome installability check: passes (only "incognito," from the test browser).
- Update banner appears after a version bump; "Restart now" switches versions.
- Earlier API edge cases (duplicates, consent, conflicts, roles) and the admin/public demo story still pass.
- Accessibility (axe, WCAG 2.2 AA): 29 screens, 0 violations.
- First load over the wire (gzipped): field login 7 KB, field screens 16–23 KB.

## Known limits
- Signing in always needs signal (by design: passwords aren't stored on the phone).
- Only the field app works offline; admin and public sites are online-only.
- Field data waiting on a phone isn't encrypted. Other accounts can't see it in the app, but someone with the phone and technical skill could.
- iPhones aren't the target (field phones are Android). The app works in Safari, but installs and storage protection behave differently there.
