const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const db = require('../lib/db');
const ai = require('../lib/ai');
const router = require('../routes/admin/aiUpdate');
const oldMany = db.many, oldQuery = db.query, oldOne = db.one, oldMode = process.env.AI_MODE;
let server, base, rows = [], queries = [], audit = [];
const entries = [
  { entry_id: 1, entry_type: 'people_served', entry_date: '2026-11-01', people_served: 12, project_name: 'Water project', pillar_name: 'Water', review_status: 'approved' },
  { entry_id: 2, entry_type: 'business_metrics', entry_date: '2026-11-30', employees: 3, monthly_revenue: '1200', project_name: 'Cafe', pillar_name: 'Jobs', review_status: 'approved' },
  { entry_id: 3, entry_type: 'visit', entry_date: '2026-11-15', project_name: 'Pending', pillar_name: 'Water', review_status: 'pending' },
  { entry_id: 4, entry_type: 'visit', entry_date: '2026-12-01', project_name: 'Outside period', pillar_name: 'Water', review_status: 'approved' },
];
before(async () => {
  db.many = async (sql, params) => { queries.push({sql, params}); return rows.filter(e => e.review_status === 'approved' && e.entry_date >= params[0] && e.entry_date <= params[1]).map(e => ({...e})); };
  db.query = async (sql, params) => { audit.push({sql, params}); return { rows: [] }; };
  db.one = async () => ({ attempts: 1 });
  const app = express(); app.use(express.urlencoded({extended:false}));
  app.use((req, res, next) => { req.session = req.get('x-test-role') ? {user:{role:req.get('x-test-role'),user_id:7}} : {}; res.render = (view, data) => res.json({view,...data}); next(); });
  app.use('/admin/ai-update', router);
  server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${server.address().port}/admin/ai-update`;
});
after(async () => { await new Promise(resolve => server.close(resolve)); db.many=oldMany; db.query=oldQuery; db.one=oldOne; if(oldMode===undefined) delete process.env.AI_MODE; else process.env.AI_MODE=oldMode; await db.pool.end(); });
function post(path, data, role='editor') { return fetch(base + path, {method:'POST', headers:{'content-type':'application/x-www-form-urlencoded','x-test-role':role},body:new URLSearchParams(data),redirect:'manual'}); }

test('approved entries at both date boundaries appear with matching source references and audits', async () => {
  rows=entries; queries=[]; audit=[]; process.env.AI_MODE='mock';
  const res=await post('',{from:'2026-11-01',to:'2026-11-30'}); assert.equal(res.status,200);
  const data=await res.json(); assert.deepEqual(data.sources.map(e=>e.entry_id),[1,2]);
  assert.match(data.draft,/12 people served.*\[E-1\]/); assert.match(data.draft,/3 people employed.*SBD 1,200 monthly revenue.*\[E-2\]/);
  assert.doesNotMatch(data.draft,/Pending|Outside period/);
  assert.match(queries[0].sql,/e\.review_status\s*=\s*'approved'/); assert.match(queries[0].sql,/e\.entry_date BETWEEN \$1 AND \$2/);
  assert.deepEqual(queries[0].params,['2026-11-01','2026-11-30']);
  assert.equal(audit[0].params[1],'ai_update.generate');
});

test('invalid, missing, impossible, and reversed dates return a useful error without a database query',async()=>{
  for(const dates of [{from:'',to:'2026-11-30'},{from:'2026-02-30',to:'2026-11-30'},{from:'2026-12-01',to:'2026-11-30'},{from:'nonsense',to:'2026-11-30'}]){
    queries=[];const r=await post('',dates); assert.equal(r.status,400);assert.match((await r.json()).error,/valid start and end date/);assert.equal(queries.length,0);
  }
});

test('empty results and unavailable AI leave useful states',async()=>{
  rows=[];process.env.AI_MODE='mock';let r=await post('',{from:'2026-11-01',to:'2026-11-30'});let d=await r.json();assert.match(d.draft,/No approved field entries/);assert.deepEqual(d.sources,[]);
  rows=entries;process.env.AI_MODE='off';r=await post('',{from:'2026-11-01',to:'2026-11-30'});d=await r.json();assert.equal(d.aiAvailable,false);assert.equal(d.draft,null);assert.equal(d.sources.length,2);
});

test('a reached donor-update limit preserves source entries and stops generation',async()=>{
  rows=entries; process.env.AI_MODE='mock'; const previous=db.one; db.one=async()=>null;
  try { const r=await post('',{from:'2026-11-01',to:'2026-11-30'});const d=await r.json();assert.equal(r.status,429);assert.match(d.error,/daily donor-update generation limit/);assert.equal(d.sources.length,2); }
  finally { db.one=previous; }
});

test('export preserves edited text, strips the draft marker and logs export',async()=>{
  audit=[];const r=await post('/export',{text:'Edited donor update [E-1]\n\n[AI draft — review before export.]'});assert.equal(r.status,200);assert.match(r.headers.get('content-disposition'),/\.txt/);assert.equal(await r.text(),'Edited donor update [E-1]');assert.equal(audit[0].params[1],'ai_update.export');
});

test('viewers and field staff cannot generate or export',async()=>{
  for(const role of ['viewer','field']) {let r=await post('',{from:'2026-11-01',to:'2026-11-30'},role);assert.ok([302,403].includes(r.status));r=await post('/export',{text:'test'},role);assert.ok([302,403].includes(r.status));}
});

test('an entry without metrics is a field report, not an invented visit',async()=>{
  process.env.AI_MODE='mock';const d=await ai.donorUpdate([{entry_id:9,entry_type:'story',entry_date_fmt:'Nov 1',pillar_name:'Water',project_name:'Test'}],'Nov 1','Nov 30');assert.match(d,/approved field report/);assert.doesNotMatch(d,/project visit/);
});
