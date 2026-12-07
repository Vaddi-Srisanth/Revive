import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {MODEL_FEATURES, FICTIONAL_APPLICANT, featureLabel, serializeApplication} from '../../frontend/assets/js/loan-contract.js';

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return {promise, resolve, reject}; };
const settle = () => new Promise((resolve) => setImmediate(resolve));
const demoDraft = () => ({values: Object.fromEntries(Object.entries(FICTIONAL_APPLICANT).map(([key, value]) => [key, String(value)])), debtMode: 'both'});
const metadata = (version = 'synthetic-model') => ({model_version: version, model_loaded: true, supported_term_months: [36], currency: 'USD', illustrative_apr: 0.12, illustrative_max_burden_pct: 40, cohort: 'Synthetic controller test cohort.', limitations: [], support: null});

// Run the actual page-controller source. Only browser surfaces and transport are injected;
// deferred operations reproduce event ordering without a browser or a new dependency.
async function harness({page = 'assessment', hash = '', initialDraft = null, available = true,
  get, saveDraft, saveAssessment, assess, readiness} = {}) {
  const fields = [...MODEL_FEATURES, 'existing_monthly_debt_usd', 'term_months'];
  const nodes = new Map(), events = new Map(), assignments = [], replacements = [], renders = [], statuses = [];
  let focused = null, navigation, requestCounter = 0, closed = 0;
  const state = {draft: initialDraft, assessment: null, isDemo: false};
  class Element {
    constructor(id = '', tag = 'DIV') { this.id = id; this.tagName = tag; this.value = ''; this.disabled = false; this.hidden = false; this.textContent = ''; this.dataset = {}; this.attributes = new Map(); this.listeners = new Map(); this.children = []; this.childNodes = []; this.validity = {badInput: false}; }
    addEventListener(name, callback) { const callbacks = this.listeners.get(name) ?? []; callbacks.push(callback); this.listeners.set(name, callbacks); }
    dispatch(name, event = {}) { return Promise.all((this.listeners.get(name) ?? []).map((callback) => callback({target: this, currentTarget: this, preventDefault() {}, ...event}))); }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = [...children]; }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    removeAttribute(name) { this.attributes.delete(name); }
    focus() { focused = this.id; }
    scrollIntoView() { this.scrolled = true; }
    contains(node) { return fields.includes(node.id); }
    get options() { return this.children; }
  }
  const ids = [...fields, 'assessment-form', 'submit-assessment', 'form-feedback', 'form-errors', 'debt-mode', 'debt-field', 'dti-field', 'load-demo', 'retry-metadata', 'support-note', 'inline-results', 'inline-results-body', 'inline-results-announcement', 'workspace-mode', 'metadata-status', 'meta-model', 'meta-term', 'meta-currency', 'meta-apr', 'meta-burden', 'meta-cohort', 'meta-limitations', ...fields.map((field) => `error-${field}`)];
  for (const id of ids) nodes.set(id, new Element(id, ['emp_length', 'home_ownership', 'purpose', 'debt-mode'].includes(id) ? 'SELECT' : fields.includes(id) ? 'INPUT' : 'DIV'));
  const form = nodes.get('assessment-form'); form.tagName = 'FORM';
  form.elements = {namedItem: (field) => nodes.get(field)};
  form.reset = () => { for (const field of fields) nodes.get(field).value = field === 'term_months' ? '36' : ''; };
  nodes.get('term_months').value = '36'; nodes.get('debt-mode').value = 'debt';
  nodes.get('inline-results').hidden = true;
  const button = nodes.get('submit-assessment'); button.disabled = true;
  button.childNodes = [{nodeType: 3, textContent: 'Run assessment '}, {nodeType: 1, tagName: 'svg'}];
  const workspace = {
    available,
    async get() { return get ? get(state) : structuredClone(state); },
    async saveDraft(draft, options) { state.draft = structuredClone(draft); state.isDemo = options.isDemo; state.assessment = null; return saveDraft?.(draft, options, state); },
    async clear() { state.draft = null; state.assessment = null; state.isDemo = false; },
    async beginRequest(requestId) { return {revision: 1, requestId}; },
    async saveAssessment(request, response, options) {
      if (saveAssessment) return saveAssessment(request, response, options, state);
      state.assessment = {request, response, isDemo: options.isDemo, createdAt: 1}; return true;
    },
    close() { closed++; },
  };
  const location = {pathname: `/${page}.html`, search: '', hash, assign: (path) => assignments.push(path)};
  const context = vm.createContext({
    MODEL_FEATURES, featureLabel, serializeApplication, AbortController, Node: {TEXT_NODE: 3},
    crypto: {randomUUID: () => `synthetic-controller-${++requestCounter}`},
    createWorkspace: async () => workspace,
    assessApplication: assess ?? (async () => ({synthetic: true})),
    readReadiness: readiness ?? (async () => metadata()),
    initNavigation: (options) => { navigation = options; },
    renderInlineAssessment: (_container, assessment) => renders.push(assessment),
    byId: (id) => nodes.get(id) ?? null,
    text: (id, value) => { if (nodes.has(id)) nodes.get(id).textContent = value; },
    show: (id, visible = true) => { if (nodes.has(id)) nodes.get(id).hidden = !visible; },
    list: () => {}, demoDraft,
    metadataStatus: (message, status) => statuses.push({message, status}),
    workspaceLabel: (isDemo) => { nodes.get('workspace-mode').textContent = isDemo ? 'demo' : 'manual'; },
    readableError: (error) => error.message,
    document: {createElement: (tag) => new Element('', tag.toUpperCase())},
    window: {addEventListener: (name, callback) => { const callbacks = events.get(name) ?? []; callbacks.push(callback); events.set(name, callbacks); }},
    location, history: {replaceState: (value, title, path) => { replacements.push({value, title, path}); location.hash = ''; }},
  });
  const source = (await readFile(new URL(`../../frontend/assets/js/${page}.js`, import.meta.url), 'utf8')).replace(/^import .*;\s*$/gm, '');
  const execution = new vm.Script(`(async () => {\n${source}\n})()`, {filename: `${page}.js`}).runInContext(context);
  return {execution, nodes, form, workspace, state, location, assignments, replacements, renders, statuses,
    get focused() { return focused; }, get navigation() { return navigation; }, get closed() { return closed; },
    async event(name, event = {}) { for (const callback of events.get(name) ?? []) await callback(event); },
    label: () => button.childNodes[0].textContent.trim(),
  };
}

