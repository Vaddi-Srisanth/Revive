import test from 'node:test';
import assert from 'node:assert/strict';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {buildEvidenceRequest, evidenceSignature, evidenceSource, getEvidencePriority, validateEvidenceResponse} from '../../frontend/assets/js/evidence-api.js';

// Explicitly synthetic contract fixtures, never model predictions or measured rankings.
function response(overrides = {}) {
  return {schema_version:'1.0.0',method:'decision-impact-policy-v1',evidence_policy_version:'evidence-impact-v1',
    model_version:'synthetic-model',assessment_policy_version:'demo-policy-v1',assessment_id:'synthetic-original',request_id:'synthetic-review-request',
    prediction_not_run:true,evidence_status:'SUFFICIENT',risk_evidence_status:'READY',affordability_status:'COMPLETE',eligibility_status:'PASS',
    emi_available:true,combined_burden_available:true,required_evidence_total:9,required_evidence_present:9,missing_fields:[],items:[],
    requirements:['Synthetic impact-policy fixture, not inference.'],limitations:['Synthetic historical demonstration.'],...overrides};
}
const item = (overrides = {}) => ({field:'fico_range_low',evidence_name:'FICO lower bound',issue_code:'MISSING_REQUIRED_EVIDENCE',issue:'Synthetic missing input.',
  priority:'BLOCKING',priority_rank:1,reason:'Synthetic evidence rule withholds scoring.',affected_outputs:[{output:'HISTORICAL_RISK',effect:'WITHHELD'}],
  next_action:'Use known fictional evidence only.',source:'evidence-completeness',correction_field:'fico_range_low',...overrides});
const metadata = () => ({model_loaded:true,model_version:'synthetic-model',policy_version:'demo-policy-v1'});
function original() {
  return {request:{...FICTIONAL_APPLICANT,request_id:'synthetic-original-request'},createdAt:Date.now(),isDemo:true,
    response:{schema_version:'1.0.0',assessment_id:'synthetic-original',risk:{status:'AVAILABLE',predicted_chargeoff_probability:0.1,risk_band:null,
      target_definition:TARGET_DEFINITION,model_version:'synthetic-model',reason_codes:[]},
      eligibility:{status:'PASS',policy_version:'demo-policy-v1',checks:[]},
      affordability:{illustrative_apr:0.12,term_months:36,emi_usd:400,existing_monthly_debt_usd:1000,combined_burden_pct:28,assumptions:[]},
      evidence:{missing_fields:[],warnings:[]},support:{in_distribution:null,warnings:[]},limitations:[],next_action:'CONTINUE_REVIEW'}};
}
const state = () => ({assessment:original(),draft:null,revision:0,pending:null,modelVersion:'synthetic-model'});
const json = value => ({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>value});
const request = () => buildEvidenceRequest(evidenceSource(state()),metadata(),'synthetic-review-request');

