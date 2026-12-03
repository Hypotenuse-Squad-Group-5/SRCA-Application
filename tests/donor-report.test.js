const { test } = require('node:test');
const assert = require('node:assert/strict');
const report = require('../lib/donorReport');
const entries = [
 {entry_id:1,project_id:1,pillar_id:1,pillar_name:'Education',project_name:'Private beneficiary project',entry_type:'visit',entry_date:'2026-11-01',people_served:12},
 {entry_id:2,project_id:1,pillar_id:1,pillar_name:'Education',project_name:'Private beneficiary project',entry_type:'people_served',entry_date:'2026-11-02',people_served:8},
 {entry_id:3,project_id:2,pillar_id:2,pillar_name:'Jobs',project_name:'Farm',entry_type:'business_metrics',entry_date:'2026-11-01',employees:5,hours_worked:30,monthly_revenue:'100.50'},
 {entry_id:4,project_id:2,pillar_id:2,pillar_name:'Jobs',project_name:'Farm',entry_type:'business_metrics',entry_date:'2026-11-20',employees:3,hours_worked:null,monthly_revenue:'0.00'},
 {entry_id:5,project_id:1,pillar_id:1,pillar_name:'Education',project_name:'Private beneficiary project',entry_type:'story',entry_date:'2026-11-21',story_text:'Private beneficiary story',note:'Private note',latitude:'Private GPS'},
];
test('metric labels follow entry type; zero is distinct from missing data',()=>{
 assert.equal(report.metrics(entries[0]),'12 people met');
 assert.equal(report.metrics(entries[1]),'8 people served');
 assert.equal(report.metrics(entries[2]),'5 people employed, 30 hours worked this month, SBD 100.5 monthly revenue');
 assert.match(report.metrics(entries[3]),/3 people employed, SBD 0 monthly revenue/);
 assert.equal(report.metrics({entry_type:'story',people_served:99}),'approved field report');
 assert.equal(report.metrics({entry_type:'business_metrics',employees:null,monthly_revenue:null}),'approved field report');
});
test('compact reports select latest non-null business metrics separately without summing snapshots',()=>{
 const text=report.build(entries,'Nov 1','Nov 30','',{length:'short'});
 assert.match(text,/3 people employed \(Nov 20, 2026\) \[E-4\]/);
 assert.match(text,/30 hours worked this month \(Nov 1, 2026\) \[E-3\]/);
 assert.match(text,/SBD 0 monthly revenue \(Nov 20, 2026\) \[E-4\]/);
 assert.doesNotMatch(text,/8 people employed|SBD 100\.5/);
 assert.match(text,/12 people met/);assert.match(text,/8 people served/);
});
test('stories are explicit local selections and anonymous AI summaries exclude raw labels and private text',()=>{
 assert.doesNotMatch(report.build(entries,'Nov 1','Nov 30'),/Private beneficiary story/);
 assert.match(report.build(entries,'Nov 1','Nov 30','',{storyIds:[5]}),/Private beneficiary story.*\[E-5\]/);
 assert.doesNotMatch(report.build(entries.map(e=>({...e,story_text:null})),'Nov 1','Nov 30','',{storyIds:[5]}),/Private beneficiary story/);
 const context=report.aiContext(entries,'Nov 1','Nov 30',{style:'formal'});
 assert.doesNotMatch(JSON.stringify(context),/Private|beneficiary project|Farm|latitude|note|story_text/);
 assert.equal(context.reported_people_served,8);
 assert.equal(context.report_types.visit,1);assert.equal(context.report_types.story,1);
 assert.equal(context.unique_people_verified,false);
});
test('source reference validation rejects sources outside the current report',()=>{
 assert.equal(report.invalidReferences('Value [E-1] and [E-4]',entries),false);
 assert.equal(report.invalidReferences('Value [E-999]',entries),true);
});
