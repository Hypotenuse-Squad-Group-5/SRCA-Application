const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../lib/db');
const ai = require('../lib/ai');
const drafts = require('../lib/inquiryDrafts');
const original = { one: db.one, query: db.query, draftReply: ai.draftReply, mode: process.env.AI_MODE };
after(async () => { db.one=original.one; db.query=original.query; ai.draftReply=original.draftReply; if(original.mode===undefined) delete process.env.AI_MODE; else process.env.AI_MODE=original.mode; await db.pool.end(); });

test('at most three concurrent draft requests per inquiry are accepted', async () => {
  process.env.AI_MODE='gemini'; const counts = new Map(); let calls=0;
  db.one=async (sql, [id, limit]) => { const count=counts.get(id)||0; if(count>=limit)return null; counts.set(id,count+1); return {ai_reply_generation_count:count+1}; };
  db.query=async()=>({rows:[]}); ai.draftReply=async()=>{calls++; return 'Draft';};
  const results=await Promise.allSettled(Array.from({length:8},()=>drafts.generate({inquiry_id:1},'Staff')));
  assert.equal(results.filter(r=>r.status==='fulfilled').length,3); assert.equal(calls,3);
  assert.equal(results.filter(r=>r.reason instanceof drafts.DraftLimitReached).length,5);
  assert.equal((await drafts.generate({inquiry_id:2},'Staff')).count,1);
});

test('disabled AI does not reserve an attempt; provider failure preserves the old draft and consumes a slot',async()=>{
  let reservations=0, saves=0; db.one=async()=>{reservations++;return {ai_reply_generation_count:reservations}};db.query=async()=>{saves++};
  process.env.AI_MODE='off';await assert.rejects(drafts.generate({inquiry_id:3}),ai.AiUnavailable);assert.equal(reservations,0);
  process.env.AI_MODE='gemini';ai.draftReply=async()=>{throw new ai.AiUnavailable()};await assert.rejects(drafts.generate({inquiry_id:3}),ai.AiUnavailable);assert.equal(reservations,1);assert.equal(saves,0);
});

test('revision preferences and unsaved text reach generation and consume the existing allowance', async () => {
  process.env.AI_MODE='gemini'; let received, saved;
  db.one=async()=>({ai_reply_generation_count:2});
  db.query=async(sql,params)=>{saved=params};
  ai.draftReply=async(inq, owner, options)=>{received=options;return 'Revised draft';};
  const options={style:'shorter',request:'Keep the question',currentDraft:'Unsaved edit'};
  const result=await drafts.generate({inquiry_id:7},'Staff',options);
  assert.deepEqual(received,options);assert.deepEqual(saved,[7,'Revised draft']);assert.equal(result.count,2);
});
