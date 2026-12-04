# Build, configure or buy: SR&C (Team 2-05)

The brief asked us to decide, for the **CRM**, **site management** and **email**,
whether SR&C should build, configure or buy, and to justify it. We decided per
component rather than for the whole system: we built only what nothing
available could do, and bought or configured everything else.

## Summary

| Component | Decision | What we used |
|---|---|---|
| CRM (inquiries, owners, statuses, follow-up) | **Build** (small) | Inquiries in Admin, in the same database as everything else |
| Site management (public pages, content, results) | **Build** | Admin → Content with drafts, review & publish, version history |
| Field data collection (offline) | **Build** | Offline web app (PWA) that saves to the phone first |
| Email (auto-replies, staff alerts) | **Buy / configure** | Amazon SES |
| Hosting, database, backups | **Configure** | AWS Elastic Beanstalk, RDS PostgreSQL, S3, Secrets Manager |
| Maps | **Configure** | Leaflet (open source) with Esri map tiles |
| AI drafting and triage | **Buy** (API) | Google Gemini API, with a person approving everything |
| Staff two-factor codes | **Buy** (free) | Google / Microsoft Authenticator apps |

## Why we built the core

SR&C's main problem isn't a missing website. It's that results recorded by
field staff (often with no signal) take weeks to reach the office and never
reach donors in a form they can trust. The pieces we built only work because
they share one database:

1. A field worker records a visit **offline** on a low-cost Android phone,
   with photos and consent.
2. It syncs when there's signal, without duplicates.
3. An office reviewer **approves** it.
4. Only then do the public numbers, Impact Map and stories update by
   themselves. Nobody retypes results into a web page.

Off-the-shelf products each cover one step:

- **Offline survey tools** (for example KoboToolbox or ODK) collect data offline
  very well, and can mark submissions as checked. But they don't publish approved
  results to a public website, or keep consent tied to each public photo and
  story. That would still mean building the website plus an integration.
- **Website builders** (for example WordPress or Squarespace) manage pages, but
  their numbers are typed in by hand. That is exactly what SR&C can't keep up
  with.
- **CRMs** (for example HubSpot's free CRM or Salesforce for nonprofits) are
  built around sales pipelines and fundraising, and would be one more account to
  manage. The client asked for no donations on the site, only inquiries routed to
  a named person, which needs a few screens, not a full CRM.

Joining three or four of these with custom integration code would cost more to
build and maintain than the small, focused app we built, and SR&C would pay for
and manage several accounts.

## Why we did NOT build the rest

- **Email:** sending email reliably (spam filtering, SPF/DKIM) is a solved
  problem. Amazon SES costs almost nothing at SR&C's volume and lives in the
  same AWS account. We only built the templates and the rules for when to send.
- **Hosting:** we configured managed AWS services (automatic backups, HTTPS,
  scaling across two zones) instead of running our own servers.
- **Maps, AI and authenticator apps** are mature services. Building them would
  add risk and no value.

## Trade-offs SR&C should know

- **We own the core code.** Changes need someone who can work in Node.js. The
  README, admin guide (/admin/help) and docs/RUNBOOK.md are written so a
  volunteer developer can pick it up.
- **The CRM is deliberately small** (inquiries, owners, statuses, notes, export).
  If SR&C later needs donor fundraising, it can export the CSV into a real CRM.
  We'd recommend buying one then, not extending ours.
- **Costs:** see DEPLOYMENT.md §15 for the monthly estimate. The bought pieces
  (SES, Gemini) are usage-based and small at SR&C's volume.