test('demo URL command is consumed once and cannot overwrite an edited draft on refresh', async () => {
  const saving = deferred(); let saves = 0;
  const h = await harness({hash: '#fictional-demo', saveDraft: () => ++saves === 1 ? saving.promise : undefined});
  await settle();
  assert.equal(h.location.hash, ''); assert.equal(h.replacements.length, 1);
  assert.equal(h.replacements[0].value, null); assert.equal(h.replacements[0].path, '/assessment.html');
  assert.equal(h.nodes.get('loan_amnt').value, '15000');
  h.nodes.get('loan_amnt').value = '17421';
  await h.form.dispatch('input', {target: h.nodes.get('loan_amnt')});
  saving.resolve(); await h.execution;
  assert.match(h.nodes.get('form-feedback').textContent, /Inputs changed/);
  const refreshed = await harness({initialDraft: h.state.draft, hash: h.location.hash}); await refreshed.execution;
  assert.equal(refreshed.nodes.get('loan_amnt').value, '17421'); assert.equal(refreshed.replacements.length, 0);
  await h.navigation.onReset();
  const afterReset = await harness({initialDraft: h.state.draft, hash: h.location.hash}); await afterReset.execution;
  assert.equal(afterReset.nodes.get('loan_amnt').value, '');
});

test('pagehide release is registered before restore and metadata await; first edits win over late restoration', async () => {
  const restoring = deferred(), loadingMetadata = deferred();
  const h = await harness({get: () => restoring.promise, readiness: () => loadingMetadata.promise});
  await settle();
  assert.equal(h.nodes.get('submit-assessment').disabled, false);
  h.nodes.get('loan_amnt').value = '17421'; await h.form.dispatch('input', {target: h.nodes.get('loan_amnt')});
  restoring.resolve({draft: demoDraft(), isDemo: true, assessment: null}); await settle();
  assert.equal(h.nodes.get('loan_amnt').value, '17421');
  await h.event('pagehide'); assert.equal(h.closed, 1);
  loadingMetadata.resolve(metadata()); await h.execution;
});

