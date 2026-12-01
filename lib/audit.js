// Audit log: who changed or exported what. Call this from every route
// that changes data or exports it. Never let an audit failure break the
// user's action, but do log it loudly.
const db = require('./db');

async function audit(req, action, entity, entityId, detail = {}) {
  try {
    await db.query(
      `INSERT INTO audit_log (user_id, action, entity, entity_id, detail, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [req.session?.user?.user_id || null, action, entity, entityId == null ? null : String(entityId), detail, req.ip]
    );
  } catch (err) {
    console.error('AUDIT LOG FAILED', action, err.message);
  }
}
module.exports = audit;
