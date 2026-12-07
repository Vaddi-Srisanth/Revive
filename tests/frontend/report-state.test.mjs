import test from 'node:test';
import assert from 'node:assert/strict';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {assessmentKey, validateSection, buildReportSnapshot, validateReportSnapshot} from '../../frontend/assets/js/report-state.js';
import {WorkspaceStore, WORKSPACE_TTL_MS} from '../../frontend/assets/js/workspace-worker.js';
import {createWorkspace, DEMO_STORAGE_KEY} from '../../frontend/assets/js/workspace.js';
import {compareAssessments} from '../../frontend/assets/js/stability-model.js';

// Synthetic fixtures only: never shipped as model or finance output.
const now = 1700000000000, token = 'a'.repeat(64);
const original = () => ({request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-original'}, createdAt: now, isDemo: true,
 response: {schema_version:'1.0.0',assessment_id:'synthetic-assessment',
 risk:{status:'AVAILABLE', predicted_chargeoff_probability:0.125, risk_band:null, model_version:'synthetic-model', target_definition:TARGET_DEFINITION,reason_codes:[]},
 eligibility:{status:'PASS',policy_version:'synthetic-policy',checks:[]},
 affordability:{illustrative_apr:0.12,term_months:36,emi_usd:498.21,existing_monthly_debt_usd:1000,combined_burden_pct:29.96,assumptions:['Synthetic.']},
 evidence:{missing_fields:[],warnings:[]},support:{in_distribution:true,warnings:[]},limitations:['Synthetic fixture.'],next_action:'CONTINUE_REVIEW'}});
const evidence = () => ({schema_version:'1.0.0',method:'decision-impact-policy-v1',evidence_policy_version:'evidence-impact-v1',
 model_version:'synthetic-model',assessment_policy_version:'synthetic-policy',assessment_id:'synthetic-assessment',request_id:'synthetic-evidence',prediction_not_run:true,
 evidence_status:'SUFFICIENT',risk_evidence_status:'READY',affordability_status:'COMPLETE',eligibility_status:'PASS',emi_available:true,combined_burden_available:true,
 required_evidence_total:9,required_evidence_present:9,missing_fields:[],items:[],requirements:['Synthetic.'],limitations:['Synthetic.']});
const state = () => ({assessment: original(),pending:null,updatedAt:now,revision:1,sections:{}});
function seeded() { const store = new WorkspaceStore({now:()=>now});store.states.set(token,state());return store; }
const record = () => ({sourceKey:assessmentKey(original()),createdAt:now,data:evidence()});

