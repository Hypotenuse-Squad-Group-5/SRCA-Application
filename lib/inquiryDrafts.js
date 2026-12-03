const db = require('./db');
const ai = require('./ai');
const LIMIT = 3;

class DraftLimitReached extends Error {}

async function generate(inquiry, ownerName, options = {}) {
  // Disabled AI cannot use a generation. Reserve atomically before calling the
  // provider so concurrent requests and multiple servers cannot exceed the cap.
  if ((process.env.AI_MODE || 'mock') === 'off') throw new ai.AiUnavailable();
  const reservation = await db.one(`UPDATE inquiries SET ai_reply_generation_count = ai_reply_generation_count + 1
    WHERE inquiry_id = $1 AND ai_reply_generation_count < $2 RETURNING ai_reply_generation_count`, [inquiry.inquiry_id, LIMIT]);
  if (!reservation) throw new DraftLimitReached();
  // Failed attempts count too: a provider can bill for a timed-out request.
  const draft = await ai.draftReply(inquiry, ownerName, options);
  await db.query('UPDATE inquiries SET ai_draft_reply = $2 WHERE inquiry_id = $1', [inquiry.inquiry_id, draft]);
  return { draft, count: reservation.ai_reply_generation_count };
}

module.exports = { generate, DraftLimitReached, LIMIT };
