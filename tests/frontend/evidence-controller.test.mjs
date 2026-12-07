import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {ApiError, TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {buildEvidenceRequest, evidenceSignature, evidenceSource, getEvidencePriority} from '../../frontend/assets/js/evidence-api.js';

const TTL = 900000;
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return {promise, resolve, reject}; };
const settle = () => new Promise(resolve => setImmediate(resolve));
// Synthetic controller/HTTP fixtures only, never production model predictions or ranking evidence.
function original({now = Date.now(), request = {}} = {}) {
  return {request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-original-request', ...request},
    response: {schema_version: '1.0.0', assessment_id: 'synthetic-original-assessment',
      eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: []},
      risk: {status: 'AVAILABLE', predicted_chargeoff_probability: 0.125, risk_band: null,
        target_definition: TARGET_DEFINITION, model_version: 'synthetic-model', reason_codes: []},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 498.214647,
        existing_monthly_debt_usd: 1000, combined_burden_pct: 29.96429294, assumptions: ['Synthetic fixture.']},
      evidence: {missing_fields: [], warnings: []}, support: {in_distribution: true, warnings: []},
      next_action: 'CONTINUE_REVIEW', limitations: ['Synthetic historical-research fixture.']},
    createdAt: now, isDemo: true};
}
function originalState({now = Date.now(), assessment = original({now}), draft = null, isDemo = Boolean(assessment?.isDemo)} = {}) {
  return {assessment, draft, isDemo, revision: 1, pending: null, modelVersion: 'synthetic-model', updatedAt: now};
}
function draft(values = {}, debtMode = 'both') {
  return {values: {...Object.fromEntries(Object.entries(FICTIONAL_APPLICANT).map(([key, value]) => [key, String(value)])), ...values}, debtMode};
}
const metadata = () => ({model_loaded: true, model_version: 'synthetic-model', policy_version: 'demo-policy-v1'});
function priorityResponse(request, overrides = {}) {
  return {schema_version: '1.0.0', method: 'decision-impact-policy-v1', evidence_policy_version: 'evidence-impact-v1',
    model_version: 'synthetic-model', assessment_policy_version: 'demo-policy-v1',
    request_id: request.request_id, assessment_id: request.assessment_id, prediction_not_run: true,
    evidence_status: 'SUFFICIENT', risk_evidence_status: 'READY', affordability_status: 'COMPLETE',
    eligibility_status: 'PASS', emi_available: true, combined_burden_available: true,
    required_evidence_total: 9, required_evidence_present: 9, missing_fields: [], items: [],
    requirements: ['Synthetic deterministic evidence-policy fixture.'], limitations: ['Synthetic fixture, not measured model output.'],
    ...overrides};
}
function missingItem(field, rank, outputs = []) {
  return {field, evidence_name: field === 'annual_inc' ? 'Annual income' : 'FICO lower bound',
    issue_code: 'MISSING_REQUIRED_EVIDENCE', issue: 'Synthetic missing-evidence finding.', priority: 'BLOCKING', priority_rank: rank,
    reason: 'Synthetic required evidence blocks the stated outputs.',
    affected_outputs: [{output: 'HISTORICAL_RISK', effect: 'WITHHELD'}, ...outputs, {output: 'ILLUSTRATIVE_ELIGIBILITY', effect: 'REVIEW'}],
    next_action: 'Enter only known fictional evidence.', source: 'evidence-completeness', correction_field: field};
}
function http(status, payload, type = 'application/json') {
  return {status, ok: status >= 200 && status < 300, headers: {get: () => type}, json: async () => payload};
}

