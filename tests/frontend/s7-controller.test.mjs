import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {assessmentKey, buildReportSnapshot} from '../../frontend/assets/js/report-state.js';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const settle=()=>new Promise(r=>setImmediate(r));
// Synthetic fixtures isolate controller concurrency; real inference is verified separately.
const original=()=>({request:{...FICTIONAL_APPLICANT,request_id:'synthetic-original'},createdAt:Date.now(),isDemo:true,
 response:{schema_version:'1.0.0',assessment_id:'synthetic-assessment',risk:{status:'AVAILABLE',predicted_chargeoff_probability:0.125,risk_band:null,model_version:'synthetic-model',target_definition:TARGET_DEFINITION,reason_codes:[]},
 eligibility:{status:'PASS',policy_version:'synthetic-policy',checks:[]},affordability:{illustrative_apr:0.12,term_months:36,emi_usd:498.21,existing_monthly_debt_usd:1000,combined_burden_pct:29.96,assumptions:[]},
 evidence:{missing_fields:[],warnings:[]},support:{in_distribution:true,warnings:[]},limitations:[],next_action:'CONTINUE_REVIEW'}});
const evidence=()=>({schema_version:'1.0.0',method:'decision-impact-policy-v1',evidence_policy_version:'evidence-impact-v1',
 model_version:'synthetic-model',assessment_policy_version:'synthetic-policy',assessment_id:'synthetic-assessment',request_id:'synthetic-evidence',prediction_not_run:true,
 evidence_status:'SUFFICIENT',risk_evidence_status:'READY',affordability_status:'COMPLETE',eligibility_status:'PASS',emi_available:true,combined_burden_available:true,
 required_evidence_total:9,required_evidence_present:9,missing_fields:[],items:[],requirements:['Synthetic.'],limitations:['Synthetic.']});
