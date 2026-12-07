import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {baselineControls, buildScenario, compareAssessments} from '../../frontend/assets/js/stability-model.js';

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return {promise, resolve, reject}; };
const settle = () => new Promise((resolve) => setImmediate(resolve));
// Synthetic controller fixtures, never production model outputs.
const response = (id = 'synthetic-original', risk = 0.2) => ({
  schema_version: '1.0.0', assessment_id: id,
  risk: {status: risk === null ? 'WITHHELD' : 'AVAILABLE', predicted_chargeoff_probability: risk,
    risk_band: null, target_definition: 'historical-chargeoff-among-selected-resolved-36m-funded-loans',
    model_version: 'synthetic-model', reason_codes: risk === null ? ['REQUIRED_EVIDENCE_MISSING'] : []},
  eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic rule.'}]},
  affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 498.214647, existing_monthly_debt_usd: 1000, combined_burden_pct: 29.96429294, assumptions: ['Synthetic finance fixture.']},
  evidence: {missing_fields: risk === null ? ['fico_range_low'] : [], warnings: []},
  support: {in_distribution: true, warnings: []}, limitations: ['Synthetic historical-research fixture.'],
  next_action: risk === null ? 'REQUEST_EVIDENCE' : 'CONTINUE_REVIEW',
});
const original = () => ({request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-baseline-request'},
  response: response(), createdAt: Date.now(), isDemo: true});
const metadata = () => ({model_version: 'synthetic-model', model_loaded: true});

async function harness({assessment = original(), readiness, assess, get, uuid, storageMode = 'shared-worker', now = () => Date.now()} = {}) {
  const nodes = new Map(), events = new Map(), docEvents = new Map(), timers = new Map();
  const rendered = [], calls = [], statuses = [];
  let focused = null, navigation, closed = 0, sequence = 0, timerId = 0, writes = 0;
  const state = {assessment: structuredClone(assessment), updatedAt: now(), isDemo: Boolean(assessment?.isDemo)};
  class Element {
    constructor(id = '', tag = 'DIV') { this.id = id; this.tagName = tag; this.value = ''; this.disabled = false; this.hidden = false; this.textContent = ''; this.dataset = {}; this.attributes = new Map(); this.listeners = new Map(); this.children = []; this.childNodes = []; this.validity = {badInput: false}; }
    addEventListener(name, callback) { const list = this.listeners.get(name) ?? []; list.push(callback); this.listeners.set(name, list); }
    dispatch(name, event = {}) { return Promise.all((this.listeners.get(name) ?? []).map((callback) => callback({target: this, currentTarget: this, preventDefault() {}, ...event}))); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    removeAttribute(name) { this.attributes.delete(name); }
    focus() { focused = this.id; }
    scrollIntoView() { this.scrolled = true; }
  }
  const ids = ['scenario-form','compare-scenario','reset-scenario','scenario-loan_amnt','scenario-annual_inc','scenario-dti','scenario-debt-mode','scenario-dti-field','scenario-fixed-debt-note','scenario-errors','scenario-feedback','error-scenario-loan_amnt','error-scenario-annual_inc','error-scenario-dti','comparison-content','comparison-announcement','baseline-summary','baseline-warning','lab-loading','lab-empty','lab-error','lab-error-message','lab-content','retry-lab','retry-metadata'];
  for (const id of ids) nodes.set(id, new Element(id, id === 'scenario-debt-mode' ? 'SELECT' : id.startsWith('scenario-') && ['loan_amnt','annual_inc','dti'].some((field) => id === 'scenario-' + field) ? 'INPUT' : 'DIV'));
  const form = nodes.get('scenario-form'); form.tagName = 'FORM';
  const button = nodes.get('compare-scenario'); button.disabled = true;
  button.childNodes = [{nodeType: 3, textContent: 'Compare scenario '}, {nodeType: 1, tagName: 'svg'}];
  const workspace = {
    storageMode,
    async get() { return get ? get(state) : structuredClone(state); },
    async clear() { state.assessment = null; writes++; },
    beginRequest() { throw new Error('Scenario must not clear the baseline.'); },
    saveAssessment() { throw new Error('Scenario must not persist or replace the baseline.'); },
    saveDraft() { throw new Error('Scenario must remain page-local.'); },
    close() { closed++; },
  };
  let readinessCalls = 0;
  const document = {visibilityState: 'visible', createElement: (tag) => new Element('', tag.toUpperCase()),
    addEventListener: (name, callback) => docEvents.set(name, callback)};
  const context = vm.createContext({
    assessApplication: async (request, options) => { calls.push({request: structuredClone(request), options}); return assess ? assess(request, options, state) : response('synthetic-scenario', 0.21); },
    validateAssessmentResponse: (value) => value,
    createWorkspace: async () => workspace, WORKSPACE_TTL_MS: 900000,
    initNavigation: (options) => { navigation = options; },
    baselineControls, buildScenario, compareAssessments,
    renderBaseline: (_doc, value) => rendered.push({type:'baseline', value: structuredClone(value)}),
    renderComparison: (_doc, baseline, scenario, comparison) => rendered.push({type:'comparison', baseline: structuredClone(baseline), scenario: structuredClone(scenario), comparison}),
    clearComparison: () => {},
    formatMoney: (value) => '$' + Number(value).toFixed(2), formatAssessmentTime: () => 'synthetic timestamp',
    byId: (id) => nodes.get(id) ?? null,
    text: (id, value) => { if (nodes.has(id)) nodes.get(id).textContent = value; },
    show: (id, visible = true) => { if (nodes.has(id)) nodes.get(id).hidden = !visible; },
    metadataStatus: (message, status) => statuses.push({message, status}),
    readReadiness: () => readiness ? readiness(++readinessCalls, state) : Promise.resolve(metadata()),
    workspaceLabel: () => {}, readableError: (error) => error.message,
    AbortController, Node:{TEXT_NODE:3}, structuredClone,
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now()])); } static now() { return now(); } },
    crypto:{randomUUID: uuid ?? (() => 'synthetic-scenario-request-' + (++sequence))},
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, {callback,delay}); return id; },
    clearTimeout: (id) => timers.delete(id),
    document, window:{addEventListener:(name, callback) => events.set(name, callback)},
  });
  const source = (await readFile(new URL('../../frontend/assets/js/stability.js', import.meta.url),'utf8')).replace(/^import .*;\s*$/gm,'');
  const execution = new vm.Script('(async () => {\n' + source + '\n})()', {filename:'stability.js'}).runInContext(context);
  return {execution,nodes,form,state,workspace,calls,rendered,statuses,timers,
    get focused(){return focused;},get navigation(){return navigation;},get closed(){return closed;},get writes(){return writes;},
    input: async (field,value) => { const node=nodes.get('scenario-'+field);node.value=value;await form.dispatch('input',{target:node}); },
    mode: async (value) => { const node=nodes.get('scenario-debt-mode');node.value=value;await form.dispatch('change',{target:node}); },
    event: async (name) => { await events.get(name)?.(); },
    documentEvent: async (name) => { await docEvents.get(name)?.(); },
    comparisons: () => rendered.filter(x=>x.type==='comparison'),
    label: () => button.childNodes[0].textContent.trim(),
  };
}