async function harness({saved = originalState(), readiness, transport, get, uuid, storageMode = 'shared-worker', now = () => Date.now()} = {}) {
  const nodes = new Map(), events = new Map(), docEvents = new Map(), timers = new Map();
  const calls = [], rendered = [], statuses = [], forbiddenWrites = [];
  let focused = null, navigation, closed = 0, writes = 0, serial = 0, timerId = 0, readinessCalls = 0, getCalls = 0, reloads = 0, clears = 0;
  const savedState = structuredClone(saved);
  class Element {
    constructor(id = '', tag = 'DIV') {
      this.id = id; this.tagName = tag; this.value = ''; this.disabled = false; this.hidden = false;
      this._text = ''; this.dataset = {}; this.attributes = new Map(); this.listeners = new Map(); this.children = [];
    }
    get textContent() { return this._text + this.children.map(child => child.textContent).join(' '); }
    set textContent(value) { this._text = String(value); this.children = []; }
    addEventListener(name, callback) { const listeners = this.listeners.get(name) ?? []; listeners.push(callback); this.listeners.set(name, listeners); }
    dispatch(name, event = {}) { return Promise.all((this.listeners.get(name) ?? []).map(callback => callback({target: this, currentTarget: this, preventDefault() {}, ...event}))); }
    append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
    replaceChildren(...children) { this._text = ''; this.children = []; this.append(...children); }
    remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    removeAttribute(name) { this.attributes.delete(name); }
    focus() { focused = this.id; }
  }
  const descendants = node => node.children.flatMap(child => [child, ...descendants(child)]);
  const ids = ['evidence-loading', 'evidence-empty', 'evidence-error', 'evidence-content', 'evidence-error-message',
    'retry-evidence', 'refresh-evidence', 'evidence-feedback', 'evidence-announcement', 'evidence-summary', 'evidence-list', 'evidence-context'];
  for (const id of ids) nodes.set(id, new Element(id));
  const byId = id => nodes.get(id) ?? [...nodes.values()].flatMap(descendants).find(node => node.id === id) ?? null;
  const workspace = {
    storageMode,
    async get() {
      if (get) return get(savedState, ++getCalls);
      getCalls++;
      if (now() - savedState.updatedAt >= TTL) Object.assign(savedState, originalState({now: now(), assessment: null, draft: null, isDemo: false}), {revision: 0, modelVersion: null});
      return structuredClone(savedState);
    },
    async clear() { writes++; Object.assign(savedState, {assessment: null, draft: null, pending: null, isDemo: false, modelVersion: null, revision: savedState.revision + 1, updatedAt: now()}); },
    close() { closed++; },
  };
  for (const name of ['saveAssessment', 'saveDraft', 'beginRequest', 'invalidate']) {
    workspace[name] = () => { forbiddenWrites.push(name); throw new Error('Evidence review must not persist or replace inputs.'); };
  }
  const document = {visibilityState: 'visible', createElement: tag => new Element('', tag.toUpperCase()),
    addEventListener: (name, callback) => { const list = docEvents.get(name) ?? []; list.push(callback); docEvents.set(name, list); }};
  const context = vm.createContext({
    initAlternatives: () => ({reset() {}, close() {}}),
    ApiError, buildEvidenceRequest, evidenceSignature, evidenceSource,
    getEvidencePriority: async (request, options) => getEvidencePriority(request, {...options, fetchImpl: async (path, fetchOptions) => {
      assert.equal(path, '/api/v1/evidence/priority');
      const call = {request: JSON.parse(fetchOptions.body), signal: fetchOptions.signal, fetchOptions}; calls.push(call);
      const payload = transport ? await transport(call.request, fetchOptions, savedState, calls.length) : priorityResponse(call.request);
      return payload && typeof payload.json === 'function' ? payload : http(200, payload);
    }}),
    renderEvidence: (_doc, value, options) => { rendered.push({response: structuredClone(value), options: structuredClone(options)}); nodes.get('evidence-summary').textContent = 'Synthetic rendered evidence'; },
    clearEvidence: () => { clears++; for (const id of ['evidence-summary', 'evidence-list', 'evidence-context', 'evidence-announcement']) nodes.get(id).replaceChildren(); nodes.get('evidence-content').hidden = true; },
    featureLabel: field => ({annual_inc: 'Annual income', fico_range_low: 'FICO lower bound'}[field] ?? field),
    createWorkspace: async () => workspace, WORKSPACE_TTL_MS: TTL,
    initNavigation: options => { navigation = options; },
    byId, text: (id, value) => { const node = byId(id); if (node) node.textContent = value; },
    show: (id, visible = true) => { const node = byId(id); if (node) node.hidden = !visible; },
    metadataStatus: (message, state) => statuses.push({message, state}),
    readReadiness: async () => readiness ? readiness(++readinessCalls, savedState) : (readinessCalls++, metadata()),
    workspaceLabel: () => {}, readableError: error => error.message,
    AbortController, structuredClone, document,
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [now()])); } static now() { return now(); } },
    crypto: uuid === null ? undefined : {randomUUID: uuid ?? (() => 'synthetic-evidence-request-' + (++serial))},
    setTimeout: (callback, delay) => { const id = ++timerId; timers.set(id, {callback, delay}); return id; },
    clearTimeout: id => timers.delete(id),
    window: {location: {reload: () => { reloads++; }}, addEventListener: (name, callback) => { const list = events.get(name) ?? []; list.push(callback); events.set(name, list); }},
  });
  const source = (await readFile(new URL('../../frontend/assets/js/evidence.js', import.meta.url), 'utf8')).replace(/^import .*;\s*$/gm, '');
  const execution = new vm.Script('(async () => {\n' + source + '\n})()', {filename: 'evidence.js'}).runInContext(context);
  return {execution, nodes, state: savedState, workspace, calls, rendered, statuses, timers, forbiddenWrites, byId,
    refresh: () => nodes.get('refresh-evidence').dispatch('click'), retry: () => nodes.get('retry-evidence').dispatch('click'),
    event: async (name, event = {}) => { for (const callback of events.get(name) ?? []) await callback(event); },
    documentEvent: async name => { for (const callback of docEvents.get(name) ?? []) await callback(); },
    descendants: id => descendants(nodes.get(id)),
    get focused() { return focused; }, get navigation() { return navigation; }, get closed() { return closed; },
    get writes() { return writes; }, get readinessCalls() { return readinessCalls; }, get reloads() { return reloads; }, get clears() { return clears; },
  };
}

