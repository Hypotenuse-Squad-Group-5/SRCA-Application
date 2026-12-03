const db = require('./db');
class OwnerUnavailable extends Error {}
async function assign({ inquiryId, ownerId = null, status, actorId, acceptSuggested = false }) {
  if (!Number.isSafeInteger(inquiryId) || inquiryId < 1 || (!acceptSuggested && ownerId !== null && (!Number.isSafeInteger(ownerId) || ownerId < 1)))
    throw new OwnerUnavailable('Choose a valid inquiry and owner.');
  return db.tx(async client => {
    const before = (await client.query('SELECT inquiry_id, owner_id, suggested_owner_id, status FROM inquiries WHERE inquiry_id = $1 FOR UPDATE', [inquiryId])).rows[0];
    if (!before) throw new OwnerUnavailable('That inquiry no longer exists.');
    const nextOwner = acceptSuggested ? before.suggested_owner_id : ownerId;
    if (acceptSuggested && nextOwner === null) throw new OwnerUnavailable('There is no suggested owner to accept.');
    if (nextOwner !== null) {
      // Lock eligibility through the assignment, so a concurrent deactivation
      // or role change cannot slip between validation and the update.
      const eligible = await client.query("SELECT user_id FROM staff_users WHERE user_id = $1 AND is_active AND role IN ('admin','editor') FOR SHARE", [nextOwner]);
      if (!eligible.rows.length) throw new OwnerUnavailable('That owner is no longer an active admin or editor. Choose another person.');
    }
    const nextStatus = status || before.status;
    const changed = before.owner_id !== nextOwner || before.status !== nextStatus;
    if (!changed) return { before, after: { owner_id: nextOwner, status: nextStatus }, changed: false };
    await client.query('UPDATE inquiries SET owner_id = $2, status = $3 WHERE inquiry_id = $1', [inquiryId, nextOwner, nextStatus]);
    // Preserve the actual AI baseline rather than comparing against the last
    // manually assigned owner. Log a later return to the suggestion as well.
    if (before.owner_id !== nextOwner && before.suggested_owner_id !== null) {
      await client.query('INSERT INTO ai_overrides (inquiry_id, field_name, ai_value, staff_value, user_id) VALUES ($1,$2,$3,$4,$5)',
        [inquiryId, 'owner', String(before.suggested_owner_id), nextOwner === null ? null : String(nextOwner), actorId]);
    }
    return { before, after: { owner_id: nextOwner, status: nextStatus }, changed: true };
  });
}
module.exports = { assign, OwnerUnavailable };
