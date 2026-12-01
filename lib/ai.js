// AI features (brief: "AI suggests, a person approves").
//
//   triage(inquiry)        -> suggested type, pillar, likely value, spam flag, owner
//   draftReply(inquiry)    -> a first reply for staff to EDIT and send themselves
//   donorUpdate(entries)   -> a draft update where every figure cites its entry
//
// AI_MODE controls the provider:
//   mock  – rule-based stand-in so the app works with no API key (default)
//   off   – simulates the service being down -> UI shows "AI unavailable"
//   (later) claude / openai – call the real API here. Keep the same return
//   shapes and the rest of the app doesn't change.
//
// PRIVACY RULE (brief): never send beneficiary personal info or photos to
// an AI service. Inquiries are from the submitter themselves; donor
// updates only receive project names, numbers, dates and consented story
// text — never consent names or photos.

class AiUnavailable extends Error {}

function ensureAvailable() {
  if ((process.env.AI_MODE || 'mock') === 'off') throw new AiUnavailable('AI service unavailable');
}

const SPAM_WORDS = /(viagra|cheap pills|casino|crypto giveaway|click here|seo services|buy now|best price)/i;

function triage(inq, pillars, staff) {
  ensureAvailable();
  const text = `${inq.message} ${inq.organization || ''} ${inq.university_program || ''}`.toLowerCase();
  const isSpam = SPAM_WORDS.test(text) || (text.match(/https?:\/\//g) || []).length > 2;

  let type = inq.inquiry_type;
  if (/universit|college|capstone|students|professor/.test(text)) type = 'university';
  else if (/foundation|grant|trust fund/.test(text)) type = 'funder';

  const pillarWords = { education: /school|fee|student|educat|mentor|book/, 'water-shelter': /water|wash|tank|toilet|sanit|house|home|roof|shelter|food|cyclone/, jobs: /job|business|farm|chick|café|cafe|employ|supply|market/ };
  const pillar = pillars.find(p => pillarWords[p.slug]?.test(text)) || null;

  let value = 'low';
  if (/\$25,000\+|\$5,000/.test(inq.giving_range || '') || type === 'funder') value = 'high';
  else if (inq.giving_range || ['university', 'business'].includes(type)) value = 'medium';
  if (isSpam) value = 'low';

  // Suggest an owner: admin for money conversations, editor for universities.
  const admin = staff.find(s => s.role === 'admin');
  const editor = staff.find(s => s.role === 'editor');
  const owner = isSpam ? null : (type === 'university' ? editor : admin) || admin;

  return { type, pillar_id: pillar?.pillar_id || null, value, is_spam: isSpam, owner_id: owner?.user_id || null };
}

function draftReply(inq, ownerName) {
  ensureAvailable();
  const first = (inq.full_name || '').split(' ')[0] || 'there';
  const byType = {
    donor: 'Thank you for wanting to help families in the Solomon Islands. I would love to tell you where support is needed most right now and how we report back on every dollar.',
    funder: 'Thank you for your interest in funding our work. I can send our registration (CT 134 of 2026), our latest monthly report and a budget for the program you mentioned.',
    university: 'Thank you for thinking of SRCA for your students. Real problems are waiting here, and we can pair your team with staff who know the need.',
    business: 'Thank you for reaching out. Our businesses are new pilots, and local partners matter a lot to us.',
    volunteer: 'Thank you for offering your time. Let me tell you about the ways mentors help our students and new workers.',
    other: 'Thank you for contacting Solomon Rise & Care.',
  };
  return `Hi ${first},\n\n${byType[inq.inquiry_type] || byType.other}\n\nWould you have 20 minutes for a call in the next two weeks? Reply with a few times that work for you.\n\nWarm regards,\n${ownerName || '[Your name]'}\nSolomon Rise & Care\n\n[AI draft — edit before sending]`;
}

// entries: approved field entries for the period (with project & pillar names)
function donorUpdate(entries, from, to) {
  ensureAvailable();
  if (!entries.length) return `No approved field entries between ${from} and ${to}. Nothing to report yet.`;
  const ref = e => `[E-${e.entry_id}]`;
  const byPillar = {};
  for (const e of entries) (byPillar[e.pillar_name] ||= []).push(e);

  let out = `Update from Solomon Rise & Care — ${from} to ${to}\n\n`;
  out += `Here is what our field team recorded and our office approved this period.\n\n`;
  for (const [pillar, list] of Object.entries(byPillar)) {
    out += `${pillar.toUpperCase()}\n`;
    for (const e of list) {
      const bits = [];
      if (e.people_served) bits.push(`${e.people_served} people served`);
      if (e.employees != null) bits.push(`${e.employees} people employed`);
      if (e.monthly_revenue != null && Number(e.monthly_revenue) > 0) bits.push(`SBD ${Number(e.monthly_revenue).toLocaleString()} monthly revenue`);
      const what = bits.length ? bits.join(', ') : 'a project visit';
      out += `• ${e.project_name}: ${what} (${e.entry_date_fmt}) ${ref(e)}\n`;
    }
    out += '\n';
  }
  const story = entries.find(e => e.entry_type === 'story' && e.story_text);
  if (story) out += `A STORY FROM THE FIELD\n"${story.story_text}" ${ref(story)}\n\n`;
  out += `Thank you for helping families rise.\n\n[AI draft — every figure links to its source entry. Check, edit, then export.]`;
  return out;
}

module.exports = { triage, draftReply, donorUpdate, AiUnavailable };
