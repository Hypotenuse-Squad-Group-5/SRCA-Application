# AI database change log

## Current AI work — December 3, 2026

No new schema changes or migrations are required by the triage or email-draft improvements.

Existing fields used:
- `staff_users.job_title` and `inquiries.owner_id` for owner suggestions.
- `inquiries.submitted_details` for the current organization's name, role and allocation preferences.
- `inquiries.triage_by_staff` with `triage_is_spam` for staff spam confirmation.
- `ai_overrides` for staff decisions.
- `inquiries.ai_draft_reply` and `ai_reply_generation_count` for drafts and the shared three-attempt limit.
- The existing session JSON temporarily preserves unsaved edits after failed revision attempts.

Organizational facts are explicitly curated in `lib/aiReplyContext.js`. Published page content is not automatically approved AI knowledge. Revision instructions are not saved as permanent correspondence or new columns. Existing drafts are not rewritten automatically.

## Earlier local database synchronization

Before this AI work, the local PostgreSQL 18 `srca` database received existing repository migrations 14, 15 and 18, missing About profile defaults from migration 17, and a refreshed `public_results` view. These were existing repo definitions, not new migrations introduced by the AI work. Production database status was not checked or changed.

## Donor-update improvements — December 3, 2026

No schema changes or migrations. The existing `field_entries.hours_worked`, dates, entry types, metrics and story consent fields now feed correct source-backed reports. Existing session JSON stores one working draft, selected story digests and a source digest for revalidation. Existing daily-usage and audit tables track generation, save and reviewed export operations. No production database was changed.

## Privacy, owner decisions and handoff documentation — December 3, 2026

No schema changes or migrations. Existing session JSON now holds an explicitly reviewed safe inquiry summary and its source digest. Existing `ai_overrides` captures owner decisions against the AI suggestion, including bulk decisions and unassignment, with existing audit records for the staff action. The privacy disclosure's technical AI section is rendered from current application behavior so older stored policy wording does not claim raw messages are transmitted. No original inquiry, contact or stored policy content is rewritten by this change.