test('a newer submission owns navigation and loading state even while an older save is pending', async () => {
  const firstApi = deferred(), secondApi = deferred(), firstSave = deferred(); let calls = 0, saves = 0;
  const h = await harness({assess: () => ++calls === 1 ? firstApi.promise : secondApi.promise,
    saveAssessment: () => ++saves === 1 ? firstSave.promise : true});
  await h.execution;
  const a = h.form.dispatch('submit'); await settle();
  assert.equal(h.label(), 'Assessing…'); assert.equal(h.nodes.get('submit-assessment').disabled, true);
  firstApi.resolve({synthetic: 'first'}); await settle(); assert.equal(saves, 1);
  const b = h.form.dispatch('submit'); await settle(); assert.equal(calls, 2);
  firstSave.resolve(true); await a;
  assert.equal(h.assignments.length, 0); assert.equal(h.label(), 'Assessing…');
  assert.equal(h.nodes.get('submit-assessment').disabled, true);
  assert.match(h.nodes.get('form-feedback').textContent, /Assessing with/);
  secondApi.resolve({synthetic: 'second'}); await b;
  assert.deepEqual(h.assignments, ['results.html']); assert.equal(h.label(), 'Run assessment');
});

test('editing cancels a pending request and its late completion cannot restore loading or navigate', async () => {
  const api = deferred(); let signal;
  const h = await harness({assess: (_request, options) => { signal = options.signal; return api.promise; }}); await h.execution;
  const job = h.form.dispatch('submit'); await settle();
  h.nodes.get('loan_amnt').value = '17421'; await h.form.dispatch('input', {target: h.nodes.get('loan_amnt')});
  assert.equal(signal.aborted, true); assert.equal(h.label(), 'Run assessment');
  api.resolve({synthetic: true}); await job;
  assert.equal(h.assignments.length, 0); assert.match(h.nodes.get('form-feedback').textContent, /Inputs changed/);
});

test('inline manual results receive focus and a late inline read cannot render after edits', async () => {
  const h = await harness({available: false}); await h.execution;
  await h.form.dispatch('submit');
  assert.equal(h.renders.length, 1); assert.equal(h.focused, 'inline-results');
  assert.equal(h.nodes.get('inline-results').hidden, false);
  const late = deferred(); let reads = 0;
  const delayed = await harness({available: false, get: (state) => ++reads === 1 ? structuredClone(state) : late.promise}); await delayed.execution;
  const job = delayed.form.dispatch('submit'); await settle();
  const old = structuredClone(delayed.state);
  delayed.nodes.get('loan_amnt').value = '17421'; await delayed.form.dispatch('input', {target: delayed.nodes.get('loan_amnt')});
  late.resolve(old); await job;
  assert.equal(delayed.renders.length, 0); assert.equal(delayed.focused, null);
});

test('pagehide aborts pending API work while slow metadata does not block form controls', async () => {
  const api = deferred(), loadingMetadata = deferred(); let signal;
  const h = await harness({readiness: () => loadingMetadata.promise, assess: (_request, options) => {signal = options.signal; return api.promise;}});
  await settle(); assert.equal(h.nodes.get('submit-assessment').disabled, false);
  const job = h.form.dispatch('submit'); await settle();
  await h.event('pagehide'); assert.equal(h.closed, 1); assert.equal(signal.aborted, true);
  api.resolve({synthetic: true}); loadingMetadata.resolve(metadata()); await job; await h.execution;
  assert.equal(h.assignments.length, 0);
});

test('superseded metadata errors cannot replace current readiness state or model version', async () => {
  const first = deferred(), second = deferred(); let calls = 0, version;
  const h = await harness({readiness: () => ++calls === 1 ? first.promise : second.promise,
    assess: async (_request, options) => {version = options.expectedModelVersion; return {synthetic: true};}});
  await settle(); const retry = h.nodes.get('retry-metadata').dispatch('click');
  second.resolve(metadata('new-model')); await retry;
  const stale = new Error('Superseded metadata'); stale.code = 'STALE_READINESS'; first.reject(stale); await h.execution;
  assert.equal(h.statuses.length, 0);
  await h.form.dispatch('submit'); assert.equal(version, 'new-model');
});

test('overview releases during slow metadata and reset cancels a pending demo navigation', async () => {
  const loadingMetadata = deferred(), saving = deferred();
  const h = await harness({page: 'overview', readiness: () => loadingMetadata.promise, saveDraft: () => saving.promise});
  await settle(); const load = h.nodes.get('load-demo').dispatch('click'); await settle();
  await h.navigation.onReset(); saving.resolve(); await load;
  assert.equal(h.assignments.length, 0); assert.equal(h.nodes.get('load-demo').disabled, false);
  await h.event('pagehide'); assert.equal(h.closed, 1);
  loadingMetadata.resolve(metadata()); await h.execution;
});

