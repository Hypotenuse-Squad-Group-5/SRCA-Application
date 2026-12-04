// Staff review is required for replacement summaries and reply revisions.
// Automatic triage separately includes the visitor message.
const crypto = require('crypto');
const sourceDigest = inq => crypto.createHash('sha256').update(JSON.stringify([
  inq.inquiry_id, inq.message, inq.submitted_details, inq.inquiry_type, inq.giving_range,
])).digest('hex');
function reviewed(body, inq, includeDraft = false) {
  if (body.ai_privacy_review !== 'yes') throw new Error('Review the AI inputs and confirm that they contain no beneficiary personal information.');
  const summary = String(body.ai_safe_summary || '').trim();
  const request = includeDraft ? String(body.revision_request || '').trim() : '';
  const currentDraft = includeDraft ? String(body.reply ?? inq.ai_draft_reply ?? '') : '';
  if (summary.length > 2000 || request.length > 1000 || currentDraft.length > 10000)
    throw new Error('Keep the safe summary under 2,000 characters, revision instructions under 1,000 and the draft under 10,000.');
  // Catch obvious missed contact details. This is not a substitute for staff
  // checking names, health details, precise locations and indirect identifiers.
  for (const text of [summary, request, currentDraft]) {
    if (/\b[^\s@]+@[^\s@]+\.[^\s@]+\b|(?:https?|mailto):|\+\d[\d ()-]{6,}\d/i.test(text))
      throw new Error('Remove contact details and links from the AI inputs, then review them again.');
    for (const raw of [inq.full_name, inq.email, inq.phone]) {
      if (raw && String(raw).trim().length >= 4 && text.toLowerCase().includes(String(raw).trim().toLowerCase()))
        throw new Error('Remove identifying contact details from the AI inputs, then review them again.');
    }
  }
  return { reviewedSummary: summary, privacyReviewed: true, request, currentDraft };
}
function forSession(options, inq) {
  return { inquiryId: inq.inquiry_id, digest: sourceDigest(inq), summary: options.reviewedSummary };
}
function fromSession(session, inq) {
  const v = session.aiReviewedInquiry;
  return v && v.inquiryId === inq.inquiry_id && v.digest === sourceDigest(inq) ? v.summary : '';
}
module.exports = { reviewed, forSession, fromSession };

const policySection = `## Automated assistance

SR&C uses automated assistance to suggest inquiry categories, possible spam and owners, and to help staff prepare replies and donor updates. When Google Gemini is enabled, automatic inquiry requests use structured selections such as inquiry type, giving range, interests and support types, plus eligible staff roles, job titles and prior-owner identifiers. Automatic triage and first reply drafting also send your submitted message to Google Gemini to suggest categories, potential value, possible spam, an owner and a reply. Do not include beneficiary names, health information, precise locations or other sensitive personal information in the message. Contact name, email, phone, organization/program and organizational role fields are not sent separately. Personal information typed into the message may be included.

Authorized staff may write a separate safe inquiry summary and request AI revisions after reviewing that summary, draft and instructions to remove beneficiary personal information and identifying contact details. For these staff-requested revisions, only the reviewed text is supplied. Automated checks catch some contact details but cannot identify every person or indirect identifier; staff must perform the privacy review.

Donor updates send anonymous report counts, reporting dates and metric summaries, not project/pillar names, beneficiary stories, notes, GPS, photographs, consent names or staff-edited wording. Consented story excerpts are selected and added locally. Figures and source references are assembled by the application and checked before export.

AI suggestions are not final decisions. Staff can override them. Staff review and send AI reply drafts themselves, and donor updates are not automatically published or emailed. The separate receipt confirmation is an application template, not an AI reply.`;
function policyBody(body) {
  const text = String(body || '');
  return /^## Automated assistance\s*$/m.test(text)
    ? text.replace(/^## Automated assistance\s*$[\s\S]*?(?=^## |$(?![\s\S]))/m, policySection + '\n\n')
    : text + '\n\n' + policySection;
}
module.exports.policySection = policySection;
module.exports.policyBody = policyBody;
