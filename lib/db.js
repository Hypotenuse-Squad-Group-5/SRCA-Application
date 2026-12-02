// One shared connection pool for the whole app.
// Connection details come ONLY from environment variables, so the same
// code runs against your local Postgres (.env) and AWS RDS (Beanstalk
// environment properties, values pulled from Secrets Manager).
const { Pool, types } = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates.
// Otherwise a date can shift by a day between Utah and a UTC server.
types.setTypeParser(1082, v => v);

const fs = require('fs');

// Encrypted connection to RDS. With DB_SSL_CA pointing at Amazon's RDS
// certificate bundle, Node also CHECKS it's really talking to RDS (stops a
// man-in-the-middle; security review L11). .ebextensions/rds-ca.config
// downloads the bundle on each server; DEPLOYMENT.md step 6 sets DB_SSL_CA.
// Without it the connection is still encrypted but not verified, and we warn.
function sslConfig() {
  if (process.env.DB_SSL !== 'true') return false;
  const caFile = process.env.DB_SSL_CA;
  if (caFile) {
    try { return { ca: fs.readFileSync(caFile, 'utf8'), rejectUnauthorized: true }; }
    catch (err) { console.error(`SECURITY: DB_SSL_CA file "${caFile}" can't be read (${err.code}). Database connection is encrypted but NOT verified.`); }
  } else if (process.env.NODE_ENV === 'production') {
    console.warn('SECURITY: DB_SSL_CA is not set, so the database certificate is not verified. See DEPLOYMENT.md step 6.');
  }
  return { rejectUnauthorized: false };
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // RDS requires SSL; local Postgres usually doesn't.
  ssl: sslConfig(),
  max: 10,
});

// Small helpers so route code stays readable.
async function query(text, params) { return pool.query(text, params); }
async function one(text, params) { return (await pool.query(text, params)).rows[0] || null; }
async function many(text, params) { return (await pool.query(text, params)).rows; }

// Run several statements in a transaction: all succeed or none do.
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, one, many, tx };