test('model version or availability changes clear current inline results; same-version refresh preserves them', async () => {
  let version = 'synthetic-old';
  const h = await harness({available: false,
    readiness: async () => ({...metadata(version), model_loaded: version !== null}),
    assess: async () => ({risk: {model_version: version}})});
  await h.execution; await h.form.dispatch('submit');
  assert.equal(h.nodes.get('inline-results').hidden, false);
  await h.nodes.get('retry-metadata').dispatch('click');
  assert.equal(h.nodes.get('inline-results').hidden, false);
  for (const next of ['synthetic-new', null]) {
    version = next;
    await h.nodes.get('retry-metadata').dispatch('click');
    assert.equal(h.nodes.get('inline-results').hidden, true);
    assert.equal(h.nodes.get('inline-results-announcement').textContent, '');
    assert.match(h.nodes.get('form-feedback').textContent, /model availability or version changed/);
    assert.equal(h.label(), 'Run assessment');
    if (version !== null) { await h.form.dispatch('submit'); assert.equal(h.nodes.get('inline-results').hidden, false); }
  }
});

test('changed or initially resolved model readiness cancels active assessments and rejects late completion', async () => {
  for (const initiallyPending of [false, true]) {
    const api = deferred(), firstMetadata = deferred(); let version = 'synthetic-old', signal;
    const h = await harness({available: false,
      readiness: () => initiallyPending ? firstMetadata.promise : Promise.resolve(metadata(version)),
      assess: (_request, options) => { signal = options.signal; return api.promise; }});
    if (initiallyPending) await settle(); else await h.execution;
    const job = h.form.dispatch('submit'); await settle();
    if (initiallyPending) { firstMetadata.resolve(metadata(version)); await h.execution; }
    else { version = 'synthetic-new'; await h.nodes.get('retry-metadata').dispatch('click'); }
    assert.equal(signal.aborted, true); assert.equal(h.label(), 'Run assessment');
    api.resolve({risk: {model_version: 'synthetic-old'}}); await job;
    assert.equal(h.renders.length, 0); assert.equal(h.assignments.length, 0);
    assert.match(h.nodes.get('form-feedback').textContent, /model availability or version changed/);
  }
});


test('monthly debt automatically displays DTI and keeps server derivation authoritative', async () => {
  let request;
  const h = await harness({assess: async (value) => { request = value; return {synthetic: true}; }});
  await h.execution;
  const edit = async (field, value) => {
    h.nodes.get(field).value = value;
    await h.form.dispatch('input', {target: h.nodes.get(field)});
  };
  await edit('annual_inc', '60000'); await edit('existing_monthly_debt_usd', '1000');
  assert.equal(h.nodes.get('dti').value, '20');
  assert.equal(h.nodes.get('dti').readOnly, true);
  assert.equal(h.nodes.get('dti-field').hidden, false);
  await edit('annual_inc', '120000'); assert.equal(h.nodes.get('dti').value, '10');
  await edit('existing_monthly_debt_usd', '0'); assert.equal(h.nodes.get('dti').value, '0');
  for (const invalid of ['', '0', '-1', 'Infinity']) {
    await edit('annual_inc', invalid); assert.equal(h.nodes.get('dti').value, '');
  }
  await edit('annual_inc', '60000'); await edit('existing_monthly_debt_usd', '1000');
  assert.equal(h.state.draft.values.dti, '20');
  await h.form.dispatch('submit');
  assert.equal(request.dti, null);
  assert.equal(request.existing_monthly_debt_usd, 1000);
  h.nodes.get('debt-mode').value = 'dti';
  await h.form.dispatch('change', {target: h.nodes.get('debt-mode')});
  assert.equal(h.nodes.get('dti').readOnly, false);
});


test('fictional demo also shows automatic DTI while preserving its exact request', async () => {
  let request;
  const h = await harness({assess: async (value) => { request = value; return {synthetic: true}; }});
  await h.execution; await h.nodes.get('load-demo').dispatch('click');
  assert.equal(h.nodes.get('debt-mode').value, 'debt');
  assert.equal(h.nodes.get('dti').value, '20');
  assert.equal(h.nodes.get('dti').readOnly, true);
  await h.form.dispatch('submit');
  assert.equal(request.dti, 20); assert.equal(request.existing_monthly_debt_usd, 1000);
});
