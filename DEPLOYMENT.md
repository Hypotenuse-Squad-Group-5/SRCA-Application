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
```

(Alphabetical order is the right order. It's what `db/reset.js` does locally.)

> `02_seed.sql` creates **demo staff accounts with a known password**
> (`Intex2026!`) and a **shared demo MFA key**. That's fine for the Friday demo.
> For real use, step 10 replaces them.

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
| `AI_MODE` | `mock` | `mock` = built-in stand-in; see README "AI" |
| `UPLOAD_DIR` | `/var/app/uploads` | **Important. See section 14.** |
| `AWS_REGION` | the SES region, e.g. `us-east-1` | Only needed for email (step 9) |
| `SES_FROM_EMAIL` | the verified sender, e.g. `hello@<domain>` | Only needed for email |

**Secrets** (set *Source* to **Secrets Manager** and paste the ARN):

| Name | Secret |
|---|---|
| `DB_PASSWORD` | `srandc/db-password` |
| `SESSION_SECRET` | `srandc/session-secret` |

**Never add:** `MFA_DEV_BYPASS_CODE`, `ALLOW_REMOTE_RESET`.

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

Inquiry auto-replies and staff alerts currently **log to the server log**. Only the
overdue-inquiry reminder sends through SES (see `docs/overdue-inquiry-reminders.md`).
To switch sending on:
1. SES → **Verified identities → Create identity → Domain** `<domain>`. Add the DKIM
   records to Route 53, plus SPF and DMARC records.
2. Request **production access** (new SES accounts are in a "sandbox" that can only
   email verified addresses).
3. Give the Beanstalk instance role `ses:SendEmail` on that identity.
4. Set `AWS_REGION` and `SES_FROM_EMAIL` (step 6).

---

## 10. After the first deploy: lock it down

Before real people use it:
- [ ] Sign in as `admin` and go to **Admin → Users**:
  - give every real staff member their own account;
  - **reset every demo password**;
  - **reset MFA**, so each person scans their own authenticator code;
  - deactivate the demo accounts you don't need.
- [ ] Delete the demo field entries and demo inquiries, or start from an RDS
      database loaded with only `01` + the migrations + the real content.
- [ ] Confirm `MFA_DEV_BYPASS_CODE` is **not** an environment property.
- [ ] Set `srandc-db-sg` to accept 5432 **only** from the Beanstalk security group,
      and RDS *Public access* = **No**.
- [ ] Confirm photo consent with SR&C (see `lib/photos.js`).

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

## 14. Field photos: where they live

Photos uploaded from the field app are saved as files on the server's disk. By
default that folder is inside the app (`uploads/`). **Beanstalk replaces the app
folder on every deploy, so photos saved there are deleted on the next push to `main`.**

**Fix now (included):**
- `.ebextensions/uploads.config` creates `/var/app/uploads`, outside the app folder, on each server.
- Set `UPLOAD_DIR=/var/app/uploads` (step 6). The app then stores photos there, so they **survive deploys**.
- If that folder can't be used, the app warns in the log and falls back to `uploads/` instead of crashing.

**Still to do before real use (move photos to S3):** the folder above still lives
on **one server's disk**. If Beanstalk replaces the server, runs two servers, or the
environment is rebuilt, photos are lost or split between servers. The lasting fix is
to save photos in an **S3 bucket**. Only two places in the code handle photo files:
- saving: `routes/fieldApi.js`, the photo upload route;
- serving: `routes/public.js`, `/media/photo/:id`.

Until then, keep the environment at **one instance** (set capacity max = 1).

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

---

## 17. Handoff checklist

- [ ] AWS account, GitHub organization and domain are in SR&C's name, with billing alerts on
- [ ] Steps 2–8 done in SR&C's account; the site is on `https://<domain>`
- [ ] `UPLOAD_DIR` set (or photos moved to S3)
- [ ] Demo accounts replaced and MFA re-enrolled (step 10)
- [ ] One **tested restore** recorded (section 12)
- [ ] Costs confirmed in the Pricing Calculator (section 15)
- [ ] SR&C staff have read the Admin guide (`/admin/help`)
