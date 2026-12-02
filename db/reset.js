// Rebuilds YOUR LOCAL database from the SQL files in /db.
// Usage: npm run db:reset
// Refuses to run against anything that isn't localhost unless you
// explicitly set ALLOW_REMOTE_RESET=yes (protects RDS from accidents).
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

(async () => {
  const host = process.env.DB_HOST || 'localhost';
  if (!['localhost', '127.0.0.1'].includes(host) && process.env.ALLOW_REMOTE_RESET !== 'yes') {
    console.error(`Refusing to reset non-local database "${host}". Set ALLOW_REMOTE_RESET=yes if you really mean it.`);
    process.exit(1);
  }
  const client = new Client({
    host, port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  });
  await client.connect();
  const files = fs.readdirSync(__dirname).filter(f => /^\d+_.*\.sql$/.test(f)).sort();
  for (const f of files) {
    process.stdout.write(`Running ${f} ... `);
    await client.query(fs.readFileSync(path.join(__dirname, f), 'utf8'));
    console.log('done');
  }
  await client.end();
  console.log('Database rebuilt.');
})().catch(err => { console.error(err.message); process.exit(1); });