test('existing workflow baseline populates controls and a real request leaves it immutable and unpersisted', async () => {
  const h=await harness();await h.execution;const saved=structuredClone(h.state.assessment);
  assert.equal(h.nodes.get('scenario-loan_amnt').value,'15000');assert.equal(h.nodes.get('compare-scenario').disabled,false);
  await h.form.dispatch('submit');
  assert.equal(h.calls.length,1);assert.deepEqual(h.state.assessment,saved);assert.equal(h.writes,0);
  const sent=h.calls[0].request;assert.notEqual(sent.request_id,saved.request.request_id);
  delete sent.request_id;const expected={...saved.request};delete expected.request_id;assert.deepEqual(sent,expected);
  assert.equal(h.comparisons().length,1);assert.equal(h.focused,'comparison-content');assert.equal(h.nodes.get('comparison-content').hidden,false);
});
test('direct navigation without a baseline is empty and cannot manufacture a scenario', async () => {
  const h=await harness({assessment:null});await h.execution;await h.form.dispatch('submit');
  assert.equal(h.nodes.get('lab-empty').hidden,false);assert.equal(h.calls.length,0);assert.equal(h.nodes.get('compare-scenario').disabled,true);
});
test('income change delegates consistent DTI to the backend while leaving original bureau evidence intact', async () => {
  const h=await harness();await h.execution;await h.input('annual_inc','54000');await h.form.dispatch('submit');
  assert.equal(h.calls[0].request.dti,null);assert.equal(h.calls[0].request.existing_monthly_debt_usd,1000);
  assert.equal(h.calls[0].request.fico_range_low,680);assert.equal(h.state.assessment.request.annual_inc,60000);
});
test('explicit DTI replaces hypothetical obligations instead of adding old debt', async () => {
  const h=await harness();await h.execution;await h.mode('explicit-dti');await h.input('dti','30');await h.form.dispatch('submit');
  assert.equal(h.calls[0].request.dti,30);assert.equal(h.calls[0].request.existing_monthly_debt_usd,null);
  assert.equal(h.nodes.get('scenario-dti').disabled,false);
});
test('editing cancels pending inference and a late response cannot overwrite newer controls', async () => {
  const pending=deferred();const h=await harness({assess:()=>pending.promise});await h.execution;
  const submission=h.form.dispatch('submit');await settle();assert.equal(h.label(),'Comparing…');
  await h.input('loan_amnt','18000');assert.equal(h.calls[0].options.signal.aborted,true);
  pending.resolve(response('late'));await submission;
  assert.equal(h.comparisons().length,0);assert.equal(h.nodes.get('scenario-loan_amnt').value,'18000');assert.equal(h.label(),'Compare scenario');
});
test('newer submissions alone own the loading state and visible comparison', async () => {
  const first=deferred(),second=deferred();let calls=0;
  const h=await harness({assess:()=>++calls===1?first.promise:second.promise});await h.execution;
  const old=h.form.dispatch('submit');await settle();await h.input('loan_amnt','17000');
  const current=h.form.dispatch('submit');await settle();first.resolve(response('old'));await old;
  assert.equal(h.label(),'Comparing…');assert.equal(h.comparisons().length,0);
  second.resolve(response('new'));await current;
  assert.equal(h.comparisons().length,1);assert.equal(h.comparisons()[0].scenario.request.loan_amnt,17000);
});
test('reset aborts pending work, restores baseline controls and never clears the original assessment', async () => {
  const pending=deferred();const h=await harness({assess:()=>pending.promise});await h.execution;
  await h.input('loan_amnt','19000');const submission=h.form.dispatch('submit');await settle();
  await h.nodes.get('reset-scenario').dispatch('click');pending.resolve(response('late'));await submission;
  assert.equal(h.nodes.get('scenario-loan_amnt').value,'15000');assert.equal(h.comparisons().length,0);assert.equal(h.writes,0);
  assert.equal(h.state.assessment.response.assessment_id,'synthetic-original');
});
test('expired or replaced baseline during inference clears the lab rather than rendering a stale comparison', async () => {
  const pending=deferred();const h=await harness({assess:()=>pending.promise});await h.execution;
  const submission=h.form.dispatch('submit');await settle();h.state.assessment=null;
  pending.resolve(response());await submission;
  assert.equal(h.comparisons().length,0);assert.equal(h.nodes.get('lab-empty').hidden,false);
});
test('model readiness invalidation between comparison and inference prevents a mixed-version result', async () => {
  const h=await harness({readiness:async(call,state)=>{if(call===2){state.assessment=null;return {...metadata(),model_version:'changed-model'};}return metadata();}});
  await h.execution;await h.form.dispatch('submit');
  assert.equal(h.calls.length,0);assert.equal(h.nodes.get('lab-empty').hidden,false);
});
test('page exit closes the workspace before pending metadata can finish', async () => {
  const pending=deferred();const h=await harness({readiness:()=>pending.promise});await settle();
  await h.event('pagehide');assert.equal(h.closed,1);pending.resolve(metadata());await h.execution;
  assert.equal(h.rendered.length,0);assert.equal(h.timers.size,0);
});
test('offline saved baseline is clearly labeled and retry preserves typed hypothetical values', async () => {
  const h=await harness({readiness:async(call)=>{if(call===1)throw new Error('Synthetic unavailable backend.');return metadata();}});
  await h.execution;assert.equal(h.nodes.get('baseline-warning').hidden,false);assert.match(h.nodes.get('baseline-warning').textContent,/Previously verified.*synthetic timestamp/);
  assert.equal(h.nodes.get('compare-scenario').disabled,true);await h.input('loan_amnt','18000');
  await h.nodes.get('retry-metadata').dispatch('click');
  assert.equal(h.nodes.get('scenario-loan_amnt').value,'18000');assert.equal(h.nodes.get('compare-scenario').disabled,false);
});
test('invalid scenario focuses a linked field summary and makes no inference request', async () => {
  const h=await harness();await h.execution;await h.input('loan_amnt','-1');await h.form.dispatch('submit');
  assert.equal(h.calls.length,0);assert.equal(h.focused,'scenario-errors');assert.equal(h.nodes.get('scenario-loan_amnt').attributes.get('aria-invalid'),'true');
  const link=h.nodes.get('scenario-errors').children[1].children[0].children[0];await link.dispatch('click');
  assert.equal(h.focused,'scenario-loan_amnt');
});
test('withheld evidence stays null in the comparison while genuine finance remains present', async () => {
  const a=original();a.request.fico_range_low=null;a.response=response('original-withheld',null);
  const h=await harness({assessment:a,assess:async()=>response('scenario-withheld',null)});await h.execution;await h.form.dispatch('submit');
  assert.equal(h.calls[0].request.fico_range_low,null);assert.equal(h.comparisons()[0].comparison.riskDeltaPp,null);
  assert.equal(h.comparisons()[0].comparison.emiDeltaUsd,0);
});
test('request failure leaves no hypothetical outputs and restores actionable controls', async () => {
  const error=new Error('The backend took too long. Retry the assessment.');error.code='TIMEOUT';error.fieldErrors={};
  const h=await harness({assess:async()=>{throw error;}});await h.execution;await h.form.dispatch('submit');
  assert.equal(h.comparisons().length,0);assert.equal(h.nodes.get('comparison-content').hidden,true);
  assert.equal(h.nodes.get('compare-scenario').disabled,false);assert.equal(h.focused,'scenario-feedback');assert.match(h.nodes.get('scenario-feedback').textContent,/Retry the scenario comparison/);
  assert.equal(h.nodes.get('scenario-errors').hidden,true);
});
test('global clear during deferred readiness cannot resurrect the original or call inference', async () => {
  const pending=deferred();const h=await harness({readiness:async(call)=>call===2?pending.promise:metadata()});await h.execution;
  const submission=h.form.dispatch('submit');await settle();await h.navigation.onReset();
  pending.resolve(metadata());await submission;
  assert.equal(h.calls.length,0);assert.equal(h.nodes.get('lab-empty').hidden,false);assert.equal(h.state.assessment,null);
});
test('refresh restores original controls, not a previous hypothetical profile or result', async () => {
  const h=await harness();await h.execution;await h.input('loan_amnt','22000');await h.form.dispatch('submit');
  const refreshed=await harness({assessment:h.state.assessment});await refreshed.execution;
  assert.equal(refreshed.nodes.get('scenario-loan_amnt').value,'15000');assert.equal(refreshed.comparisons().length,0);
});
test('workspace expiry timer removes stale original and hypothetical displays', async () => {
  const h=await harness();await h.execution;await h.form.dispatch('submit');h.state.assessment=null;
  const timer=[...h.timers.values()][0];await timer.callback();
  assert.equal(h.nodes.get('lab-empty').hidden,false);assert.equal(h.nodes.get('comparison-content').hidden,true);
});


