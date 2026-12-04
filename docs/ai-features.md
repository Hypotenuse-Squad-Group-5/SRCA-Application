# AI features: data flows, operation and handoff

## Scope and status

The three features are inquiry triage, inquiry reply drafting and donor-update drafting. They assist staff; they do not decide eligibility, transfer money or send AI-written correspondence automatically. These changes are local until reviewed, merged and deployed.

Provider: Google Gemini Developer API, default model `gemini-3.5-flash-lite`. `AI_MODE=mock` uses a rule-based stand-in, `off` disables provider use, and `gemini` uses the server-side `GEMINI_API_KEY`. `GEMINI_MODEL` may override the model. Keep keys in local `.env` or production Secrets Manager; never put them in client code, prompts or logs. Requests use structured JSON output and a total 20-second provider budget. Explicit temporary HTTP failures (408, 429, 500, 502, 503, 504) may receive up to two retries with exponential backoff and jitter. Retry-After is honored; a delay beyond the remaining budget stops retries. Authentication/configuration errors, rejected output and ambiguous network/timeouts are not retried. One generation allowance covers at most three HTTP attempts; actual provider usage may therefore exceed one call per action.

## Privacy boundary

Automatic triage and first reply drafts include the submitted message by default. `AI_ALLOW_INQUIRY_TEXT=false` withholds both original messages and staff-reviewed summaries. Separate identifying fields remain withheld. This replaces the previous structured-only inquiry policy at the project owner’s request; it permits sensitive information typed into the message to reach Gemini and no longer guarantees the brief’s beneficiary-data boundary. The public form and privacy policy disclose this behavior. Original inquiries remain in the application for authorized staff.

### Automatic inquiry input

The model receives these form choices: validated inquiry type and giving range, selected support types and pillar choices, allocation preferences and individual/organization status. Triage additionally receives the active pillar lookup, eligible staff IDs/roles/job titles and up to five recent prior-owner relationships for the same email-matched contact. Administrative staff/pillar labels must be maintained without beneficiary details.

Automatic triage and first reply drafts additionally receive up to 5,000 characters of the submitted message. A reviewed summary replaces that message for staff-requested triage refreshes. Contact name/email/phone, organization, organization role and university/program fields are not automatically forwarded. The original country/state, notes, additional contacts, past messages, photos, GPS and stories are not supplied.

### Staff-reviewed input

On inquiry detail, an admin/editor may write a separate safe summary. Do not paste the original text unchanged. Remove beneficiary names, contact details, medical details, precise locations and combinations of details that indirectly identify a person. Safe organization/program or role context may be described in this summary if appropriate.

Staff must explicitly attest to the review before requesting a triage refresh or a reply revision. Reply revisions additionally send the current draft and editing request that staff reviewed. The app blocks known contact identifiers and some obvious contact details/links before making the request. These checks are supplementary: they cannot reliably identify all names, health information, addresses or indirect identifiers. Human review is essential; checking the box does not itself anonymize text.

A reviewed summary is retained only in the existing signed-in session, scoped to the inquiry ID and a digest of the source inquiry. Changing the message or submission snapshot invalidates that stored review. The summary is not written into the original message or a new database column. Provider input previews are limited to 2,000 summary characters, 1,000 revision-request characters and 10,000 current-draft characters. Neither summary text nor draft contents are copied into audit metadata.

The initial reply uses the submitted message plus structured choices, or a valid staff-reviewed summary if one exists. On explicit staff revisions, the reviewed summary replaces the raw message, including an intentionally empty summary. Existing saved drafts are not rewritten automatically.

## Inquiry triage

Output: type, primary pillar, likely value, possible spam and suggested owner. The model cannot invent a staff/pillar ID: outputs are checked against supplied lists and allowed categories. Explicit override attempts in reviewed data are rejected for staff review. Instructions are separate from data; no prompt-injection defense is an absolute guarantee.

Likely value means potential contribution through funding, skills, partnerships or volunteering, not urgency or a person's worth. High requires a substantial, concrete and relevant offer (including a relevant $5,000+ giving range or a specific nonfinancial contribution). Medium includes exploratory interest and missing information. Low requires clear evidence of little relevance. Titles, inquiry type or allocation percentages alone do not establish high value. Spam is separate.

Automatic spam assessment is less informative without a reviewed summary. Missing text is not proof of legitimacy. Honeypot and request-rate protection continue independently of AI. AI flags remain visible for staff review; they do not suppress receipts, internal alerts or overdue reminders. Staff-confirmed spam is hidden from the default inquiry list.

Owner suggestions use job-title fit and recent ownership continuity, which is an unverified email match, not proof of identity. If Gemini returns no owner, the existing fallback prefers an editor for universities/volunteers and an admin otherwise, using the first available eligible staff member. Spam has no suggested owner. Equal-role fallback ordering is not workload balancing.

A staff-reviewed summary can refresh AI suggestions only while there are no human triage overrides. A concurrent staff override is preserved by the update condition. Refreshing suggestions does not change an already assigned owner.

### Owner decisions and accuracy records

Single assignment, bulk assignment and accepting a suggestion use the same transaction. It locks the inquiry and revalidates that the selected staff member is an active admin/editor. Viewer, field, inactive and nonexistent owners are rejected, including stale suggestions. Staff may explicitly unassign an inquiry.

