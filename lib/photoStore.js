// Where field photo files are kept.
//
//   S3_BUCKET set   -> Amazon S3 (shared by every server, survives deploys and
//                      server replacements). This is what lets Elastic
//                      Beanstalk run 2 or more servers. Credentials come from
//                      the server's IAM role (e.g. LabRole); no keys in the app.
//   S3_BUCKET empty -> the disk folder from lib/uploads.js (local development,
//                      or a single server).
//
// Photos saved on disk before S3 was switched on still show: reading falls
// back to the disk copy if S3 doesn't have it. `npm run photos-to-s3`
// copies those older files into the bucket.
const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('./uploads');

const BUCKET = process.env.S3_BUCKET || '';
const PREFIX = (process.env.S3_PREFIX || 'photos/').replace(/^\/+/, '');
const REGION = process.env.S3_REGION || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-1';
const enabled = () => !!BUCKET;

let client = null;
function s3() {
  if (!client) {
    const { S3Client } = require('@aws-sdk/client-s3');
    // S3_ENDPOINT is only for testing against an S3 look-alike; leave it unset on AWS.
    client = new S3Client({ region: REGION, ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}) });
  }
  return client;
}
const keyFor = fileName => PREFIX + path.basename(fileName);
const diskPath = fileName => path.join(UPLOAD_DIR, path.basename(fileName));

// Save a photo. Throws if it couldn't be stored (the upload then fails and the
// phone keeps the photo and tries again later, so nothing is lost).
async function save(fileName, buffer, contentType = 'image/jpeg') {
  if (!enabled()) { fs.writeFileSync(diskPath(fileName), buffer); return { where: 'disk' }; }
  const { PutObjectCommand } = require('@aws-sdk/client-s3');
  await s3().send(new PutObjectCommand({
    Bucket: BUCKET, Key: keyFor(fileName), Body: buffer, ContentType: contentType, ServerSideEncryption: 'AES256',
  }));
  return { where: 's3' };
}

// Read a photo: { body: Buffer, contentType } or null if it doesn't exist anywhere.
async function read(fileName) {
  if (enabled()) {
    try {
      const { GetObjectCommand } = require('@aws-sdk/client-s3');
      const out = await s3().send(new GetObjectCommand({ Bucket: BUCKET, Key: keyFor(fileName) }));
      return { body: Buffer.from(await out.Body.transformToByteArray()), contentType: out.ContentType || 'image/jpeg' };
    } catch (err) {
      if (err.name !== 'NoSuchKey' && err.$metadata?.httpStatusCode !== 404) console.error('[photos] S3 read failed:', err.name || err.message);
      // fall through: maybe it was saved on this server's disk before S3 was switched on
    }
  }
  const p = diskPath(fileName);
  if (!fs.existsSync(p)) return null;
  return { body: fs.readFileSync(p), contentType: 'image/jpeg' };
}

module.exports = { enabled, save, read, BUCKET, PREFIX, keyFor, diskPath };