test('global clear removes hidden profile values and original DOM contents as well as scenario state', async () => {
  const h=await harness();await h.execution;await h.input('loan_amnt','22000');
  h.nodes.get('baseline-summary').append({textContent:'Synthetic financial details'});
  await h.navigation.onReset();
  assert.equal(h.nodes.get('scenario-loan_amnt').value,'');
  assert.equal(h.nodes.get('scenario-annual_inc').value,'');
  assert.equal(h.nodes.get('scenario-dti').value,'');
  assert.equal(h.nodes.get('baseline-summary').children.length,0);
  assert.equal(h.nodes.get('comparison-content').hidden,true);
});
test('unavailable secure request references show a safe error without calling or persisting a scenario', async () => {
  const h=await harness({uuid:()=>{throw new Error('Synthetic secure-context failure');}});await h.execution;
  await h.form.dispatch('submit');
  assert.equal(h.calls.length,0);assert.equal(h.writes,0);assert.equal(h.focused,'scenario-feedback');
  assert.match(h.nodes.get('scenario-feedback').textContent,/Secure request references are unavailable/);
});


test('recovered fictional-session baseline expires at its original absolute deadline, not a renewed raw-state lease', async () => {
  let clock=840000;const a=original();a.createdAt=0;
  const h=await harness({assessment:a,storageMode:'fictional-session',now:()=>clock});await h.execution;
  const timer=[...h.timers.values()][0];assert.equal(timer.delay,60000);
  clock=900000;await timer.callback();
  assert.equal(h.nodes.get('lab-empty').hidden,false);assert.equal(h.nodes.get('compare-scenario').disabled,true);
  assert.equal(h.timers.size,0);assert.equal(h.nodes.get('scenario-loan_amnt').value,'');
});
test('session expiry while inference is pending prevents the late hypothetical result from rendering', async () => {
  let clock=840000;const a=original();a.createdAt=0;const pending=deferred();
  const h=await harness({assessment:a,storageMode:'fictional-session',now:()=>clock,assess:()=>pending.promise});await h.execution;
  const submission=h.form.dispatch('submit');await settle();clock=900000;
  pending.resolve(response('expired-late'));await submission;
  assert.equal(h.comparisons().length,0);assert.equal(h.nodes.get('lab-empty').hidden,false);
});
