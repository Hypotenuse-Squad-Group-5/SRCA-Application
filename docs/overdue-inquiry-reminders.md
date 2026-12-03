# Overdue inquiry email reminders

The application checks for overdue inquiries during the 9:00 a.m. hour, Monday
through Friday, using the Pacific/Guadalcanal timezone.

An inquiry qualifies only when:
- It has no first_response_at timestamp.
- It is not closed or confirmed as spam by staff. An AI spam suggestion alone
  does not stop reminders.
- It has an active assigned admin/editor.
- More than five business days have elapsed (weekends excluded).

The first successful reminder is sent to the assigned staff member. A unique
database row records that reminder, so the same inquiry is not emailed again.
If delivery fails, no reminder row is written and the next weekday run retries.
The reminder does not clear the overdue flag; staff must use the inquiry's
"Mark as responded" action after actually contacting the submitter.

## Database

For an existing database, apply db/07_inquiry_overdue_reminders.sql.
Fresh databases also get the table from db/01_schema.sql.
Do not use npm run db:reset against a database containing real data.

## Amazon SES configuration (AWS teammate)

1. Verify the organization's sending domain or sender address in Amazon SES.
2. Request production access if the SES account is still in the sandbox.
3. Attach an IAM instance profile/role to the Elastic Beanstalk EC2 instances.
4. Grant the role ses:SendEmail for the verified SES identity in the selected region.
5. Set these Elastic Beanstalk environment properties:
   - AWS_REGION: the SES region, such as us-west-2.
   - SES_FROM_EMAIL: the verified sender address.
   - APP_URL: the public HTTPS site URL, used in reminder links.
6. Ensure the instance profile can use EC2 Instance Metadata Service v2. The code
   obtains temporary role credentials from IMDSv2; no long-lived AWS access keys
   need to be stored in environment variables.

The reminder integration calls SES directly using Node's built-in HTTPS/fetch and
AWS Signature Version 4; no additional npm package is required. The existing
general-purpose mailer.send() remains in development/mock mode. Only the new
overdue reminder path calls mailer.sendSes().

## Operational notes

- The job runs inside the application and uses a PostgreSQL advisory lock, so
  multiple Elastic Beanstalk instances do not run the batch simultaneously.
- It checks once during the 9 a.m. Honiara hour. If the application is down for
  that hour, it will try again on the next weekday.
- Public holidays are not excluded yet; only Saturdays and Sundays are excluded.
- Check application logs for [overdue-reminders] messages after deployment.