test('saved assessment requests real-client evidence with context and leaves original profile untouched', async () => {
  const h = await harness(); const before = structuredClone(h.state); await h.execution;
  assert.equal(h.calls.length, 1); assert.deepEqual(h.calls[0].request.application, FICTIONAL_APPLICANT);
  assert.equal(h.calls[0].request.assessment_id, 'synthetic-original-assessment');
  assert.equal(h.calls[0].request.expected_model_version, 'synthetic-model');
  assert.equal(h.calls[0].request.expected_policy_version, 'demo-policy-v1');
  assert.equal(h.nodes.get('evidence-content').hidden, false); assert.equal(h.rendered.length, 1);
  assert.equal(h.rendered[0].options.draft, false); assert.deepEqual(h.state, before);
  assert.equal(h.writes, 0); assert.deepEqual(h.forbiddenWrites, []);
  assert.equal(h.calls[0].fetchOptions.credentials, 'omit'); assert.equal(h.calls[0].fetchOptions.cache, 'no-store');
});
test('direct load without original or draft is empty and cannot invent a ranking', async () => {
  const h = await harness({saved: originalState({assessment: null})}); await h.execution;
  assert.equal(h.nodes.get('evidence-empty').hidden, false); assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0);
  assert.match(h.nodes.get('evidence-announcement').textContent, /No original assessment or draft/);
});
test('valid partial draft sends null unknowns and renders withheld evidence without pretending an assessment ran', async () => {
  const saved = originalState({assessment: null, draft: draft({annual_inc: '', fico_range_low: ''}), isDemo: false});
  const h = await harness({saved, transport: request => priorityResponse(request, {evidence_status: 'NEEDS_EVIDENCE',
    risk_evidence_status: 'WITHHELD', eligibility_status: 'REVIEW', affordability_status: 'INCOMPLETE',
    combined_burden_available: false, required_evidence_present: 7, missing_fields: ['annual_inc', 'fico_range_low'],
    items: [missingItem('annual_inc', 1, [{output: 'COMBINED_BURDEN', effect: 'UNAVAILABLE'}]), missingItem('fico_range_low', 2)]})});
  await h.execution;
  assert.equal(h.calls[0].request.application.annual_inc, null); assert.equal(h.calls[0].request.application.fico_range_low, null);
  assert.equal(h.calls[0].request.assessment_id, null); assert.equal(h.rendered[0].options.draft, true);
  assert.equal(h.rendered[0].response.risk_evidence_status, 'WITHHELD'); assert.equal(h.writes, 0);
});
test('invalid original draft focuses field correction without POST and recovers after factual correction', async () => {
  const h = await harness({saved: originalState({assessment: null, draft: draft({annual_inc: '-1'}), isDemo: false})}); await h.execution;
  assert.equal(h.calls.length, 0); assert.equal(h.readinessCalls, 0); assert.equal(h.focused, 'evidence-error');
  assert.equal(h.statuses.at(-1).message, 'Input corrections needed'); assert.equal(h.statuses.at(-1).state, 'unavailable');
  assert.equal(h.rendered.length, 0);
  const details = h.byId('evidence-validation-details'); assert.ok(details);
  const link = h.descendants('evidence-error').find(node => node.tagName === 'A');
  assert.equal(link.href, 'assessment.html#annual_inc');
  h.state.draft.values.annual_inc = '60000'; h.state.revision++;
  await h.refresh(); assert.equal(h.calls.length, 1); assert.equal(h.byId('evidence-validation-details'), null);
  assert.equal(h.nodes.get('evidence-content').hidden, false);
});
test('known zero obligations and bureau counts remain exact typed zeroes', async () => {
  const h = await harness({saved: originalState({assessment: null, isDemo: false,
    draft: draft({dti: '0', existing_monthly_debt_usd: '0', delinq_2yrs: '0', inq_last_6mths: '0', open_acc: '0'})})});
  await h.execution; const sent = h.calls[0].request.application;
  for (const field of ['dti', 'existing_monthly_debt_usd', 'delinq_2yrs', 'inq_last_6mths', 'open_acc']) assert.equal(sent[field], 0);
  assert.equal(h.rendered.length, 1); assert.equal(h.writes, 0);
});
test('a newer refresh aborts the previous request and only the newest response may render', async () => {
  const pending = deferred(); const h = await harness({transport: (request, _options, _state, count) => count === 1 ? pending.promise : priorityResponse(request)});
  await settle(); assert.equal(h.calls.length, 1);
  const firstRequest = h.calls[0].request; await h.refresh();
  assert.equal(h.calls[0].signal.aborted, true); assert.equal(h.calls.length, 2); assert.equal(h.rendered.length, 1);
  assert.equal(h.rendered[0].response.request_id, h.calls[1].request.request_id);
  pending.resolve(priorityResponse(firstRequest)); await h.execution;
  assert.equal(h.rendered.length, 1); assert.equal(h.nodes.get('evidence-content').hidden, false);
});
test('a newer readiness refresh alone can proceed to evidence after the earlier status request resolves', async () => {
  const pending = deferred(); const h = await harness({readiness: async count => count === 1 ? pending.promise : metadata()});
  await settle(); await h.refresh(); assert.equal(h.calls.length, 1); assert.equal(h.rendered.length, 1);
  pending.resolve(metadata()); await h.execution;
  assert.equal(h.calls.length, 1); assert.equal(h.rendered.length, 1); assert.equal(h.nodes.get('evidence-content').hidden, false);
});
test('global clear while readiness is pending cannot resurrect a profile or request evidence', async () => {
  const pending = deferred(); const h = await harness({readiness: () => pending.promise}); await settle();
  await h.navigation.onReset(); pending.resolve(metadata()); await h.execution;
  assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0); assert.equal(h.nodes.get('evidence-empty').hidden, false);
  assert.equal(h.state.assessment, null); assert.equal(h.writes, 1); assert.deepEqual(h.forbiddenWrites, []);
});
test('global clear during a pending evidence request aborts it and removes visible and hidden evidence state', async () => {
  const pending = deferred(); const h = await harness({transport: () => pending.promise}); await settle();
  h.nodes.get('evidence-summary').textContent = 'Synthetic private test evidence';
  await h.navigation.onReset(); pending.resolve(priorityResponse(h.calls[0].request)); await h.execution;
  assert.equal(h.calls[0].signal.aborted, true); assert.equal(h.rendered.length, 0);
  assert.equal(h.nodes.get('evidence-summary').textContent, ''); assert.equal(h.nodes.get('evidence-content').hidden, true);
  assert.equal(h.nodes.get('evidence-empty').hidden, false); assert.equal(h.writes, 1);
});
test('source edits during readiness prevent an evidence POST against a replaced profile', async () => {
  const h = await harness({readiness: async (_count, state) => { state.assessment.request.loan_amnt = 12000; state.revision++; return metadata(); }});
  await h.execution; assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0);
  assert.equal(h.nodes.get('evidence-empty').hidden, false); assert.match(h.nodes.get('evidence-announcement').textContent, /changed while loading/);
});
test('source replacement during the request clears rather than accepting a stale correlated response', async () => {
  const pending = deferred(); const h = await harness({transport: () => pending.promise}); await settle();
  h.state.assessment.request.loan_amnt = 12000; h.state.revision++;
  pending.resolve(priorityResponse(h.calls[0].request)); await h.execution;
  assert.equal(h.rendered.length, 0); assert.equal(h.nodes.get('evidence-empty').hidden, false);
  assert.match(h.nodes.get('evidence-announcement').textContent, /expired or changed/);
});
test('fictional fallback expiry uses the original absolute deadline and removes earlier findings', async () => {
  let clock = 840000; const saved = originalState({now: clock, assessment: original({now: 0})});
  const h = await harness({saved, storageMode: 'fictional-session', now: () => clock}); await h.execution;
  assert.equal(h.rendered.length, 1); const timer = [...h.timers.values()][0]; assert.equal(timer.delay, 60000);
  clock = 900000; await timer.callback();
  assert.equal(h.nodes.get('evidence-empty').hidden, false); assert.equal(h.nodes.get('evidence-summary').textContent, '');
  assert.equal(h.timers.size, 0); assert.equal(h.writes, 0);
});
test('an already expired fictional fallback never sends a new evidence request', async () => {
  const saved = originalState({now: 900000, assessment: original({now: 0})});
  const h = await harness({saved, storageMode: 'fictional-session', now: () => 900000}); await h.execution;
  assert.equal(h.calls.length, 0); assert.equal(h.nodes.get('evidence-empty').hidden, false);
});
test('fallback expiry while inference-independent evidence is pending rejects the late result', async () => {
  let clock = 840000; const pending = deferred();
  const h = await harness({saved: originalState({now: clock, assessment: original({now: 0})}), storageMode: 'fictional-session', now: () => clock, transport: () => pending.promise});
  await settle(); clock = 900000; pending.resolve(priorityResponse(h.calls[0].request)); await h.execution;
  assert.equal(h.rendered.length, 0); assert.equal(h.nodes.get('evidence-empty').hidden, false);
});
test('volatile worker expiry is checked on the lease and never treated as restored evidence', async () => {
  let clock = 0; const h = await harness({saved: originalState({now: clock}), now: () => clock}); await h.execution;
  const timer = [...h.timers.values()][0]; clock = TTL; await timer.callback();
  assert.equal(h.nodes.get('evidence-empty').hidden, false); assert.equal(h.nodes.get('evidence-content').hidden, true);
  assert.equal(h.nodes.get('evidence-summary').textContent, '');
});
test('unavailable backend displays a focused error without saved rankings and retry requests a fresh review', async () => {
  const h = await harness({transport: (request, _opts, _state, count) => count === 1 ? http(503, {error: {code: 'MODEL_UNAVAILABLE'}}) : priorityResponse(request)});
  await h.execution; assert.equal(h.rendered.length, 0); assert.equal(h.focused, 'evidence-error');
  assert.match(h.nodes.get('evidence-error-message').textContent, /unavailable/); assert.equal(h.nodes.get('evidence-content').hidden, true);
  assert.equal(h.statuses.at(-1).state, 'unavailable'); await h.retry();
  assert.equal(h.rendered.length, 1); assert.equal(h.nodes.get('evidence-content').hidden, false);
});
test('timeout has an evidence-specific retry message and no empty validation list', async () => {
  const h = await harness({transport: (_request, _opts, _state, count) => {
    if (count === 1) throw new ApiError('Synthetic generic timeout.', {code: 'TIMEOUT'});
    return priorityResponse(_request);
  }}); await h.execution;
  assert.match(h.nodes.get('evidence-error-message').textContent, /Retry the evidence review/);
  assert.equal(h.byId('evidence-validation-details'), null); assert.equal(h.rendered.length, 0);
  assert.deepEqual(h.statuses.at(-1), {message: 'Evidence check not completed', state: 'unavailable'});
  await h.retry(); assert.equal(h.rendered.length, 1);
});
test('malformed successful payload is rejected by the real client validator and retry can recover', async () => {
  const h = await harness({transport: (request, _opts, _state, count) => count === 1 ? {...priorityResponse(request), method: 'invented-method'} : priorityResponse(request)});
  await h.execution; assert.equal(h.rendered.length, 0); assert.match(h.nodes.get('evidence-error-message').textContent, /unsupported evidence response/);
  await h.retry(); assert.equal(h.rendered.length, 1);
});
test('422 stays an error and exposes safe links to original input corrections', async () => {
  const h = await harness({transport: () => http(422, {detail: [{loc: ['body', 'application', 'annual_inc'], msg: '<script>unsafe server detail</script>'}]})});
  await h.execution; assert.equal(h.rendered.length, 0); assert.equal(h.nodes.get('evidence-error').hidden, false);
  assert.match(h.nodes.get('evidence-error-message').textContent, /API rejected/);
  const links = h.descendants('evidence-error').filter(node => node.tagName === 'A');
  assert.equal(links.length, 1); assert.equal(links[0].href, 'assessment.html#annual_inc');
  assert.match(links[0].textContent, /Annual income/); assert.equal(h.descendants('evidence-error').filter(node => node.tagName === 'SCRIPT').length, 0);
});
test('a response for a different request cannot appear as current evidence', async () => {
  const h = await harness({transport: request => priorityResponse(request, {request_id: 'synthetic-other-request'})}); await h.execution;
  assert.equal(h.rendered.length, 0); assert.match(h.nodes.get('evidence-error-message').textContent, /different request/);
});
test('model or policy mismatch between saved assessment and readiness prevents an evidence request', async () => {
  const h = await harness({readiness: async () => ({...metadata(), policy_version: 'synthetic-new-policy'})}); await h.execution;
  assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0); assert.match(h.nodes.get('evidence-error-message').textContent, /no longer current/);
});
test('page exit before readiness finishes closes the workspace and never calls the evidence endpoint', async () => {
  const pending = deferred(); const h = await harness({readiness: () => pending.promise}); await settle();
  await h.event('pagehide'); pending.resolve(metadata()); await h.execution;
  assert.equal(h.closed, 1); assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0); assert.equal(h.timers.size, 0);
});
test('page exit aborts an active evidence request and late success never restores hidden content', async () => {
  const pending = deferred(); const h = await harness({transport: () => pending.promise}); await settle();
  await h.event('pagehide'); pending.resolve(priorityResponse(h.calls[0].request)); await h.execution;
  assert.equal(h.calls[0].signal.aborted, true); assert.equal(h.closed, 1); assert.equal(h.rendered.length, 0);
  assert.equal(h.nodes.get('evidence-summary').textContent, ''); assert.equal(h.timers.size, 0);
});
test('returning from browser cache reloads instead of silently restoring an old evidence page', async () => {
  const h = await harness(); await h.execution; await h.event('pageshow', {persisted: true}); assert.equal(h.reloads, 1);
});
test('visibility recovery checks source identity and clears evidence after another page edits it', async () => {
  const h = await harness(); await h.execution; h.state.assessment = null; h.state.revision++;
  await h.documentEvent('visibilitychange'); await settle(); assert.equal(h.nodes.get('evidence-empty').hidden, false);
  assert.equal(h.nodes.get('evidence-summary').textContent, ''); assert.equal(h.writes, 0);
});
test('missing secure request identifiers fail safely without a POST or persistence write', async () => {
  const h = await harness({uuid: null}); await h.execution; assert.equal(h.calls.length, 0); assert.equal(h.rendered.length, 0);
  assert.match(h.nodes.get('evidence-error-message').textContent, /Secure request references/); assert.equal(h.writes, 0);
});
