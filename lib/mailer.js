// Email (auto-reply to the submitter + alert to the assigned staff member).
// MOCKUP: we log instead of sending. In production, swap this for Amazon
// SES sending from SR&C's own domain with SPF, DKIM and DMARC set up
// (brief: "so they don't land in spam"). Keep the same function signature.
async function send({ to, subject, text }) {
  console.log(`\n[mailer:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
  return { queued: true };
}
module.exports = { send };
