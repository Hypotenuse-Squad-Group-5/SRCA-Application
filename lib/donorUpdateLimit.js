const db = require('./db');

// Shared database counter avoids separate limits on separate AWS instances.
async function reserve(userId) {
  const raw = process.env.AI_DONOR_DAILY_LIMIT || '10';
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 1) throw new Error('Invalid AI_DONOR_DAILY_LIMIT');
  return db.one(`INSERT INTO ai_donor_update_daily_usage (user_id, usage_date, attempts)
    VALUES ($1, (now() AT TIME ZONE 'Pacific/Guadalcanal')::date, 1)
    ON CONFLICT (user_id, usage_date) DO UPDATE SET attempts = ai_donor_update_daily_usage.attempts + 1
    WHERE ai_donor_update_daily_usage.attempts < $2
    RETURNING attempts`, [userId, Number(raw)]);
}
module.exports = { reserve };
