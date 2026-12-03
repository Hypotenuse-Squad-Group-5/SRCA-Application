// One-time copy of field photos saved on this server's disk into S3.
// Run on the Beanstalk server AFTER setting S3_BUCKET (and before raising
// the server count above 1), from the app folder:
//   npm run photos-to-s3
// Safe to run more than once: photos already in the bucket are skipped.
require('dotenv').config();
const fs = require('fs');
const db = require('../lib/db');
const store = require('../lib/photoStore');

(async () => {
  if (!store.enabled()) { console.error('Set S3_BUCKET first (Beanstalk → Configuration → Environment properties).'); process.exit(1); }
  const { S3Client, HeadObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: process.env.S3_REGION || process.env.AWS_REGION || 'us-east-1', ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}) });
  const photos = await db.many('SELECT photo_id, file_name FROM photos ORDER BY photo_id');
  let copied = 0, already = 0, missing = 0;
  for (const p of photos) {
    const Key = store.keyFor(p.file_name);
    try { await s3.send(new HeadObjectCommand({ Bucket: store.BUCKET, Key })); already++; continue; } catch (_) { /* not there yet */ }
    const file = store.diskPath(p.file_name);
    if (!fs.existsSync(file)) { missing++; console.warn(`P-${p.photo_id}: no file on this server (${p.file_name})`); continue; }
    await s3.send(new PutObjectCommand({ Bucket: store.BUCKET, Key, Body: fs.readFileSync(file), ContentType: 'image/jpeg', ServerSideEncryption: 'AES256' }));
    copied++;
  }
  console.log(`Done. Copied ${copied}, already in S3 ${already}, not on this server ${missing}.`);
  process.exit(0);
})().catch(err => { console.error(err.message); process.exit(1); });
