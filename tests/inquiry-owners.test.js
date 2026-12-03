const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../lib/db'), owners = require('../lib/inquiryOwners');
const oldTx=db.tx;
after(async()=>{db.tx=oldTx;await db.pool.end();});
let current, eligible, calls;
function setup(row, eligibleIds=[1,2]) {
 current={...row};eligible=eligibleIds;calls=[];
 db.tx=async fn=>{const snapshot={...current};const length=calls.length;try{return await fn({query:async(sql,params)=>{
  calls.push({sql,params});
  if(sql.startsWith('SELECT inquiry_id'))return {rows:current?[{...current}]:[]};
  if(sql.startsWith('SELECT user_id'))return {rows:eligible.includes(params[0])?[{user_id:params[0]}]:[]};
  if(sql.startsWith('UPDATE inquiries')){current.owner_id=params[1];current.status=params[2];}
  return {rows:[]};
 }})}catch(e){current=snapshot;calls.length=length;throw e}};
}
test('manual decisions preserve the original AI baseline, including unassignment and later acceptance',async()=>{
 setup({inquiry_id:7,owner_id:1,suggested_owner_id:1,status:'new'});
 await owners.assign({inquiryId:7,ownerId:2,actorId:9});
 assert.deepEqual(calls.find(q=>q.sql.startsWith('INSERT INTO ai_overrides')).params,[7,'owner','1','2',9]);
 calls=[];await owners.assign({inquiryId:7,ownerId:null,actorId:9});
 assert.deepEqual(calls.find(q=>q.sql.startsWith('INSERT INTO ai_overrides')).params,[7,'owner','1',null,9]);
 calls=[];await owners.assign({inquiryId:7,acceptSuggested:true,actorId:9});
 assert.deepEqual(calls.find(q=>q.sql.startsWith('INSERT INTO ai_overrides')).params,[7,'owner','1','1',9]);
});
test('stale, viewer, field and nonexistent owners are rejected before update',async()=>{
 setup({inquiry_id:7,owner_id:null,suggested_owner_id:3,status:'new'},[1,2]);
 await assert.rejects(owners.assign({inquiryId:7,acceptSuggested:true,actorId:9}),owners.OwnerUnavailable);
 for(const ownerId of [3,4,999,NaN])await assert.rejects(owners.assign({inquiryId:7,ownerId,actorId:9}),owners.OwnerUnavailable);
 assert.equal(current.owner_id,null);assert.equal(calls.length,0);
});
test('no-op acceptance is not duplicated and no AI suggestion means no override to score',async()=>{
 setup({inquiry_id:7,owner_id:1,suggested_owner_id:1,status:'new'});
 assert.equal((await owners.assign({inquiryId:7,acceptSuggested:true,actorId:9})).changed,false);
 assert.ok(!calls.some(q=>q.sql.startsWith('UPDATE')||q.sql.startsWith('INSERT')));
 setup({inquiry_id:7,owner_id:null,suggested_owner_id:null,status:'new'});
 await owners.assign({inquiryId:7,ownerId:2,actorId:9});
 assert.ok(!calls.some(q=>q.sql.startsWith('INSERT INTO ai_overrides')));
});
