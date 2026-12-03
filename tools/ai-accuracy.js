// AI accuracy test (INTEX requirement): run labeled inquiries through the
// inquiry triage and report how often the AI agrees with the human labels.
//
//   AI_MODE=gemini GEMINI_API_KEY=... npm run ai-accuracy -- tools/my-30-inquiries.csv
//   (AI_MODE=mock runs the rule-based stand-in, for comparison.)
//
// Write and label the inquiries BEFORE running the AI. CSV columns (see
// tools/ai-accuracy-template.csv):
//   id, inquiry_type (what the visitor picked), full_name, organization,
//   university_program, giving_range, support_types (a;b), pillars (slugs, a;b),
//   message,
//   expected_type     donor | funder | university | business | volunteer | other
//   expected_pillar   education | water-shelter | jobs | none (blank = not scored)
//   expected_spam     yes | no
//   expected_owner    a username (e.g. ruth) or a role (admin | editor); blank = not scored
//
// Output: accuracy per field, every miss, a results CSV next to the input,
// and a token count to estimate the monthly Gemini cost (set
// GEMINI_PRICE_IN and GEMINI_PRICE_OUT, US$ per million tokens, to get dollars).
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const db = require('../lib/db');
const ai = require('../lib/ai');

const file = process.argv[2];
if (!file || !fs.existsSync(file)) { console.error('Usage: npm run ai-accuracy -- path/to/inquiries.csv'); process.exit(1); }
const split = v => String(v || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
const yes = v => /^(y|yes|true|1)$/i.test(String(v || '').trim());

(async () => {
  const rows = parse(fs.readFileSync(file), { columns: true, skip_empty_lines: true, trim: true, bom: true });
  const pillars = await db.many('SELECT pillar_id, name, short_name, slug FROM pillars WHERE is_active ORDER BY sort_order');
  const staff = await db.many("SELECT user_id, username, full_name, role, job_title FROM staff_users WHERE is_active AND role IN ('admin','editor')");
  const slugOf = id => (pillars.find(p => p.pillar_id === id) || {}).slug || 'none';
  const mode = process.env.AI_MODE || 'mock';
  console.log(`Running ${rows.length} inquiries in AI_MODE=${mode}${mode === 'gemini' ? ` (${process.env.GEMINI_MODEL || 'default model'})` : ''}…\n`);

  const score = { type: [0, 0], pillar: [0, 0], spam: [0, 0], owner: [0, 0] };
  const misses = [], out = [];
  let promptChars = 0, failures = 0;
  for (const r of rows) {
    const inq = {
      inquiry_type: r.inquiry_type, full_name: r.full_name, organization: r.organization, university_program: r.university_program,
      giving_range: r.giving_range, support_types: split(r.support_types),
      pillars: split(r.pillars).map(s => (pillars.find(p => p.slug === s) || {}).pillar_id).filter(Boolean), message: r.message,
    };
    promptChars += JSON.stringify(inq).length + 900;   // ~900 characters of instructions, pillar and staff lists per call
    let t;
    try { t = await ai.triage(inq, pillars, staff); }
    catch (err) { failures++; t = { type: null, pillar_id: null, is_spam: null, owner_id: null, error: err.message }; }
    const got = {
      type: t.type || '(none)', pillar: t.pillar_id ? slugOf(t.pillar_id) : 'none', spam: t.is_spam === true ? 'yes' : 'no',
      owner: (staff.find(s => s.user_id === t.owner_id) || {}),
    };
    const check = (field, expected, actual, shown) => {
      if (expected === '' || expected == null) return;
      score[field][1]++;
      if (expected === actual) score[field][0]++;
      else misses.push(`${r.id}: ${field} expected "${expected}", AI said "${shown ?? actual}"`);
    };
    check('type', String(r.expected_type || '').toLowerCase(), got.type);
    check('pillar', String(r.expected_pillar || '').toLowerCase(), got.pillar);
    check('spam', r.expected_spam === '' ? '' : (yes(r.expected_spam) ? 'yes' : 'no'), got.spam);
    const eo = String(r.expected_owner || '').toLowerCase();
    if (eo) check('owner', eo, ['admin', 'editor'].includes(eo) ? got.owner.role : got.owner.username, got.owner.username ? `${got.owner.username} (${got.owner.role})` : 'nobody');
    out.push({ id: r.id, ai_type: got.type, ai_pillar: got.pillar, ai_spam: got.spam, ai_owner: got.owner.username || '', error: t.error || '' });
  }

  const pct = ([a, b]) => (b ? `${a}/${b} = ${Math.round((a / b) * 100)}%` : 'not scored');
  console.log('Accuracy by field');
  for (const k of Object.keys(score)) console.log(`  ${k.padEnd(7)} ${pct(score[k])}`);
  const all = Object.values(score).reduce((s, [a, b]) => [s[0] + a, s[1] + b], [0, 0]);
  console.log(`  overall ${pct(all)}`);
  if (failures) console.log(`\n${failures} call(s) failed (AI unavailable). They count as misses.`);
  console.log(misses.length ? `\nMisses (${misses.length}):\n  ` + misses.join('\n  ') : '\nNo misses.');

  // Cost: ~4 characters per token; ~60 output tokens per triage.
  const inTok = Math.round(promptChars / 4 / rows.length), outTok = 60;
  const pin = Number(process.env.GEMINI_PRICE_IN), pout = Number(process.env.GEMINI_PRICE_OUT);
  console.log(`\nCost basis: about ${inTok} input + ${outTok} output tokens per triage call.`);
  for (const n of [100, 500]) {
    const tin = inTok * n, tout = outTok * n;
    console.log(`  ${n} inquiries/month (triage only): ~${(tin / 1e6).toFixed(3)} M input + ${(tout / 1e6).toFixed(3)} M output tokens` +
      (pin && pout ? ` ≈ US$${((tin / 1e6) * pin + (tout / 1e6) * pout).toFixed(2)}` : ' (set GEMINI_PRICE_IN / GEMINI_PRICE_OUT for dollars)'));
  }
  const res = file.replace(/\.csv$/i, '') + `-results-${mode}.csv`;
  fs.writeFileSync(res, ['id,ai_type,ai_pillar,ai_spam,ai_owner,error', ...out.map(o => [o.id, o.ai_type, o.ai_pillar, o.ai_spam, o.ai_owner, JSON.stringify(o.error)].join(','))].join('\n') + '\n');
  console.log(`\nResults saved: ${path.relative(process.cwd(), res)}`);
  process.exit(0);
})().catch(err => { console.error(err.message); process.exit(1); });