test('uncomputed report sections are explicitly missing and contain no data',()=>{
 const result=buildReportSnapshot(state(),{now});assert.equal(result.assessment.response.risk.predicted_chargeoff_probability,0.125);
 for(const s of Object.values(result.sections)){assert.equal(s.status,'MISSING');assert.equal(s.data,null);} validateReportSnapshot(result);
});
test('a valid evidence section transfers without mutating the original or revision',()=>{
 const store=seeded(), before=store.handle(token,'get');
 const after=store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(before.assessment),data:evidence()});
 assert.deepEqual(after.assessment,before.assessment);assert.equal(after.revision,before.revision);assert.equal(after.updatedAt,before.updatedAt);
 const report=buildReportSnapshot(after,{now});assert.equal(report.sections.evidence.status,'AVAILABLE');validateReportSnapshot(report);
});
test('late sections for an edited original are rejected atomically',()=>{
 const store=seeded();store.handle(token,'saveDraft',{draft:{values:{loan_amnt:'9999'}}});
 assert.equal(store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(original()),data:evidence()}),false);
 assert.deepEqual(store.handle(token,'get').sections,{});
});
test('wrong assessment or policy cannot be attached to a report',()=>{
 const store=seeded();for(const patch of [{assessment_id:'other'},{assessment_policy_version:'other'},{model_version:'other'}]){
 assert.equal(store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(original()),data:{...evidence(),...patch}}),false);}
});
test('new requests, invalidation, model changes and clearing remove prior sections',()=>{
 for(const [command,payload]of [['beginRequest',{requestId:'synthetic-next'}],['invalidate',{}],['setModelVersion',{version:'new-model'}],['clear',{}]]){
 const store=seeded();store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(original()),data:evidence()});
 store.handle(token,command,payload);assert.deepEqual(store.handle(token,'get').sections,{});}
});
test('clearing a section preserves other sections and original',()=>{
 const store=seeded();store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(original()),data:evidence()});
 const after=store.handle(token,'clearSection',{kind:'evidence'});assert.deepEqual(after.sections,{});assert.deepEqual(after.assessment,original());
});
test('oversized and unknown report sections are rejected',()=>{
 const store=seeded();assert.equal(store.handle(token,'saveSection',{kind:'unknown',sourceKey:assessmentKey(original()),data:evidence()}),false);
 assert.equal(store.handle(token,'saveSection',{kind:'evidence',sourceKey:assessmentKey(original()),data:{...evidence(),limitations:['x'.repeat(65000)]}}),false);
});
test('expired, future or mismatched saved sections are labeled stale without results',()=>{
 for(const patch of [{createdAt:now-WORKSPACE_TTL_MS},{createdAt:now+1},{sourceKey:'different'}]){
 const s=state();s.sections.evidence={...record(),...patch};const section=buildReportSnapshot(s,{now}).sections.evidence;
 assert.equal(section.status,'STALE');assert.equal(section.data,null);}
});
test('corrupted saved sections become unavailable, never polished invented content',()=>{
 const s=state();s.sections.evidence={...record(),data:{...evidence(),required_evidence_present:99}};
 assert.equal(buildReportSnapshot(s,{now}).sections.evidence.status,'UNAVAILABLE');
});
test('pending, expired or absent originals cannot produce a printable report',()=>{
 for(const s of [{...state(),assessment:null},{...state(),pending:{}},{...state(),updatedAt:now-WORKSPACE_TTL_MS}])assert.equal(buildReportSnapshot(s,{now}),null);
 assert.equal(buildReportSnapshot({...state(),updatedAt:now+WORKSPACE_TTL_MS},{now:now+WORKSPACE_TTL_MS}),null);
});
test('WITHHELD remains null and offline report identifies genuine previous outputs',()=>{
 const s=state();s.assessment.response.risk={...s.assessment.response.risk,status:'WITHHELD',predicted_chargeoff_probability:null};
 const report=buildReportSnapshot(s,{now,backend:{status:'UNAVAILABLE',message:'Previously verified only.'}});
 assert.equal(report.assessment.response.risk.predicted_chargeoff_probability,null);assert.equal(report.backend.status,'UNAVAILABLE');validateReportSnapshot(report);
});
test('sensitivity report observations are recomputed from genuine API pairs and fixed features checked',()=>{
 const a=original(), b=original();b.request.loan_amnt=12000;b.response.affordability.emi_usd=398.568;
 const data={scenario:b.request,response:b.response,debtMode:'fixed-debt',comparison:compareAssessments(a,b)};
 validateSection('stability',data,a);assert.throws(()=>validateSection('stability',{...data,comparison:{...data.comparison,riskDeltaPp:99}},a));
 const wrong=structuredClone(data);wrong.scenario.fico_range_low=800;assert.throws(()=>validateSection('stability',wrong,a));
});
test('manual section storage is volatile and not serialized to browser storage',async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const workspace=await createWorkspace({storage,SharedWorkerImpl:null,now:()=>now});
 const req={...FICTIONAL_APPLICANT,loan_amnt:14999,request_id:'synthetic-manual'};
 const saved=await workspace.saveDraft({values:{loan_amnt:'14999'}});await workspace.beginRequest(req.request_id);
 const response=original().response;await workspace.saveAssessment(req,response,{revision:saved.revision,requestId:req.request_id});
 const a=(await workspace.get()).assessment;await workspace.saveSection('evidence',evidence(),a);
 assert.equal((await workspace.get()).sections.evidence.data.assessment_id,response.assessment_id);
 assert.equal(values.has(DEMO_STORAGE_KEY),false);assert.equal(values.size,1);assert.ok(![...values.values()].some(v=>v.includes('14999')||v.includes('synthetic-assessment')));
 workspace.close();
});
