# Donor updates: operation, privacy and limitations

## Staff workflow

1. Select dates, audience (supporters, prospective donors or internal), report detail and opening style.
2. Generate a report. Only approved entries with an entry date in that inclusive range are loaded. Periods above 500 reports or a 60,000-character factual draft are refused, rather than silently truncated. The donor form alone permits a bounded 1 MB URL-encoded request; other form limits remain unchanged.
3. Optionally select up to three consented story excerpts and generate again. To keep downloads bounded, the ten most recent eligible excerpts are offered, up to 1,500 characters each; choose narrower dates for other stories. Story selections affect newly generated reports.
4. Edit the text. Save working draft before leaving. It is recoverable during the signed-in session, not a permanent revision history. A browser warning helps protect unsaved changes. Signing out/session expiry ends recovery.
5. Revise opening with AI uses the audience/detail/style choices. It replaces only the opening, preserving the edited title and body. No custom text, edited paragraphs or story excerpts are sent to AI. Generating a new report replaces the editor with fresh source-backed content.
6. Review figures, source entries, wording and consent. Check the review box and export. The application never emails the update. Copy/manual sharing still requires staff review.

## Provider and transmitted information

The server uses Google's Gemini API, `gemini-3.5-flash-lite` by default (`GEMINI_MODEL` can override it). Instructions are sent separately as system instructions. Gemini receives only:

- reporting dates, enum audience, detail and style;
- curated organization name and a general description;
- approved report count and counts by entry type;
- flags indicating which metric categories are present;
- an additive reported service-contact count and explicit cautions that unique beneficiaries are not verified and business measures are snapshots.

It receives no project/pillar names, beneficiaries, story text, photographs, consent names, GPS, notes, contact records, source IDs or staff-edited drafts. The summary uses a fixed number of fields even for 500 entries. The model writes only a short opening; it cannot set figures or citations in the report. This privacy statement applies specifically to donor updates, not to the separate inquiry features.

## Facts and source rules

`lib/donorReport.js` assembles the report locally in both mock and Gemini modes.

- Visit counts are people met. Service-entry counts are people served; they are reported contacts, not audited unique beneficiaries.
- Zero is a real value. Null means unreported.
- Detailed reports list each dated report. Compact reports retain the latest non-null employment, hours and revenue separately per project, each with its own date/source; snapshots are never summed across repeated reports.
- Every generated factual metric and quotation has an `[E-id]` reference, with a matching authenticated link in Source reports.
- Stories are local, explicitly selected excerpts. They require approved status, confirmed consent, no withdrawal, a story consent record, and guardian information for child consent records. Never assume consent grants permission to transmit a beneficiary's information to AI.
- Export reloads sources and checks a digest. Changed reports, withdrawal/consent changes or invalid references block export until regeneration. Staff-edited text is not automatically fact-checked; the review checkbox is essential.

## Availability, safety and allowance

Mock mode uses the same local facts and structure without a provider. Off/unavailable/invalid AI output produces a deterministic factual report. Existing edits survive failed revisions. Post/redirect/get prevents refresh from spending another attempt.

The existing shared database allowance defaults to 10 attempts per staff member per Solomon Islands day (`AI_DONOR_DAILY_LIMIT`). Revisions count; unsuccessful provider attempts can count. Saving, refresh and export do not. Requests time out after 20 seconds. The response must have only `intro`, within 700 characters, without numeric digits, source IDs, links, HTML or certain unsupported outcome terms. This reduces risk; human review remains necessary for qualitative claims and staff edits.

No new tables, columns, indexes or migrations are required. Sessions, daily allowance and audit tables already exist.

## Cost estimate (USD, December 3, 2026)

Google's [standard Gemini pricing](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) lists $0.30 per million input tokens and $2.50 per million output tokens, including thinking, for Gemini 3.5 Flash-Lite. No grounding, search, image or caching tools are enabled here.

One synthetic live verification used 312 input tokens and 30 output tokens: about $0.000169 per request at those rates. At 100–500 similar generations/revisions per month, the estimated donor-update API cost is about $0.02–$0.09, excluding taxes, other AI features and hosting.

For budgeting, use 1,000 input and 1,024 billable output tokens per request: about $0.00286/request, or $0.29–$1.43/month for 100–500 requests. This is a planning allowance, not a guaranteed bill: model changes, thinking usage, retries and pricing can change it. Check provider usage/billing and the active model before handoff. The configured app daily limit applies per staff member, not globally.

## Verification

Automated tests cover metric semantics, zero/missing values, latest snapshots, privacy payloads, optional stories, consent/source revalidation, editing/recovery, role restrictions, date validation, export review, source references, input caps and unavailable-service behavior. A browser fixture exercised generation, compact output, local story selection and saved-draft recovery; the updated SQL was also executed read-only against local PostgreSQL 18. A live synthetic Gemini call verified anonymous input and local metric/story assembly. This is not a substitute for the brief's separate 30-inquiry accuracy evaluation.
