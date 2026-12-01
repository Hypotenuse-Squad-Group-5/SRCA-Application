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

// Accept the current 30-second window and one either side (clock drift).
function verify(secret, code) {
  if (!secret || !/^\d{6}$/.test(String(code || ''))) return false;
  const counter = Math.floor(Date.now() / 1000 / 30);
  return [-1, 0, 1].some(d => crypto.timingSafeEqual(Buffer.from(codeAt(secret, counter + d)), Buffer.from(String(code))));
}

module.exports = { generateSecret, verify, codeAt };
