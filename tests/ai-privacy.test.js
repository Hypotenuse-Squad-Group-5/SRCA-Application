const { test } = require('node:test');
const assert = require('node:assert/strict');
const privacy = require('../lib/aiPrivacy');
const inq = { inquiry_id: 7, full_name: 'Private Applicant', email: 'private@example.com', phone: '+677 1234567', message: 'A child named Private Beneficiary needs support.' };
test('privacy review requires explicit staff attestation before accepting any text', () => {
 assert.throws(()=>privacy.reviewed({ai_safe_summary:'Education support'},inq),/confirm/);
 const approved=privacy.reviewed({ai_privacy_review:'yes',ai_safe_summary:'An education support inquiry.'},inq);
 assert.equal(approved.reviewedSummary,'An education support inquiry.');assert.equal(approved.privacyReviewed,true);
});
test('known identifiers and obvious contact details are rejected even after attestation',()=>{
 for(const text of ['Contact Private Applicant','private@example.com','Call +677 1234567','See https://private.example'])
  assert.throws(()=>privacy.reviewed({ai_privacy_review:'yes',ai_safe_summary:text},inq),/Remove/);
 assert.throws(()=>privacy.reviewed({ai_privacy_review:'yes',ai_safe_summary:'Safe',reply:'Hello private@example.com'},inq,true),/Remove/);
 assert.throws(()=>privacy.reviewed({ai_privacy_review:'yes',revision_request:'Contact Private Applicant'},inq,true),/Remove/);
});
test('summary approval is scoped to the inquiry snapshot and expires after an edit',()=>{
 const review=privacy.reviewed({ai_privacy_review:'yes',ai_safe_summary:'Education support'},inq);
 const session={aiReviewedInquiry:privacy.forSession(review,inq)};
 assert.equal(privacy.fromSession(session,inq),'Education support');
 assert.equal(privacy.fromSession(session,{...inq,message:'Changed private message'}),'');
 assert.equal(privacy.fromSession(session,{...inq,inquiry_id:8}),'');
});

test('runtime privacy disclosure replaces the stale AI section without changing other policy sections',()=>{
 const body='## Collection\n\nKeep this.\n\n## Automated assistance\n\nRaw messages go to Google.\n\n## Cookies\n\nKeep cookies.';
 const result=privacy.policyBody(body);
 assert.doesNotMatch(result,/Raw messages go to Google/);
 assert.match(result,/Automatic triage and first reply drafting also send your submitted message/);assert.match(result,/Keep this/);assert.match(result,/Keep cookies/);
 assert.equal((result.match(/## Automated assistance/g)||[]).length,1);
 assert.equal(privacy.policyBody(result),result);
});
