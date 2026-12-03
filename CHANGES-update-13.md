# Update 13: final-day coding items (Corey's list #1, #2, #3, #4)

Built on main from 12/2 at 9:11 PM.

## Database: run once on RDS
| File | What it does | Safe to re-run? |
|---|---|---|
| `db/14_import_uploads.sql` | Admin → Import keeps the uploaded spreadsheet in the database between steps, so it works with 2+ servers | Yes |

(If not done yet: 10, 11, 12, 13 first, in order.)

## #3 Admin → Projects & businesses (new menu item "Projects")
- **List** of every project and SR&C business: pillar, kind, place and pin, start date, field reports so far, active or turned off.
- **Add / edit:**
  - name, pillar, kind (project or SR&C business), one sentence about it, place, start date;
  - **map pin**: click the map, or type latitude/longitude; spots outside the Solomon Islands are refused.
- **A new business gets its own page in Admin → Content automatically** ("Business — <name>"). Renaming it renames that page.
- **Turn off** (untick Active): it leaves the field app's list, the Impact Map and the public pages. Field entries and history stay. Nothing is ever deleted.
- **Permissions:** admins and editors edit; viewers can look. Every add and change is in Staff activity, with before and after.
- **Done-when check:** "HER Project – Makira" was added as a business. It showed in the field app's project list, on the Impact Map, in Our Businesses with its own profile page, and in Content.

## #1 Real email (Amazon SES)
- **Inquiry form:**
  - The auto-reply goes to the visitor.
  - The alert goes to the **suggested owner's email address** (or every admin when nobody is suggested). The old code sent it to a name.
- **Removal form (also mock before, not on Corey's list):** a confirmation to the requester, and an alert to **every admin's** email. The old code sent it to the text "SR&C admins".
- Sends through SES when `AWS_REGION` and `SES_FROM_EMAIL` are set; otherwise it prints to the log (local).
- Emails go out in the background: the thank-you page never waits, and a mail problem never breaks a form. It's logged as `[mailer] SES failed`.
- DEPLOYMENT §9 rewritten: domain + DKIM/SPF/DMARC, the sandbox and verified inboxes, the no-domain fallback, `APP_URL`.

## #2 Photos in S3 (lets Beanstalk run 2+ servers)
- Set `S3_BUCKET` and field photos are saved to and served from S3 (private bucket, encrypted; the app still checks consent and approval before showing one).
- Credentials come from the server's role (LabRole). There are no keys in the app.
- Photos saved on a server's disk before the switch still show. `npm run photos-to-s3` copies them into the bucket (safe to run twice).
- If S3 can't save a photo, the phone keeps it and retries later, so nothing is lost.
- **Admin → Import** also needed fixing for 2+ servers: its in-between file now lives in the database (migration 14).
- DEPLOYMENT §14 rewritten with the click-by-click steps: bucket, `S3_BUCKET`, copy old photos, then max capacity 2.
- New dependency: `@aws-sdk/client-s3` (in package.json; Beanstalk installs it).

## #4 AI accuracy script
- `AI_MODE=gemini GEMINI_API_KEY=… npm run ai-accuracy -- tools/<your-30>.csv`
- Reports accuracy for **type, pillar, spam and owner**, plus overall, and lists every miss. It saves a results CSV.
- It also gives a **token count per call** and per month (100 and 500 inquiries) for the README cost estimate. Set `GEMINI_PRICE_IN` / `GEMINI_PRICE_OUT` (US$ per million tokens) to get dollars.
- `tools/ai-accuracy-template.csv` shows the columns, with 3 sample rows. **Write and label the 30 before running it.**

## Tests run
- New:
  - Projects (18 checks).
  - Two app servers with separate disks sharing one S3 look-alike (10): a photo uploaded on one loads from the other; old disk photos still show and copy over; an import started on one server continues on the other.
  - Email in dev mode and with SES failing (forms still succeed instantly).
  - AI script in mock mode and with Gemini unavailable.
- Re-run:
  - Every earlier suite: security 63, users 19 and 15, MFA 10, sign-out 5, field UI 27, field 18, review flow 20, stories 14, content 23, forms 9, map 24, menus 6, focus 7.
  - The teammate's unit tests (19), axe (0 violations on 45 screens), form smoke (0 server errors).
