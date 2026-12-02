const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../lib/ai');

const savedEnv = { ...process.env };
const originalFetch = global.fetch;
after(() => { process.env = savedEnv; global.fetch = originalFetch; });
const pillars = [{ pillar_id: 1, name: 'Water', slug: 'water-shelter' }];
const staff = [{ user_id: 2, role: 'admin', full_name: 'Private Staff' }];
const inquiry = { inquiry_type: 'donor', full_name: 'Private Person', email: 'private@example.com', message: 'private family information', pillars: [1], support_types: ['donate'] };
function fakeResponse(value, capture) {
  global.fetch = async (url, options) => {
    capture.push({ url, options });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }) };
  };
}

test('mock and disabled modes work without a provider', async () => {
  process.env.AI_MODE = 'mock';
  assert.equal((await ai.triage(inquiry, pillars, staff)).type, 'donor');
  assert.match(await ai.draftReply(inquiry), /Private/);
  process.env.AI_MODE = 'off';
  await assert.rejects(ai.triage(inquiry, pillars, staff), ai.AiUnavailable);
});

test('Gemini triage sends the inquiry in production and validates output', async () => {
  process.env.AI_MODE = 'gemini'; process.env.GEMINI_API_KEY = 'test-key';
  process.env.NODE_ENV = 'production'; process.env.AI_ALLOW_INQUIRY_TEXT = 'true';
  const calls = [];
  fakeResponse({ type: 'donor', pillar_id: 1, value: 'medium', is_spam: null, owner_id: 2 }, calls);
  assert.equal((await ai.triage(inquiry, pillars, staff)).owner_id, 2);
  const body = calls[0].options.body;
  assert.match(body, /private family information/);
  assert.doesNotMatch(body, /Private Person|private@example.com|Private Staff/);
  fakeResponse({ type: 'donor', pillar_id: 999, value: 'medium', is_spam: false, owner_id: 2 }, []);
  await assert.rejects(ai.triage(inquiry, pillars, staff), ai.AiUnavailable);
});

test('Gemini draft uses the message without separately sending contact fields', async () => {
  const calls = [];
  fakeResponse({ draft: 'Hello, thank you for reaching out.' }, calls);
  assert.match(await ai.draftReply(inquiry), /thank you/);
  assert.match(calls[0].options.body, /private family information/);
  assert.doesNotMatch(calls[0].options.body, /private@example.com|Private Person/);
  global.fetch = async () => ({ ok: false });
  await assert.rejects(ai.draftReply(inquiry), ai.AiUnavailable);
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(ai.draftReply(inquiry), ai.AiUnavailable);
});

test('production messages and chosen areas reach Gemini for a tailored reply', async () => {
  process.env.AI_MODE = 'gemini'; process.env.GEMINI_API_KEY = 'test-key';
  process.env.NODE_ENV = 'production'; process.env.AI_ALLOW_INQUIRY_TEXT = 'true';
  const calls = [];
  fakeResponse({ draft: 'Hello, thank you for asking about water tanks.' }, calls);
  const draft = await ai.draftReply({ ...inquiry, message: 'Can you tell me about water tanks?', pillars: ['Water'] });
  assert.match(draft, /water tanks/);
  assert.match(calls[0].options.body, /Can you tell me about water tanks/);
  assert.match(calls[0].options.body, /Water/);
  assert.doesNotMatch(calls[0].options.body, /Private Person|private@example.com/);
});

test('triage suggests an eligible owner when Gemini leaves it blank, but not for spam', async () => {
  process.env.AI_MODE = 'gemini'; process.env.GEMINI_API_KEY = 'test-key';
  fakeResponse({ type: 'university', pillar_id: 1, value: 'medium', is_spam: false, owner_id: null }, []);
  assert.equal((await ai.triage(inquiry, pillars, staff)).owner_id, 2);
  fakeResponse({ type: 'other', pillar_id: null, value: 'low', is_spam: true, owner_id: 2 }, []);
  assert.equal((await ai.triage(inquiry, pillars, staff)).owner_id, null);
});

test('donor figures and references are assembled locally without sending stories', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  const calls = [];
  fakeResponse({ intro: 'Thank you for supporting our work.' }, calls);
  const result = await ai.donorUpdate([{ entry_id: 42, project_name: 'Private project', entry_date_fmt: 'Dec 1', people_served: 12, story_text: 'Private story' }], 'Nov 1', 'Dec 1');
  assert.match(result, /12 people served.*\[E-42\]/);
  assert.match(calls[0].options.body, /Private project/);
  assert.doesNotMatch(calls[0].options.body, /Private story|people_served/);
});
