// Run with the same environment as the application. Never prints secret values,
// provider messages, prompts or generated text. Uses synthetic data only.
require('dotenv').config({ quiet: true });
const ai = require('../lib/ai');
const key = process.env.GEMINI_API_KEY || '';
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const mode = process.env.AI_MODE || 'mock';
console.log(JSON.stringify({ mode: ['gemini', 'mock', 'off'].includes(mode) ? mode : 'invalid',
  model: /^[a-zA-Z0-9._-]+$/.test(model) ? model : 'invalid',
  keyPresent: !!key, keyHasWhitespace: /\s/.test(key),
  keyLooksLikeArn: key.startsWith('arn:'), keyLooksLikeJson: /^\s*[{[]/.test(key) }));
if (mode !== 'gemini') {
  console.error('AI_MODE must be gemini to check the live provider.');
  process.exitCode = 1;
} else {
  const originalFetch = global.fetch;
  let stage = 'configuration';
  global.fetch = async (...args) => {
    stage = 'transport';
    const response = await originalFetch(...args);
    stage = response.ok ? 'response' : 'provider_http';
    console.log(JSON.stringify({ providerHttpStatus: response.status }));
    return response;
  };
  ai.donorUpdate([{ entry_id: 1, entry_type: 'people_served',
    entry_date: '2026-11-15', people_served: 12,
    project_name: 'Synthetic test', pillar_name: 'Water' }],
  'Nov 1, 2026', 'Nov 30, 2026').then(() => {
    console.log('PASS: synthetic donor opening accepted by application checks.');
  }).catch(error => {
    console.error(JSON.stringify({ result: 'failed', stage,
      outputRejected: error.message === 'Invalid AI introduction' }));
    process.exitCode = 1;
  }).finally(() => { global.fetch = originalFetch; });
}