test('complete evidence remains sufficient without invented gaps or a new probability', () => {
  const value=response();assert.equal(validateEvidenceResponse(value),value);
  assert.equal(value.items.length,0);assert.equal(value.prediction_not_run,true);
  assert.equal('predicted_chargeoff_probability' in value,false);
});
test('withheld scoring and incomplete affordability are separate validated dimensions', () => {
  const value=response({evidence_status:'NEEDS_EVIDENCE',risk_evidence_status:'WITHHELD',eligibility_status:'REVIEW',
    missing_fields:['fico_range_low'],required_evidence_present:8,items:[item()]});
  assert.equal(validateEvidenceResponse(value).affordability_status,'COMPLETE');
  const financial=item({field:'annual_inc',correction_field:'annual_inc',affected_outputs:[{output:'HISTORICAL_RISK',effect:'WITHHELD'},{output:'COMBINED_BURDEN',effect:'UNAVAILABLE'}]});
  Object.assign(value,{affordability_status:'INCOMPLETE',combined_burden_available:false,missing_fields:['annual_inc'],items:[financial]});
  assert.equal(validateEvidenceResponse(value).emi_available,true);
});
test('unsupported category blocks scoring without inventing a missing-field gap', () => {
  const value=response({evidence_status:'NEEDS_EVIDENCE',risk_evidence_status:'WITHHELD',eligibility_status:'REVIEW',items:[item({field:'home_ownership',correction_field:'home_ownership',issue_code:'UNSUPPORTED_CATEGORY',source:'model-support'})]});
  assert.equal(validateEvidenceResponse(value).required_evidence_present,9);
});
test('malformed, contradictory, oversized and unsafely targeted responses are rejected', () => {
  const bad=[null,[],response({method:'invented-ai'}),response({prediction_not_run:false}),response({required_evidence_present:8}),
    response({missing_fields:['fico_range_low'],required_evidence_present:8}),response({combined_burden_available:true,emi_available:false}),
    response({items:Array.from({length:25},(_,i)=>item({priority_rank:i+1}))}),
    response({evidence_status:'NEEDS_EVIDENCE',risk_evidence_status:'WITHHELD',items:[item({correction_field:'javascript:alert(1)'})]}),
    response({evidence_status:'NEEDS_EVIDENCE',risk_evidence_status:'WITHHELD',items:[item({affected_outputs:[{output:'APPROVAL',effect:'GUARANTEED'}]})]})];
  for(const value of bad)assert.throws(()=>validateEvidenceResponse(value),{code:'MALFORMED_EVIDENCE'});
});
test('server ordering is retained; nonsequential or duplicate items cannot render', () => {
  const value=response({evidence_status:'NEEDS_EVIDENCE',risk_evidence_status:'WITHHELD',items:[item(),item({field:'emp_length',correction_field:'emp_length',priority:'INFORMATIONAL',priority_rank:2,affected_outputs:[{output:'HISTORICAL_RISK',effect:'CAVEAT'}]})]});
  assert.equal(validateEvidenceResponse(value).items[0].field,'fico_range_low');
  value.items.reverse();assert.throws(()=>validateEvidenceResponse(value),{code:'MALFORMED_EVIDENCE'});
  value.items=[item(),item({priority_rank:2})];assert.throws(()=>validateEvidenceResponse(value),{code:'MALFORMED_EVIDENCE'});
});
test('original snapshot construction preserves finance/evidence and never mutates workspace', () => {
  const saved=state();saved.assessment.request.dti=20.3;const before=structuredClone(saved);
  const source=evidenceSource(saved),built=buildEvidenceRequest(source,metadata(),'synthetic-review-request');
  assert.deepEqual(saved,before);assert.equal(built.application.dti,20.3);assert.equal(built.application.existing_monthly_debt_usd,1000);
  assert.equal(built.application.delinq_2yrs,0);assert.equal(built.assessment_id,'synthetic-original');
  assert.equal('predicted_chargeoff_probability' in built.application,false);
  built.application.loan_amnt=1;assert.equal(saved.assessment.request.loan_amnt,15000);
});
test('valid partial drafts retain unknown and zero values without claiming a prior assessment', () => {
  const values={...FICTIONAL_APPLICANT,annual_inc:'',dti:'',existing_monthly_debt_usd:'0',fico_range_low:'',emp_length:''};
  const source=evidenceSource({draft:{values,debtMode:'debt'},assessment:null,isDemo:false});
  const built=buildEvidenceRequest(source,metadata(),'synthetic-draft-request');
  assert.equal(source.draft,true);assert.equal(built.assessment_id,null);assert.equal(built.application.annual_inc,null);
  assert.equal(built.application.dti,null);assert.equal(built.application.existing_monthly_debt_usd,0);assert.equal(built.application.fico_range_low,null);
});
test('invalid drafts and malformed recovery state never become successful missing evidence', () => {
  assert.equal(evidenceSource({draft:null,assessment:null}),null);
  const source=evidenceSource({draft:{values:{...FICTIONAL_APPLICANT,annual_inc:'-1'},debtMode:'both'}});
  assert.ok(source.errors.annual_inc);assert.throws(()=>buildEvidenceRequest(source,metadata(),'synthetic-review-request'),{code:'INVALID_DRAFT'});
  for(const draft of [{}, {values:null,debtMode:'debt'}, {values:{},debtMode:'unsupported'}])assert.throws(()=>evidenceSource({draft}),{code:'INVALID_DRAFT'});
});
test('secure references and model/policy fences prevent mixing prior and current context', () => {
  const source=evidenceSource(state());
  assert.throws(()=>buildEvidenceRequest(source,metadata(),'bad'),{code:'INVALID_REQUEST_ID'});
  assert.throws(()=>buildEvidenceRequest(source,{...metadata(),model_loaded:false},'synthetic-review-request'),{code:'MODEL_UNAVAILABLE'});
  assert.throws(()=>buildEvidenceRequest(source,{...metadata(),policy_version:'changed-policy'},'synthetic-review-request'),{code:'VERSION_CHANGED'});
  assert.throws(()=>validateEvidenceResponse(response(),{expectedRequestId:'different-request'}),{code:'EVIDENCE_CONTEXT_CHANGED'});
  assert.throws(()=>validateEvidenceResponse(response(),{expectedAssessmentId:null}),{code:'EVIDENCE_CONTEXT_CHANGED'});
  assert.throws(()=>validateEvidenceResponse(response(),{expectedModelVersion:'different-model'}),{code:'VERSION_CHANGED'});
});
test('snapshot signature detects edited drafts, pending/replaced assessments and context changes', () => {
  const saved=state(),key=evidenceSignature(saved);saved.updatedAt=Date.now();assert.equal(evidenceSignature(saved),key);
  saved.pending={requestId:'replacement'};assert.notEqual(evidenceSignature(saved),key);
  saved.pending=null;saved.revision++;assert.notEqual(evidenceSignature(saved),key);
});
test('real transport helper sends only the bounded evidence request with no credentials/cache', async () => {
  let sent;const input=request();
  const value=await getEvidencePriority(input,{fetchImpl:async(path,options)=>{sent={path,...options};return json(response());}});
  assert.equal(value.evidence_status,'SUFFICIENT');assert.equal(sent.path,'/api/v1/evidence/priority');assert.equal(sent.method,'POST');
  assert.equal(sent.credentials,'omit');assert.equal(sent.cache,'no-store');assert.deepEqual(JSON.parse(sent.body),input);
});
test('422 nested application validation stays a correction error; invalid text is not reflected', async () => {
  await assert.rejects(getEvidencePriority(request(),{fetchImpl:async()=>({ok:false,status:422,json:async()=>({detail:[{loc:['body','application','annual_inc'],msg:'<script>synthetic</script>'}]})})}),error=>error.code==='VALIDATION_ERROR'&&Object.keys(error.fieldErrors).join()==='annual_inc'&&!error.message.includes('<script>'));
});
test('409,503,network failure,malformed response and timeout never produce a fallback ranking', async () => {
  for(const [status,code] of [[409,'VERSION_CHANGED'],[503,'MODEL_UNAVAILABLE']])await assert.rejects(getEvidencePriority(request(),{fetchImpl:async()=>({ok:false,status})}),{code});
  await assert.rejects(getEvidencePriority(request(),{fetchImpl:async()=>{throw new Error('synthetic outage');}}),{code:'NETWORK_ERROR'});
  await assert.rejects(getEvidencePriority(request(),{fetchImpl:async()=>json({schema_version:'invented'})}),{code:'MALFORMED_EVIDENCE'});
  let signal;await assert.rejects(getEvidencePriority(request(),{timeoutMs:5,fetchImpl:async(_path,options)=>{signal=options.signal;return new Promise(()=>{});}}),{code:'TIMEOUT'});
  assert.equal(signal.aborted,true);
});
test('cancelled evidence requests discard even a later valid transport response', async () => {
  const controller=new AbortController();let resolve;
  const pending=getEvidencePriority(request(),{signal:controller.signal,fetchImpl:()=>new Promise(yes=>{resolve=yes;})});
  controller.abort();resolve(json(response()));await assert.rejects(pending,{code:'ABORTED'});
});
