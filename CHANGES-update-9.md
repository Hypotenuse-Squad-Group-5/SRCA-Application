# Update 9: edit and delete staff accounts, friendlier "too many attempts"

**Cumulative:** this zip includes updates 6, 7 and 8 as well, built on your main
from 12:58. If you already dragged in update 8, just drag this one over it.

## Do before merging
- Run `db/10_reusable_staff_email.sql` on RDS. It's safe and can be re-run.
- If you haven't yet, also run `db/09_account_security.sql` (update 8) and `db/08_business_profiles.sql` (update 6).
- Locally, `npm run db:reset` runs them all.
- Everything in update 8's "Do these BEFORE you merge" still applies if you haven't done it.

## What's new
**Admin → Users → Edit details** (under each person's name):
- Fix a name, username, email, job title or base location.
- Changing a username signs that person out; they sign in with the new one.
- A username or email that's already taken is refused with a clear message.

**Delete account**: inside Edit details, only for accounts that have **never signed in**:
- You must tick "Yes, delete … permanently" first.
- If the account is linked to anything (an entry, a note, and so on), it is refused and
  the page says to deactivate it instead, so no history ever points at nobody.
- You can't delete yourself.
- Every edit and deletion is in the audit log (a deletion keeps the name, username and email).

**A deactivated account no longer blocks its email**:
- Emails only have to be unique among *active* accounts (capitals ignored). Usernames
  stay unique across all accounts, so the audit log never mixes two people up.
- Reactivating an old account whose email is now someone else's is refused, with an explanation.

**"Too many requests"** is now the normal sign-in page with: *"Too many sign-in
attempts. For your safety, wait 15 minutes and try again. Still stuck? Call the
Honiara office and an SR&C admin can help."* The same goes for the field login and Change password.

## Your mistaken account
After merging and running migration 10, open Admin → Users, then **Edit details**
under the wrong account → tick the box → **Delete account**. (If it ever signed in,
untick Active instead; your email is then free for the right account.)

## Files
- **New:** `db/10_reusable_staff_email.sql`, `CHANGES-update-9.md`
- **Changed:** `routes/admin/users.js`, `views/admin/users.ejs`, `routes/auth.js`, `public/css/admin.css`, `views/admin/help.ejs`, `DEPLOYMENT.md`

## Tested
- New `user9_test` (19 checks, all pass):
  - edits;
  - the username change signing the person out;
  - duplicates refused;
  - email reuse after deactivation;
  - the reactivation conflict;
  - delete only when never signed in, with the confirm box, and not when linked or for yourself;
  - CSRF token and admin role required;
  - the friendly 429 page.
- Security checks (`sec8_test`, 63), MFA and the update 5 suites still pass.
  The update 5 entries-CSV row count is still lower because your teammate's sample data is smaller.
- Form test (74 forms, 0 server errors) and accessibility (0 issues on 45 screens) still pass.