When an owner changes and an AI suggestion exists, `ai_overrides` records `field_name=owner`, the original suggested ID, final chosen ID (or null for unassignment), staff user and timestamp. It also records returning to the suggestion, so the latest decision can be evaluated accurately. No-op acceptance produces no duplicate record. Assignment without an AI suggestion gets a normal audit event, not a fabricated AI override. General assignment/acceptance audit events include before and after state.

### Failure and limits

The original inquiry is saved before AI. If Gemini is off, times out, returns invalid output or requires staff review, the inquiry is preserved and can be managed manually. Existing suggestions remain when a reviewed refresh fails. New inquiries are limited to ten per IP per hour per app instance and have a honeypot. Triage has no global AI daily allowance; authenticated refreshes should be included in cost monitoring.

## Reply drafts

Input: structured choices, a still-valid staff-reviewed safe summary if present, and curated facts in `lib/aiReplyContext.js`. Raw organization/program/role text is withheld even if it is newer than the contact record. Relevant safe details can instead be supplied in the reviewed summary. Allocation and individual status still come from the current submission snapshot.

Output: concise plain-text body, generally 80–150 words, followed by the application's fixed SR&C signature and draft warning. Instructions require addressing supported questions, acknowledging the proposed support and asking a useful clarification when facts are unavailable. They prohibit invented funding, eligibility, documents, appointments, amounts, commitments or relationships. Published pages are not automatically trusted because some contain fictional demo content.

Admins/editors can choose shorter, more formal, timeline-focused or general revisions. Before sending any edited draft or custom request to Gemini, staff must perform the explicit input privacy review. Local input rejection consumes no provider attempt. Once a request is reserved, provider failures may count. The existing atomic allowance is three attempts per inquiry, including the first draft. Existing saved drafts remain available after failure; unsaved editor text is restored locally through the session. Viewers cannot generate or revise.

The application rejects empty/oversized bodies, unexpected JSON keys, control characters, links/HTML, certain leaked internal markers and recognizable unsupported approval statements. These checks do not prove every sentence is true. Staff must review, edit and send from their own email application, then mark the inquiry responded. The separate automatic receipt confirmation uses a fixed application template, not AI-written text.

## Donor updates

See [the donor-update guide](ai-donor-updates.md) for detailed operation. AI receives anonymous dates, report counts/type counts, metric-presence flags and reported service contacts; no project/pillar names, beneficiaries, photos, stories, GPS, notes, source IDs or edited body. Metrics, dated snapshots and references are assembled locally. Selected consented stories are added locally and rechecked on export.

Audience/detail/style controls are bounded choices. Revisions change only the opening. Session saves are temporary recovery, not permanent history. Default allowance is ten attempts per staff member per Solomon Islands day. Refresh, saving and export do not spend attempts. AI failure leaves a useful factual report and preserves edits. Export requires staff review and revalidates sources/consent.

## Monthly API cost planning

As of December 3, 2026, [Google's standard Gemini 3.5 Flash-Lite pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) is $0.30 per million input tokens and $2.50 per million output tokens, including thinking. Recheck the active model and price before handoff. No search/grounding/image tools are enabled.

Formula: attempts × (input_tokens × 0.30 + billable_output_tokens × 2.50) / 1,000,000.

Conservative planning assumptions, not guaranteed bills:

| Feature | Assumed tokens per attempt | Example monthly use | Estimated API cost |
|---|---|---|---|
| Triage | 2,000 input; 1,024 billable output | 100–500 incoming inquiries, one attempt each | $0.32–$1.58 |
| Reply drafts | 5,000 input; 1,024 billable output | 100–500 inquiries, one to three attempts each | $0.41–$6.09 |
| Donor updates | 1,000 input; 1,024 billable output | 100–500 generations/revisions | $0.29–$1.43 |

Under those separate usage assumptions the combined planning range is approximately $1.02–$9.10/month, excluding hosting, tax, extra triage refreshes and other services. Actual short outputs are typically cheaper; failures, thinking usage, model changes, longer tokenization and retries can change costs. These are scenario estimates, not verified monthly usage or hard spending caps. Consult Google billing for actual spend and set an appropriate provider budget/alert separately.

## Database and deployment

No new schema objects or migrations. This work uses existing `staff_users`, `inquiries`, `ai_overrides`, audit and session fields. It does not copy reviewer summaries into public messages. See [the database log](ai-database-changes.md).

Before release: review the diff, merge through the team's PR workflow, deploy the matching code, verify Secrets Manager/configuration, check real role restrictions and controlled end-to-end flows. No production database or deployment was changed by this work.

## Verification and outstanding requirements

Automated coverage includes outbound privacy payloads, explicit review gates, known-identifier rejection, summary invalidation, preserved edits, owner eligibility/override baselines, all assignment routes, and existing AI reporting/limit/access tests. PostgreSQL fixtures checked assignment/unassignment/acceptance and rejection of inactive/viewer owners without persistent data changes.

The project brief's evaluation of at least 30 realistic inquiries and the accuracy-runner enhancements are separate outstanding work. The existing runner's raw CSV text is now withheld by the provider boundary; it should be updated to model the privacy-review workflow before measuring full-context accuracy. Test results here are software-behavior checks, not a claimed AI accuracy percentage. Human review and live deployment verification remain required.
