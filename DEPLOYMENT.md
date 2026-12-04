# Deploying SR&C to AWS

This is the step-by-step guide to putting the site online and keeping it running.
It is written so someone at SR&C (or the next volunteer developer) can follow it
without the student team in the room.

**How it fits together**

```
GitHub (main branch)
   │  push / merged PR
   ▼
GitHub Actions  ── .github/workflows/deploy.yml ──►  S3 (zipped app)
                                                         │
                                                         ▼
Visitors ─ https ─► Route 53 (DNS) ─► Load balancer (HTTPS, ACM certificate)
                                             │
                                             ▼
                                    Elastic Beanstalk: Node.js app (app.js)
                                       │                 │
                     Secrets Manager ──┘                 ▼
                     (DB password,              RDS PostgreSQL
                      session secret)           (all data + login sessions)
```

**Current team setup** (from `deploy.yml`):
- Region: `us-east-1`
- Elastic Beanstalk application: `src-web-app`
- Environment: `Src-web-env`
- Deploy bucket: `elasticbeanstalk-us-east-1-441214867789`
- GitHub signs in to AWS with OIDC using the repo variable `AWS_ROLE_ARN`, so no AWS keys are stored in GitHub.

> **Golden rules**
> 1. Never run `npm run db:reset` against RDS. It deletes everything.
> 2. Never commit `.env` or any password or key.
> 3. Never set `MFA_DEV_BYPASS_CODE` on AWS. The app ignores it in production anyway.
> 4. Database changes go to RDS as **numbered migration files**, run once each, in order.

---

