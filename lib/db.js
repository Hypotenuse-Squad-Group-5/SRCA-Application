// One shared connection pool for the whole app.
// Connection details come ONLY from environment variables, so the same
// code runs against your local Postgres (.env) and AWS RDS (Beanstalk
// environment properties, values pulled from Secrets Manager).
const { Pool, types } = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Dates.
// Otherwise a date can shift by a day between Utah and a UTC server.
types.setTypeParser(1082, v => v);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  // RDS requires SSL; local Postgres usually doesn't.
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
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
