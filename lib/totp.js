// Time-based one-time passwords (RFC 6238) — the 6-digit codes from
// Google Authenticator / Microsoft Authenticator / Authy.
// We chose an authenticator app over SMS/email codes because it works
// with NO signal, which matters for field staff (spec decision 2).
// Written with Node's built-in crypto so there is no extra dependency.
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(str) {
  const clean = str.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of clean) bits += ALPHABET.indexOf(ch).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function generateSecret() {
  const bytes = crypto.randomBytes(20);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function codeAt(secret, counter) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const num = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(num).padStart(6, '0');
}

// Which 30-second step does this code belong to? Accepts the current step
// and two either side (up to ~1 minute of clock difference between the
// server and the phone). Returns the step number, or null if no match.
// The caller stores the step after a successful sign-in and refuses any
// code from that step or an earlier one, so a code can't be used twice.
// The SAME six digits showing up again later (a different step) still works.
const WINDOW = 2;
function matchStep(secret, code, now = Date.now()) {
  if (!secret || !/^\d{6}$/.test(String(code || ''))) return null;
  const counter = Math.floor(now / 1000 / 30);
  const given = Buffer.from(String(code));
  // Newest first, so if two steps ever matched we keep the latest.
  for (let d = WINDOW; d >= -WINDOW; d--) {
    if (crypto.timingSafeEqual(Buffer.from(codeAt(secret, counter + d)), given)) return counter + d;
  }
  return null;
}

function verify(secret, code) {
  return matchStep(secret, code) !== null;
}

module.exports = { generateSecret, verify, matchStep, codeAt };