## Contents
1. [Accounts you need](#1-accounts-you-need)
2. [Create the database (RDS)](#2-create-the-database-rds)
3. [Load the database for the first time](#3-load-the-database-for-the-first-time)
4. [Store the secrets (Secrets Manager)](#4-store-the-secrets-secrets-manager)
5. [Create the Elastic Beanstalk environment](#5-create-the-elastic-beanstalk-environment)
6. [Environment properties (the app's settings)](#6-environment-properties-the-apps-settings)
7. [Automatic deploys from GitHub](#7-automatic-deploys-from-github)
8. [HTTPS and the web address](#8-https-and-the-web-address)
9. [Email (Amazon SES)](#9-email-amazon-ses)
10. [After the first deploy: lock it down](#10-after-the-first-deploy-lock-it-down)
11. [Every later change](#11-every-later-change)
12. [Backups and a tested restore](#12-backups-and-a-tested-restore)
13. [Rolling back a bad deploy](#13-rolling-back-a-bad-deploy)
14. [Field photos: where they live](#14-field-photos-where-they-live)
15. [Monthly costs](#15-monthly-costs)
16. [Troubleshooting](#16-troubleshooting)
17. [Handoff checklist](#17-handoff-checklist)

---

## 1. Accounts you need

All of these must be in **SR&C's name** before handoff (see README → "Accounts SR&C must own").

| Account | Used for |
|---|---|
| AWS (with billing alerts on) | Everything below |
| GitHub organization | The code and automatic deploys |
| Domain registrar (or Route 53) | The web address, e.g. `solomonriseandcare.org` |

In AWS, turn on **Billing → Budgets** with an email alert at $40 and at $80 a
month, so a surprise bill is caught early.

---

## 2. Create the database (RDS)

AWS console → **RDS → Create database**:

| Setting | Value |
|---|---|
| Engine | PostgreSQL (16 or newer) |
| Template | Free tier / Dev-Test |
| Instance | `db.t4g.micro` (plenty for this site) |
| Storage | 20 GB gp3, autoscaling on |
| DB instance identifier | `srandc-db` |
| Master username | `srandc_admin` |
| Password | Self managed. Generate a long one and keep it for step 4. |
| Public access | **No** |
| VPC security group | New: `srandc-db-sg` |
| Initial database name | `srandc` (under *Additional configuration*) |
| Automated backups | **On**, retention **7 days** |
| Encryption | On (default) |
| Deletion protection | **On** |

After the Beanstalk environment exists (step 5), edit `srandc-db-sg` so it
accepts **PostgreSQL (5432) only from the Beanstalk instances' security group**,
not from anywhere.

---

## 3. Load the database for the first time

The database is private, so you need a way in. Pick one:
- **Easiest for a one-off:** temporarily allow your own IP in `srandc-db-sg` and
  set *Public access = Yes*. Load the data, then **switch both back** straight away.
- **Better:** connect through a small "bastion" EC2 instance or AWS CloudShell in the same VPC.

Then, in pgAdmin (or `psql`) connected to the `srandc` database, run these files
**in this order, once each**:

```
db/01_schema.sql                  creates all tables
db/02_seed.sql                    starting content, pillars, projects, demo staff
db/03_removal_requests.sql
db/04_public_result_baselines.sql
db/04_review_and_mfa.sql
db/05_rename_sr_and_c.sql
db/06_story_consent_confirmation.sql
db/07_inquiry_overdue_reminders.sql
db/08_business_profiles.sql
db/09_account_security.sql
db/10_reusable_staff_email.sql
db/11_content_drafts.sql          one draft per page, version numbers, new content pages
db/12_inquiry_ai_reply_limit.sql
db/13_donor_update_limit.sql
db/14_import_uploads.sql          import steps work on any server
db/15_inquiry_email_templates.sql editable inquiry confirmation emails
db/16_about_leadership_placeholder.sql
db/17_about_leadership_profiles.sql
db/18_content_photos.sql          photo upload in Admin → Content
db/19_filler_content.sql          sample names instead of "pending" text (only where untouched)
db/20_restore_leadership_placeholders.sql
db/21_about_sample_profiles_pending.sql   (fixed 12/3: run the fixed copy)
db/22_update_about_leadership_intro.sql   (fixed 12/3: run the fixed copy)
db/23_crud_archive_controls.sql
db/24_exclude_withdrawn_entries.sql
db/25_hidden_library_photos.sql   hide built-in photos from the photo choices
```

For a brand-new EMPTY database you can instead run the single file
`db/srca_full.sql` (all of the above joined in order). Never run it, or
`01_schema.sql`, on a database that already has data: both drop every table.

(Alphabetical order is the right order. It's what `db/reset.js` does locally.)

> `02_seed.sql` creates **demo staff accounts with a known password**
> (`Intex2026!`) and a **shared demo MFA key**, both published in this repo.
> On the live site (`NODE_ENV=production`) **those accounts are refused at
> sign-in**, so nobody who has read the README can get in. To get the first
> admin in on a fresh database, see step 10, "First admin on a new database".

---

## 4. Store the secrets (Secrets Manager)

AWS console → **Secrets Manager → Store a new secret → Other type of secret →
Plaintext**. Create two secrets, each holding just the value (no JSON):

| Secret name | Value |
|---|---|
| `srandc/db-password` | the RDS master password from step 2 |
| `srandc/session-secret` | a long random string, e.g. from `openssl rand -hex 32` |

Copy each secret's **ARN**; step 6 needs them.

The Beanstalk instance role (usually `aws-elasticbeanstalk-ec2-role`) needs
permission to read them. Add an inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "secretsmanager:GetSecretValue",
    "Resource": ["arn:aws:secretsmanager:us-east-1:<account-id>:secret:srandc/*"]
  }]
}
```

---

## 5. Create the Elastic Beanstalk environment

AWS console → **Elastic Beanstalk → Create application**:

| Setting | Value |
|---|---|
| Application name | `src-web-app` (must match `deploy.yml`) |
| Environment name | `Src-web-env` (must match `deploy.yml`) |
| Platform | **Node.js 22** (or 20) on **Amazon Linux 2023**, latest platform version |
| Application code | Sample application. GitHub replaces it on the first deploy. |
| Preset | **High availability** (gives you a load balancer, needed for HTTPS) |
| Instance type | `t3.micro` or `t4g.small` |
| Capacity | Min 1, max 2 instances |
| VPC | Same VPC as the database |
| Health check path | `/health` (under *Processes*) |

The app starts with `npm start` (see `Procfile`) and listens on the port
Beanstalk gives it (`PORT`).

Logins are stored **in the database**, not in server memory. So two instances,
or an instance being replaced, never logs anyone out.

---

## 6. Environment properties (the app's settings)

Beanstalk → `Src-web-env` → **Configuration → Updates, monitoring, and logging →
Environment properties**.

**Plain text:**

| Name | Value | Notes |
|---|---|---|
| `NODE_ENV` | `production` | Turns on secure cookies and HTTPS redirect, and turns off the MFA bypass |
| `DB_HOST` | RDS endpoint, e.g. `srandc-db.xxxx.us-east-1.rds.amazonaws.com` | |
| `DB_PORT` | `5432` | |
| `DB_USER` | `srandc_admin` | |
| `DB_NAME` | `srandc` | |
| `DB_SSL` | `true` | RDS requires SSL |
| `APP_URL` | `https://<your domain>` | Used in staff email links |
| `AI_MODE` | `gemini` for live AI, `mock` for demos | `off` disables AI |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Must be accessible to the API account |
| `UPLOAD_DIR` | `/var/app/uploads` | **Important. See section 14.** |
| `DB_SSL_CA` | `/etc/pki/rds/global-bundle.pem` | Lets the app check it's really talking to RDS. `.ebextensions/rds-ca.config` downloads the file |
| `AWS_REGION` | the SES region, e.g. `us-east-1` | Only needed for email (step 9) |
| `SES_FROM_EMAIL` | the verified sender, e.g. `hello@<domain>` | Only needed for email |
| `S3_BUCKET` | the photo bucket name | Turns on S3 photo storage (step 14). Needed for 2+ servers |
| `APP_URL` | the site's address, e.g. `https://<domain>` | Links in staff alert emails |

**Secrets** (set *Source* to **Secrets Manager** and paste the ARN):

| Name | Secret |
|---|---|
| `DB_PASSWORD` | `srandc/db-password` |
| `SESSION_SECRET` | `srandc/session-secret` |
| `GEMINI_API_KEY` | A Secrets Manager secret holding the Gemini API key |

For the Gemini secret, store the key alone as plaintext, or use the supported
JSON-key selector if the secret is JSON. Do not pass the entire JSON object or
an ARN as a regular plaintext environment property. The app reads
`process.env.GEMINI_API_KEY`; Beanstalk must resolve the secret into that property.
Ensure the instance role can read the secret (and decrypt it if required).
After changing a secret, refresh the environment so running instances receive it.
See [AWS secret environment variable guidance](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/AWSHowTo.secrets.env-vars.html).

Run `node tools/ai-health.js` with the same environment as the running app to
check AI configuration and make one synthetic donor-update request. It prints
only configuration flags, HTTP status and pass/fail; it does not print the key,
provider error messages or generated content. Running it in an ordinary SSH
shell without the application's environment does not verify the app configuration.
HTTP 400/403 can indicate key restrictions or access/configuration problems,
404 model availability, and 429 quota/rate limits; inspect provider-side diagnostics
to confirm the cause. A 200 followed by `outputRejected: true` means the opening
failed application checks. No database records are read or changed.

**Never add:** `MFA_DEV_BYPASS_CODE`, `ALLOW_REMOTE_RESET`.
(`MFA_DEV_BYPASS_CODE` is ignored in production and with any non-local database anyway.)

**Leave out unless you need them:**
- `TRUST_PROXY`: the app already works out the visitor's real address behind the load balancer.
- `ALLOW_DEMO_LOGINS=yes`: an emergency switch that lets the published demo accounts sign in on the live site. Use it only to get back in and reset accounts, then **delete it**.

Click **Apply**. The environment restarts with the new settings.

---

## 7. Automatic deploys from GitHub

`.github/workflows/deploy.yml` runs on every push to `main`. It:
1. zips the repository (without `.git`, `node_modules` or `.env`);
2. uploads the zip to the S3 deploy bucket;
3. creates a new Beanstalk "application version" named after the commit;
4. switches `Src-web-env` to it. Beanstalk runs `npm install` and `npm start`.

One-time setup (already done for the student team; redo it in SR&C's account):
1. **IAM → Identity providers → Add provider**:
   - type: OpenID Connect;
   - URL: `https://token.actions.githubusercontent.com`;
   - audience: `sts.amazonaws.com`.
2. **IAM → Roles → Create role → Web identity**, using that provider.
   - Limit it to the repo: condition `token.actions.githubusercontent.com:sub` = `repo:<org>/<repo>:ref:refs/heads/main`.
   - Permissions: `AdministratorAccess-AWSElasticBeanstalk` plus read/write on the deploy S3 bucket.
3. GitHub repo → **Settings → Secrets and variables → Actions → Variables**: add `AWS_ROLE_ARN` = the role's ARN.
4. If the account ID changes, update the **bucket name** in `deploy.yml`. It contains the account number.

To check the AWS connection without deploying, run the **"Test AWS OIDC Identity"**
workflow by hand from the Actions tab.

**Deploy = merge a PR into `main`.** Watch it in GitHub → Actions. When it's green,
Beanstalk → Events shows "Environment update completed successfully".

---

## 8. HTTPS and the web address

1. **Certificate:** AWS **Certificate Manager (ACM)** in `us-east-1` → Request public
   certificate for `<domain>` and `www.<domain>` → DNS validation → *Create records
   in Route 53* → wait for "Issued".
2. **Load balancer:** Beanstalk → Configuration → **Load balancer** → Add listener:
   - port **443**, protocol HTTPS, the ACM certificate;
   - security policy: the recommended TLS 1.2/1.3 one.

   Keep the port 80 listener: the app itself redirects HTTP to HTTPS (`app.js`).
3. **DNS:** Route 53 → hosted zone for `<domain>` → create **A record, Alias** → *Alias
   to Elastic Beanstalk environment* → `Src-web-env`. Add the same for `www`.
4. Set `APP_URL` (step 6) to the `https://` address.
5. Test: `http://<domain>` should jump to `https://<domain>`, with a padlock and no warnings.

---

## 9. Email (Amazon SES)

With `AWS_REGION` and `SES_FROM_EMAIL` set, the app sends real email through SES
(`lib/mailer.js`); without them it only prints emails to the log. Emails sent:
- inquiry form: an auto-reply to the visitor, and an alert to the suggested owner
  (or every admin when no owner is suggested);
- removal form: a confirmation to the requester, and an alert to every admin;
- weekday overdue-inquiry reminders to the owner.

A mail problem never breaks a form: the visitor's message is already saved, and
the failure shows in the log as `[mailer] SES failed`.

1. SES → **Verified identities → Create identity → Domain** `<domain>`. Add the DKIM
   CNAME records SES shows to the domain's DNS. Add SPF (`v=spf1 include:amazonses.com ~all`
   on a custom MAIL FROM subdomain) and a DMARC record (`_dmarc` TXT `v=DMARC1; p=none; rua=mailto:<you>`).
   **No domain?** You can only verify single addresses (Create identity → Email address);
   mail sends, but DKIM/DMARC can't pass and it may land in spam.
2. While SES is in the **sandbox**, it only delivers to verified addresses: verify each
   demo inbox (staff accounts and the test "visitor" address). Request **production
   access** when going live.
3. The server role needs `ses:SendEmail` (LabRole in Learner Lab may or may not allow it:
   send a test inquiry and check the log).
4. Set `AWS_REGION` and `SES_FROM_EMAIL` (step 6). `APP_URL` makes the links in alerts point at the live site.

---

## 10. After the first deploy: lock it down

### How staff accounts work
- An admin adds a person in **Admin → Users** and sees **only a temporary password**
  (it works for 72 hours). The admin passes it on in person or by phone.
- At first sign-in the person **chooses their own password** and **scans a QR code** into
  Google or Microsoft Authenticator. They then type one code to prove it works.
  The admin never knows either.
- **Reset password** gives a new temporary password and keeps their authenticator.
  **Reset password + authenticator** is for a lost phone: they scan a new QR code.
- Both resets sign that person out everywhere. Changing someone's role takes effect on their next click.
- Anyone can change their own password: **Change password** in the admin menu, or
  **Account → Change my password** in the field app.
- **Edit details** (under each name) fixes a name, username or email.
- An account made by mistake that has **never signed in** can be deleted there too.
- Everyone else is deactivated (untick **Active**), so their history stays. A
  deactivated account's email can be used for a new account.

### A site that already has the demo accounts (the student team's AWS site)
The live site refuses the published demo sign-in. **Before** you deploy update 8 (or
any later version), while the old version is still running:
1. Sign in as `admin` on the live site. Go to **Admin → Users**.
2. For **every account that will be used** (including `joseph` or `peter` if you demo
   the field app), click **New password + authenticator**. Write down each temporary
   password and authenticator key it shows, and add each key to the phone that person
   (or your demo team) will use.
3. Do your own `admin` account **last**, and add its new key to your phone before leaving the page.
4. Deactivate the demo accounts nobody needs.
5. Now deploy. After update 8, those accounts just sign in normally.

Forgot to do it first and now nobody can sign in? Two ways back in:
- **Emergency switch:** add the environment property `ALLOW_DEMO_LOGINS` = `yes`, sign in
  as `admin` with the demo password, reset every account in **Admin → Users**, then
  **remove** `ALLOW_DEMO_LOGINS`.
- **reset-login script:** see the next part.

### First admin on a new database
On a database loaded from `02_seed.sql`, give the admin account a temporary password
from any computer that can reach the database, with the same `DB_*` settings as
Beanstalk:
```
npm run reset-login -- admin
```
It prints a temporary password. Sign in with it on the live site and set your own
password and authenticator. Then add the real staff in **Admin → Users**, and
deactivate every demo account. (Reaching a private RDS database is the same as in step 3.)

### Checklist before real people use it
- [ ] Every person has their own account; no active account shows **"! Demo sign-in"** in Admin → Users.
- [ ] Delete the demo field entries and demo inquiries, or start from an RDS database
      loaded with only `01`, the migrations and the real content.
- [ ] `MFA_DEV_BYPASS_CODE` and `ALLOW_DEMO_LOGINS` are **not** environment properties.
- [ ] `SESSION_SECRET` is set. If it's missing, the log says so and everyone is signed out on every restart.
- [ ] `DB_SSL_CA` is set. If it's missing, the log warns that the database certificate isn't checked.
- [ ] `srandc-db-sg` accepts 5432 **only** from the Beanstalk security group, and RDS *Public access* = **No**.
- [ ] Photo consent confirmed with SR&C (see `lib/photos.js`).

---

## 11. Every later change

1. Make the change on a branch and open a PR. A teammate reviews it, then you merge it.
2. GitHub Actions deploys it (step 7).
3. **If the PR added a database migration** (`db/09_….sql`, etc.), run that file
   **once** on RDS in pgAdmin. Run it **before** merging if the new code needs the
   new column. Every migration in this repo is written to be safe to run on a
   database that already has data. Several are safe to re-run; each file says so at the top.
4. **If the PR changed any field-app file** (`views/field/*`, `public/js/field/*`,
   `public/css/field.css`), bump `VERSION` in `public/sw.js`. Otherwise phones keep
   the old cached version.

---

## 12. Backups and a tested restore

**What's backed up:**
- **RDS automated backups:** daily snapshot plus transaction logs, kept 7 days. You
  can restore to any second in that window.
- **Manual snapshot before risky changes:** RDS → `srandc-db` → Actions →
  **Take snapshot** (e.g. `before-migration-09`). Manual snapshots are kept until you delete them.
- **The code** lives in GitHub. Every deployed version is also a zip in the S3 deploy bucket.
- **Field photos:** see section 14. They are **not** in the database backup yet.

**Tested restore (do this once before handoff, then every 6 months):**
1. RDS → `srandc-db` → Actions → **Restore to point in time** → "Latest restorable time".
   - New identifier: `srandc-db-restore-test`.
   - Instance: `db.t4g.micro`.
   - Same VPC and security group.
2. Wait until it's *Available* (10–20 minutes).
3. Connect to it with pgAdmin and check that the counts match the live database:
   ```sql
   SELECT (SELECT COUNT(*) FROM field_entries) AS entries,
          (SELECT COUNT(*) FROM inquiries)     AS inquiries,
          (SELECT COUNT(*) FROM staff_users)   AS staff,
          (SELECT MAX(created_at) FROM audit_log) AS last_change;
   ```
4. Write the date, the restore time and the counts in the handoff document.
5. **Delete** `srandc-db-restore-test` (it costs money while it runs).

**Real disaster recovery:** restore as above, then point `DB_HOST` (step 6) at the
restored instance and Apply. The site reconnects with no code change.

---

## 13. Rolling back a bad deploy

- **Quickest:** Beanstalk → **Application versions** → pick the last good version →
  **Deploy** to `Src-web-env`. This takes about 2 minutes.
- **Then fix the code:** in GitHub, **Revert** the bad PR and merge the revert, so the
  next automatic deploy doesn't bring the problem back.
- **If a migration caused it:** migrations here only *add* things, so the old code
  usually still works with the new database. If data was damaged, restore from the
  snapshot you took before the migration (section 12).

---

## 14. Field photos: where they live (S3)

Field photos are saved in **Amazon S3** when the `S3_BUCKET` environment property
is set, and on the server's disk when it isn't (local development). S3 is shared
by every server and survives deploys and server replacements, so with S3 on you
can run **2 or more servers** (high availability). Code: `lib/photoStore.js`.

**Turn it on (once):**
1. S3 → **Create bucket**, e.g. `srandc-photos-<something>`, region **us-east-1**.
   Leave **Block all public access ON** (photos are served through the app, which
   checks consent and approval first). Default encryption: SSE-S3.
2. Give the Beanstalk servers access. In AWS Academy Learner Lab the servers run
   as **LabRole**, which already can. Elsewhere, add a policy to the instance role
   allowing `s3:PutObject`, `s3:GetObject` and `s3:ListBucket` on that bucket.
3. Beanstalk → Configuration → Environment properties: `S3_BUCKET=<bucket name>`
   (optional: `S3_REGION` if not us-east-1). Apply.
4. **Copy photos already on the server's disk** into the bucket: connect to the
   server (EC2 → the instance → Connect → Session Manager), then
   `cd /var/app/current && sudo -E npm run photos-to-s3`. Safe to run twice.
   (Older photos still show from disk until then.)
5. Now raise **Capacity → Instances: min 1, max 2** (or more).

Also needed for 2+ servers (already done in code): Admin → Import keeps uploads
in the database (`db/14_import_uploads.sql`), and sign-ins are in the database
(shared). Rate limits (sign-in attempts, contact form) are counted **per server**,
so with 2 servers the limits are effectively doubled.

---

## 15. Monthly costs

Estimates for `us-east-1`, small traffic. **Confirm them in the
[AWS Pricing Calculator](https://calculator.aws/) before handoff.** Prices change.

| Item | Size | Est. per month |
|---|---|---|
| Elastic Beanstalk itself | — | $0 (you pay for what it runs) |
| EC2 instance | 1 × `t3.micro`, on all month | ~$8 |
| Application Load Balancer | 1, light traffic | ~$17–20 |
| RDS PostgreSQL | `db.t4g.micro`, 20 GB, single-AZ | ~$14–16 |
| RDS backups | 7 days, ≈ database size | ~$0 (free up to the database size) |
| Secrets Manager | 2 secrets | ~$0.80 |
| Route 53 | 1 hosted zone | ~$0.50 |
| Domain name | `.org` | ~$1–2 (about $12–20 a year) |
| S3 (deploy zips, later photos) | a few GB | <$1 |
| SES email | a few hundred emails | ~$0 |
| Data transfer out | light | ~$1–3 |
| **Total** | | **≈ $45–55 a month** |

Ways to spend less:
- delete old application versions in S3 now and then;
- use a single-instance environment without a load balancer (saves about $18), but then
  HTTPS has to be set up on the instance itself, which is more work to maintain;
- AWS's free tier covers EC2 and RDS for the first 12 months on a new account.

---

## 16. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Deploy action fails at "Configure AWS credentials" | OIDC role or `AWS_ROLE_ARN` wrong | Run the "Test AWS OIDC Identity" workflow; check the role's trust condition matches the repo |
| Environment goes **Red / Severe** after deploy | App crashed on start | Beanstalk → **Logs → Request last 100 lines**; look in `web.stdout.log` |
| Log says `ECONNREFUSED` or a timeout to the DB | Security group or `DB_HOST` | Allow 5432 from the Beanstalk security group; check the endpoint |
| Log says `no pg_hba.conf entry … no encryption` | SSL off | `DB_SSL=true` |
| Site loads but can't stay logged in | `NODE_ENV=production` without HTTPS | Finish step 8, or reach the site through `https://` |
| `relation "…" does not exist` | A migration wasn't run on RDS | Run the missing `db/0X_….sql` once |
| Field photos missing after a deploy | `UPLOAD_DIR` not set | Section 14 |
| Phones show the old field app | `VERSION` in `public/sw.js` not bumped | Bump it and deploy |
| Log says `[uploads] UPLOAD_DIR … not usable` | The folder wasn't created | Check that `.ebextensions/uploads.config` is in the deployed zip; redeploy |
| Sign-in says "still uses the practice sign-in from the demo" | A seed/demo account on the live site | Step 10, "A site that already has the demo accounts" |
| Sign-in says "That temporary password has expired" | More than 72 hours passed | An admin clicks **Reset password** again |
| Log says `SESSION_SECRET is not set` | The secret isn't attached | Step 4 and step 6 (Secrets Manager) |
| Log says `DB_SSL_CA … can't be read` | The certificate bundle didn't download | Check that `.ebextensions/rds-ca.config` is in the zip and the instance can reach the internet; redeploy |
| Every sign-in attempt gets "Too many requests" | 10 failed tries from one address in 15 minutes | Wait 15 minutes; it only counts **failed** tries |

---

## 17. Handoff checklist

- [ ] AWS account, GitHub organization and domain are in SR&C's name, with billing alerts on
- [ ] Steps 2–8 done in SR&C's account; the site is on `https://<domain>`
- [ ] `UPLOAD_DIR` set (or photos moved to S3)
- [ ] No demo accounts active; every person set up their own password and authenticator (step 10)
- [ ] One **tested restore** recorded (section 12)
- [ ] Costs confirmed in the Pricing Calculator (section 15)
- [ ] SR&C staff have read the Admin guide (`/admin/help`)