async function harness(page,{assessment=original(),metadata,request,now=()=>Date.now(),sections={}}={}){
 const state={assessment,updatedAt:now(),pending:null,sections,revision:1},nodes=new Map(),events=new Map(),renders=[],requests=[],saves=[],timers=[];
 let prints=0,nav,api,clears=0;
 class Node{constructor(id){this.id=id;this.value='';this.hidden=false;this.disabled=false;this.textContent='';this.dataset={};this.validity={badInput:false};this.listeners=new Map();this.attrs=new Map();}
 addEventListener(n,f){this.listeners.set(n,f);} setAttribute(n,v){this.attrs.set(n,v);}removeAttribute(n){this.attrs.delete(n);}focus(){this.focused=true;}replaceChildren(){this.textContent='';}
 async fire(n){return this.listeners.get(n)?.({preventDefault(){},target:this});}}
 const byId=id=>{if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id);};
 const workspace={storageMode:'shared-worker',async get(){return structuredClone(state);},async clear(){state.assessment=null;state.sections={};state.revision++;},
 async saveSection(kind,data,a){saves.push({kind,data,a});return assessmentKey(a)===assessmentKey(state.assessment);},async clearSection(kind){delete state.sections[kind];},close(){}};
 const document={visibilityState:'visible',addEventListener:(n,f)=>events.set(n,f)};
 const meta=()=>({model_loaded:true,model_version:'synthetic-model',policy_version:'synthetic-policy'});
 const context=vm.createContext({workspace,createWorkspace:async()=>workspace,assessmentKey,
 buildReportSnapshot:(saved,options)=>buildReportSnapshot(saved,{now:now(),...options}),WORKSPACE_TTL_MS:900000,
 Date:class extends Date{static now(){return now();}},
 byId,document,structuredClone,AbortController,crypto:{randomUUID:()=> 'synthetic-alternatives-request'},
 text:(id,v)=>byId(id).textContent=v,show:(id,on=true)=>byId(id).hidden=!on,readableError:e=>e.message,workspaceLabel(){},metadataStatus(){},
 getMetadata:async o=>metadata?metadata(o,state):meta(),readReadiness:async()=>metadata?metadata({},state):meta(),
 buildAlternativesRequest:(a,m,need,id)=>({application:a.request,assessment_id:a.response.assessment_id,minimum_financing_need_usd:need,request_id:id}),
 getAlternatives:async(req,options)=>{requests.push({req,options});return request?request(req,options):{alternatives:[{}]};},
 renderAlternatives:(_d,result)=>renders.push(structuredClone(result)),renderAlternativesBaseline(){},clearAlternatives(){clears++;},
 renderReport:(_d,result)=>renders.push(structuredClone(result)),clearReport(){clears++;},
 initNavigation:options=>nav=options,setTimeout:(callback,delay)=>{timers.push({callback,delay});return timers.length;},clearTimeout(){},
 window:{print:()=>prints++,addEventListener:(n,f)=>events.set(n,f)}});
 const source=(await readFile(new URL('../../frontend/assets/js/'+page+'.js',import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'').replace('export function initAlternatives','function initAlternatives');
 const ending=page==='alternatives'?'\nreturn initAlternatives(workspace);':'';
 const execution=new vm.Script('(async()=>{\n'+source+ending+'\n})()').runInContext(context);
 if(page==='alternatives'){api=await execution;await api.ready;}else await execution;
 return {state,byId,renders,requests,saves,timers,workspace,api,event:async(n)=>events.get(n)?.(),get prints(){return prints;},get nav(){return nav;},get clears(){return clears;},
 submit:()=>byId('alternatives-form').fire('submit'),input:async v=>{byId('minimum-financing-need').value=v;await byId('minimum-financing-need').fire('input');},print:()=>byId('print-report').fire('click')};
}
test('alternatives direct load without original makes no request and disables compare',async()=>{const h=await harness('alternatives',{assessment:null});assert.equal(h.requests.length,0);assert.equal(h.byId('compare-alternatives').disabled,true);assert.equal(h.byId('alternatives-empty').hidden,false);});
test('minimum need requires a positive amount within original and does not default',async()=>{const h=await harness('alternatives');assert.equal(h.byId('minimum-financing-need').value,'');for(const v of ['','0','-1','15001','NaN','1e999']){await h.input(v);await h.submit();assert.equal(h.requests.length,0);assert.equal(h.byId('minimum-financing-need').attrs.get('aria-invalid'),'true');}});
test('actual alternatives request retains original and explicitly entered need',async()=>{const h=await harness('alternatives');const before=structuredClone(h.state.assessment);await h.input('10000');await h.submit();assert.equal(h.requests[0].req.minimum_financing_need_usd,10000);assert.deepEqual(h.state.assessment,before);assert.equal(h.renders.length,1);assert.equal(h.saves[0].kind,'alternatives');});
test('editing minimum during pending request suppresses its stale response',async()=>{const pending=deferred(),h=await harness('alternatives',{request:()=>pending.promise});await h.input('10000');const submit=h.submit();await settle();await h.input('11000');pending.resolve({alternatives:[{}]});await submit;assert.equal(h.renders.length,0);assert.equal(h.requests[0].options.signal.aborted,true);});
test('newer submit wins even if the old transport ignores abort',async()=>{const a=deferred(),b=deferred();let n=0;const h=await harness('alternatives',{request:()=>++n===1?a.promise:b.promise});await h.input('10000');const first=h.submit();await settle();await h.input('12000');const second=h.submit();await settle();b.resolve({alternatives:[{}],marker:'new'});await second;a.resolve({alternatives:[{}],marker:'old'});await first;assert.equal(h.renders.length,1);assert.equal(h.renders[0].marker,'new');});
test('changed original prevents a completed result being rendered',async()=>{const p=deferred(),h=await harness('alternatives',{request:()=>p.promise});await h.input('10000');const task=h.submit();await settle();h.state.assessment.request.loan_amnt=14000;p.resolve({alternatives:[{}]});await task;assert.equal(h.renders.length,0);assert.equal(h.byId('alternatives-empty').hidden,false);});
test('timeout and unavailable responses create no fabricated comparison; retry works',async()=>{let fail=true;const h=await harness('alternatives',{request:()=>{if(fail)throw Object.assign(new Error('Unavailable'),{code:'TIMEOUT'});return {alternatives:[]};}});await h.input('10000');await h.submit();assert.equal(h.renders.length,0);assert.match(h.byId('alternatives-feedback').textContent,/timed out/);assert.equal(h.byId('compare-alternatives').disabled,false);fail=false;await h.submit();assert.equal(h.renders.length,1);});
test('reset cancels in-flight comparisons and clears entered need',async()=>{const p=deferred(),h=await harness('alternatives',{request:()=>p.promise});await h.input('10000');const task=h.submit();await settle();h.api.reset();p.resolve({alternatives:[{}]});await task;assert.equal(h.renders.length,0);assert.equal(h.byId('minimum-financing-need').value,'');});
test('WITHHELD original still permits explicitly finance-only server comparisons',async()=>{const a=original();a.response.risk.status='WITHHELD';a.response.risk.predicted_chargeoff_probability=null;const h=await harness('alternatives',{assessment:a});await h.input('10000');await h.submit();assert.equal(h.renders.length,1);assert.equal(h.state.assessment.response.risk.predicted_chargeoff_probability,null);});
test('report direct load is empty and never invokes browser print',async()=>{const h=await harness('report',{assessment:null});await h.print();assert.equal(h.renders.length,0);assert.equal(h.prints,0);assert.equal(h.byId('print-report').disabled,true);});
test('report displays a real original with honest missing supplementary sections',async()=>{const h=await harness('report');assert.equal(h.renders.length,1);for(const s of Object.values(h.renders[0].sections))assert.equal(s.status,'MISSING');await h.print();assert.equal(h.prints,1);});
test('report offline recovery displays only verified previous results with explicit warning',async()=>{const h=await harness('report',{metadata:()=>{throw new Error('offline');}});assert.equal(h.renders[0].backend.status,'UNAVAILABLE');assert.match(h.renders[0].backend.message,/previously verified/);await h.print();assert.equal(h.prints,1);});
test('report WITHHELD stays null without fabricated result',async()=>{const a=original();a.response.risk.status='WITHHELD';a.response.risk.predicted_chargeoff_probability=null;const h=await harness('report',{assessment:a});assert.equal(h.renders[0].assessment.response.risk.predicted_chargeoff_probability,null);});
test('report known model or policy context change prevents printing',async()=>{for(const changes of [{model_version:'changed'},{policy_version:'changed'}]){const h=await harness('report',{metadata:()=>({model_loaded:true,model_version:'synthetic-model',policy_version:'synthetic-policy',...changes})});assert.equal(h.renders.length,0);await h.print();assert.equal(h.prints,0);}});
test('source change while report readiness is pending cannot render an old snapshot',async()=>{
 const pending=deferred();let shared;let notifyShared;let deadline;const sharedPromise=new Promise((r,j)=>{notifyShared=r;deadline=setTimeout(()=>j(new Error('report metadata callback was not invoked before the harness settled')),10000);});
 const ready=harness('report',{metadata:(_o,state)=>{shared=state;notifyShared();return pending.promise;}});
 await sharedPromise;clearTimeout(deadline);
 shared.assessment=null;pending.resolve({model_loaded:true,model_version:'synthetic-model',policy_version:'synthetic-policy'});
 const h=await ready;assert.equal(h.renders.length,0);});
test('report clearing and stale source block print and remove report content',async()=>{const h=await harness('report');h.state.assessment=null;await h.print();assert.equal(h.prints,0);assert.equal(h.byId('print-report').disabled,true);assert.equal(h.byId('report-empty').hidden,false);const other=await harness('report');await other.nav.onReset();await other.print();assert.equal(other.prints,0);assert.equal(other.state.assessment,null);});
test('report printing rechecks cleared and replaced sections for the same original',async()=>{
 const assessment=original(),data=evidence();
 const h=await harness('report',{assessment,sections:{evidence:{sourceKey:assessmentKey(assessment),createdAt:Date.now(),data}}});
 assert.equal(h.renders.at(-1).sections.evidence.status,'AVAILABLE');
 delete h.state.sections.evidence;await h.print();
 assert.equal(h.prints,1);assert.equal(h.renders.at(-1).sections.evidence.status,'MISSING');
 h.state.sections.evidence={sourceKey:assessmentKey(assessment),createdAt:Date.now(),data:{...data,request_id:'synthetic-new-evidence'}};
 await h.print();assert.equal(h.renders.at(-1).sections.evidence.data.request_id,'synthetic-new-evidence');
});
test('section expiry refreshes the report while its manual original lease is still current',async()=>{
 let clock=Date.now();const assessment={...original(),createdAt:clock-100000,isDemo:false};
 const createdAt=clock-899000;
 const h=await harness('report',{assessment,now:()=>clock,sections:{evidence:{sourceKey:assessmentKey(assessment),createdAt,data:evidence()}}});
 assert.equal(h.renders.at(-1).sections.evidence.status,'AVAILABLE');
 assert.equal(h.timers.at(-1).delay,1000);
 clock+=1001;await h.timers.at(-1).callback();
 assert.equal(h.renders.at(-1).sections.evidence.status,'STALE');assert.equal(h.renders.at(-1).sections.evidence.data,null);
 await h.print();assert.equal(h.prints,1);assert.equal(h.renders.at(-1).sections.evidence.status,'STALE');
});
test('an older pending print verification cannot replace a newer refreshed report',async()=>{
 const h=await harness('report'),pending=deferred(),before=structuredClone(h.state),get=h.workspace.get;
 let first=true;h.workspace.get=()=>{if(first){first=false;return pending.promise;}return get();};
 const printing=h.print();await settle();
 h.state.assessment.response.assessment_id='synthetic-new-assessment';
 await h.byId('refresh-report').fire('click');
 assert.equal(h.renders.at(-1).assessment.response.assessment_id,'synthetic-new-assessment');
 pending.resolve(before);await printing;
 assert.equal(h.prints,0);assert.equal(h.renders.at(-1).assessment.response.assessment_id,'synthetic-new-assessment');
 assert.equal(h.byId('print-report').disabled,false);
});
