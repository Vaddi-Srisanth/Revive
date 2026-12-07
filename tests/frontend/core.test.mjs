import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {MODEL_FEATURES, FICTIONAL_APPLICANT, serializeApplication, isExactFictionalApplicant} from "../../frontend/assets/js/loan-contract.js";
import {ApiError, fetchJSON, getHealth, getMetadata, assessApplication, validateAssessmentResponse, TARGET_DEFINITION} from "../../frontend/assets/js/api-client.js";
import {WorkspaceStore, WorkspaceConnections, WORKSPACE_TTL_MS} from "../../frontend/assets/js/workspace-worker.js";
import {createWorkspace, TOKEN_STORAGE_KEY, DEMO_STORAGE_KEY} from "../../frontend/assets/js/workspace.js";
import {readReadiness} from "../../frontend/assets/js/ui-components.js";

// Synthetic transport fixtures belong only to tests; production always calls the real API.
const response = () => ({
  schema_version: "1.0.0", assessment_id: "synthetic-assessment",
  eligibility: {status: "PASS", policy_version: "synthetic-policy", checks: [{code: "TERM", result: "PASS", explanation: "Synthetic test check."}]},
  risk: {status: "AVAILABLE", predicted_chargeoff_probability: 0.125, risk_band: null,
    target_definition: TARGET_DEFINITION, model_version: "synthetic-model", reason_codes: []},
  affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 498.21,
    existing_monthly_debt_usd: 1000, combined_burden_pct: 29.96, assumptions: ["Synthetic test fixture."]},
  evidence: {missing_fields: [], warnings: []}, support: {in_distribution: null, warnings: []},
  next_action: "CONTINUE_REVIEW", limitations: ["Fictional test fixture, not a measured result."],
});
const health = () => ({status: "ok", service: "revive-api", model_loaded: true, model_version: "synthetic-model", policy_version: "synthetic-policy"});
const metadata = () => ({...health(), target_definition: TARGET_DEFINITION, cohort: "Synthetic cohort fixture.",
  supported_term_months: [36], currency: "USD", model_features: [...MODEL_FEATURES],
  feature_units: Object.fromEntries(MODEL_FEATURES.map((field, index) => [field, ["USD", "USD/year", "percentage points", "category", "category", "category", "FICO points", "count", "percentage points", "count", "count"][index]])),
  illustrative_apr: 0.12, illustrative_max_burden_pct: 40,
  support: {categories: {emp_length: {Unknown: 1}, home_ownership: {RENT: 1}, purpose: {other: 1}}, numeric: {loan_amnt: {min: 1000, max: 35000}}},
  support_rules: {unfamiliar_category: "withhold", outside_observed_numeric_range: "warn without clipping"}, limitations: ["Synthetic fixture."]});
const json = (value, status = 200) => new Response(JSON.stringify(value), {status, headers: {"content-type": "application/json"}});
const values = () => Object.fromEntries(Object.entries(FICTIONAL_APPLICANT).map(([field, value]) => [field, String(value)]));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
};

test("fictional applicant is immutable and exactly matches approved sample", async () => {
  const sample = JSON.parse(await readFile(new URL("../../data/samples/applicant_a.json", import.meta.url), "utf8"));
  assert.deepEqual(FICTIONAL_APPLICANT, sample);
  assert.ok(Object.isFrozen(FICTIONAL_APPLICANT));
  assert.ok(isExactFictionalApplicant(sample));
  assert.ok(!isExactFictionalApplicant({...sample, loan_amnt: 15001}));
  assert.ok(!isExactFictionalApplicant({...sample, name: "fictional extra field"}));
});

test("serialization preserves exact frozen fields, valid zeroes and explicit nulls", () => {
  const {request, errors} = serializeApplication({...values(), dti: "0", existing_monthly_debt_usd: "0", delinq_2yrs: "0", open_acc: "0", inq_last_6mths: "0", revol_util: ""}, "both");
  assert.deepEqual(errors, {});
  assert.equal(request.dti, 0); assert.equal(request.delinq_2yrs, 0); assert.equal(request.open_acc, 0);
  assert.equal(request.revol_util, null); assert.equal(request.term_months, 36);
  assert.deepEqual(Object.keys(request).sort(), ["term_months", ...MODEL_FEATURES, "existing_monthly_debt_usd"].sort());
  const empty = serializeApplication({}, "debt");
  assert.deepEqual(empty.errors, {});
  assert.ok(MODEL_FEATURES.every((field) => empty.request[field] === null));
});

test("selected debt source never submits stale hidden values", () => {
  const a = serializeApplication({...values(), dti: "not-a-number"}, "debt");
  assert.equal(a.request.dti, null); assert.deepEqual(a.errors, {});
  const b = serializeApplication({...values(), existing_monthly_debt_usd: "not-a-number"}, "dti");
  assert.equal(b.request.existing_monthly_debt_usd, null); assert.deepEqual(b.errors, {});
});

test("numeric validation rejects malformed, nonfinite, fractional counts and invalid bounds", () => {
  for (const invalid of ["NaN", "Infinity", "0x10", "1,000", true, {}, "1e999"]) {
    assert.ok(serializeApplication({...values(), annual_inc: invalid}).errors.annual_inc);
  }
  for (const [field, value] of [["annual_inc", "0"], ["loan_amnt", "-1"], ["fico_range_low", "299"], ["fico_range_low", "851"], ["delinq_2yrs", "0.5"], ["open_acc", "9007199254740993"], ["revol_util", "-1"]]) {
    assert.ok(serializeApplication({...values(), [field]: value}).errors[field]);
  }
  assert.ok(serializeApplication({...values(), term_months: "60"}).errors.term_months);
  assert.ok(serializeApplication({...values(), term_months: [36]}).errors.term_months);
  assert.ok(serializeApplication({...values(), revol_util: "-1e-400"}).errors.revol_util);
  assert.ok(serializeApplication({...values(), delinq_2yrs: "1.00000000000000001"}).errors.delinq_2yrs);
});

test("both-source DTI comparison matches exact backend tolerance boundaries", () => {
  assert.deepEqual(serializeApplication({...values(), dti: "20.5"}, "both").errors, {});
  assert.deepEqual(serializeApplication({...values(), dti: "19.5"}, "both").errors, {});
  assert.ok(serializeApplication({...values(), dti: "20.500000000000004"}, "both").errors.dti);
  assert.ok(serializeApplication({...values(), dti: "19.499999999999996"}, "both").errors.dti);
});

test("Fetch uses relative JSON API, no credentials/cache, and returns genuine transport data", async () => {
  const supplied = response(); supplied.risk.predicted_chargeoff_probability = 0.234567;
  let captured;
  const actual = await assessApplication(FICTIONAL_APPLICANT, {fetchImpl: async (path, options) => {captured = {path, options}; return json(supplied);}});
  assert.equal(actual.risk.predicted_chargeoff_probability, 0.234567);
  assert.equal(captured.path, "/api/v1/assess"); assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.credentials, "omit"); assert.equal(captured.options.cache, "no-store");
  assert.deepEqual(JSON.parse(captured.options.body), FICTIONAL_APPLICANT);
});

test("health and metadata are checked against frozen feature, units and policy contracts", async () => {
  await getHealth({fetchImpl: async () => json(health())});
  await getMetadata({fetchImpl: async () => json(metadata())});
  for (const update of [{currency: "INR"}, {model_features: [...MODEL_FEATURES].reverse()}, {illustrative_apr: 12}, {supported_term_months: [60]}, {feature_units: {}}, {support: null}]) {
    await assert.rejects(getMetadata({fetchImpl: async () => json({...metadata(), ...update})}), {code: "MALFORMED_RESPONSE"});
  }
});

test("422 errors retain only safe known field locations", async () => {
  await assert.rejects(assessApplication(FICTIONAL_APPLICANT, {fetchImpl: async () => json({detail: [{loc: ["body", "annual_inc"], msg: "private-input", input: "private-input"}, {loc: ["body", "private-input"], msg: "private-input"}]}, 422)}), (error) => {
    assert.ok(error instanceof ApiError); assert.equal(error.status, 422); assert.ok(error.fieldErrors.annual_inc);
    assert.ok(error.fieldErrors._form); assert.ok(!JSON.stringify(error).includes("private-input")); return true;
  });
});

test("503 and network failures never return predictions or expose raw server errors", async () => {
  await assert.rejects(assessApplication(FICTIONAL_APPLICANT, {fetchImpl: async () => json({error: "private-server-detail"}, 503)}), {code: "MODEL_UNAVAILABLE"});
  await assert.rejects(fetchJSON("/health", {fetchImpl: async () => {throw new Error("private-server-detail");}}), (error) => error.code === "NETWORK_ERROR" && !error.message.includes("private"));
  await assert.rejects(fetchJSON("https://example.com/health"), {code: "INVALID_ROUTE"});
});

test("timeouts and caller cancellation stop requests including response body reading", async () => {
  await assert.rejects(fetchJSON("/health", {timeoutMs: 5, fetchImpl: () => new Promise(() => {})}), {code: "TIMEOUT"});
  await assert.rejects(fetchJSON("/health", {timeoutMs: 5, fetchImpl: async () => ({ok: true, headers: new Headers({"content-type": "application/json"}), json: () => new Promise(() => {})})}), {code: "TIMEOUT"});
  await assert.rejects(fetchJSON("/health", {timeoutMs: 5, fetchImpl: async () => ({ok: false, status: 422, json: () => new Promise(() => {})})}), {code: "TIMEOUT"});
  const controller = new AbortController(); controller.abort();
  await assert.rejects(fetchJSON("/health", {signal: controller.signal}), {code: "ABORTED"});
});

test("cancellation between headers and body remains ABORTED for successful and 422 responses", async () => {
  for (const status of [200, 422]) {
    const caller = new AbortController(), headers = deferred();
    let signal;
    // Resolve the headers, then cancel before fetchJSON resumes body consumption.
    headers.promise.then(() => queueMicrotask(() => caller.abort()));
    const operation = fetchJSON("/health", {signal: caller.signal, fetchImpl: (_path, options) => { signal = options.signal; return headers.promise; }});
    const rejected = assert.rejects(operation, {code: "ABORTED"});
    headers.resolve({ok: status === 200, status, headers: new Headers({"content-type": "application/json"}),
      json: () => signal.aborted ? Promise.reject(new DOMException("Synthetic aborted body", "AbortError")) : Promise.resolve({fixture: "synthetic"})});
    await rejected;
  }
});

test("caller cancellation during deferred body reads remains ABORTED including 422", async () => {
  for (const status of [200, 422]) {
    const caller = new AbortController(), body = deferred(), started = deferred();
    const operation = fetchJSON("/health", {signal: caller.signal, fetchImpl: async (_path, {signal}) => {
      signal.addEventListener("abort", () => body.reject(new DOMException("Synthetic aborted body", "AbortError")), {once: true});
      return {ok: status === 200, status, headers: new Headers({"content-type": "application/json"}), json() { started.resolve(); return body.promise; }};
    }});
    const rejected = assert.rejects(operation, {code: "ABORTED"});
    await started.promise; caller.abort();
    await rejected;
  }
});

test("malformed successful responses and version mismatch cannot become assessed state", async () => {
  for (const data of [{}, [], {...response(), schema_version: "2.0"}, {...response(), risk: {...response().risk, predicted_chargeoff_probability: null}}, {...response(), affordability: {}}]) {
    await assert.rejects(assessApplication(FICTIONAL_APPLICANT, {fetchImpl: async () => json(data)}), {code: "MALFORMED_RESPONSE"});
  }
  await assert.rejects(assessApplication(FICTIONAL_APPLICANT, {fetchImpl: async () => new Response("<html>offline</html>")}), {code: "MALFORMED_RESPONSE"});
  assert.throws(() => validateAssessmentResponse(response(), {expectedModelVersion: "different-model"}), {code: "MODEL_VERSION_CHANGED"});
});

test("WITHHELD remains null and supports missing evidence without a fabricated zero", async () => {
  const withheld = response(); withheld.risk.status = "WITHHELD"; withheld.risk.predicted_chargeoff_probability = null;
  withheld.risk.reason_codes = ["REQUIRED_EVIDENCE_MISSING"]; withheld.evidence.missing_fields = ["fico_range_low"];
  withheld.next_action = "REQUEST_EVIDENCE";
  const result = await assessApplication({...FICTIONAL_APPLICANT, fico_range_low: null}, {fetchImpl: async () => json(withheld)});
  assert.equal(result.risk.predicted_chargeoff_probability, null); assert.equal(result.risk.status, "WITHHELD");
  assert.throws(() => validateAssessmentResponse({...withheld, risk: {...withheld.risk, predicted_chargeoff_probability: 0}}), {code: "MALFORMED_RESPONSE"});
});

class MemoryStorage {
  constructor() {this.values = new Map();}
  getItem(key) {return this.values.get(key) ?? null;}
  setItem(key, value) {this.values.set(key, String(value));}
  removeItem(key) {this.values.delete(key);}
}
let tokenCounter = 0;
const cryptoImpl = {getRandomValues(bytes) {bytes.fill(++tokenCounter); return bytes;}};
const options = (storage, extra = {}) => ({storage, SharedWorkerImpl: null, cryptoImpl, ...extra});
const draft = () => ({values: values(), debtMode: "both"});
const request = (requestId = "synthetic-request-123") => ({...FICTIONAL_APPLICANT, request_id: requestId});

test("volatile store rejects invalid tokens and isolates independent workspaces", () => {
  const store = new WorkspaceStore(); const a = "a".repeat(64), b = "b".repeat(64);
  assert.throws(() => store.handle("bad", "get"));
  store.handle(a, "saveDraft", {draft: draft()});
  assert.equal(store.handle(b, "get").draft, null);
  const got = store.handle(a, "get"); got.draft.debtMode = "changed";
  assert.equal(store.handle(a, "get").draft.debtMode, "both");
});

test("request revision and identity reject late responses after edit or newer request", async () => {
  const workspace = await createWorkspace(options(new MemoryStorage()));
  await workspace.saveDraft(draft(), {isDemo: true});
  const older = await workspace.beginRequest("synthetic-request-old");
  const newer = await workspace.beginRequest("synthetic-request-new");
  assert.equal(await workspace.saveAssessment(request("synthetic-request-old"), response(), {...older, isDemo: true}), false);
  await workspace.invalidate();
  assert.equal(await workspace.saveAssessment(request("synthetic-request-new"), response(), {...newer, isDemo: true}), false);
  assert.equal((await workspace.get()).assessment, null);
});

test("manual draft and response never serialize into sessionStorage", async () => {
  const storage = new MemoryStorage(); const workspace = await createWorkspace(options(storage));
  await workspace.saveDraft({values: {...values(), loan_amnt: "17421"}, debtMode: "both"});
  const pending = await workspace.beginRequest("synthetic-manual-123");
  assert.equal(await workspace.saveAssessment({...request("synthetic-manual-123"), loan_amnt: 17421}, response(), {...pending, isDemo: true}), true);
  assert.deepEqual([...storage.values.keys()], [TOKEN_STORAGE_KEY]);
  assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
  assert.equal((await workspace.get()).assessment.isDemo, false);
  workspace.close();
  const reloaded = await createWorkspace(options(storage));
  assert.equal((await reloaded.get()).assessment, null);
});

test("exact fictional-only fallback survives full-page memory loss and clears every edit/reset", async () => {
  const storage = new MemoryStorage(); let workspace = await createWorkspace(options(storage));
  await workspace.saveDraft(draft(), {isDemo: true});
  const pending = await workspace.beginRequest("synthetic-demo-123");
  await workspace.saveAssessment(request("synthetic-demo-123"), response(), {...pending, isDemo: true});
  assert.ok(storage.getItem(DEMO_STORAGE_KEY)); workspace.close();
  workspace = await createWorkspace(options(storage));
  assert.equal(workspace.storageMode, "fictional-session");
  assert.equal((await workspace.get()).assessment.response.risk.predicted_chargeoff_probability, 0.125);
  await workspace.saveDraft(draft(), {isDemo: true});
  assert.equal(storage.getItem(DEMO_STORAGE_KEY), null); assert.equal((await workspace.get()).assessment, null);
  const next = await workspace.beginRequest("synthetic-demo-456");
  await workspace.saveAssessment(request("synthetic-demo-456"), response(), {...next, isDemo: true});
  await workspace.clear(); assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
});

test("fictional fallback expires, rejects tampering and clears on model change", async () => {
  const storage = new MemoryStorage(); let time = 1000;
  let workspace = await createWorkspace(options(storage, {now: () => time}));
  const save = async (id) => {const pending = await workspace.beginRequest(id); await workspace.saveAssessment(request(id), response(), {...pending, isDemo: true});};
  await save("synthetic-demo-expiry"); workspace.close(); time += WORKSPACE_TTL_MS;
  workspace = await createWorkspace(options(storage, {now: () => time}));
  assert.equal((await workspace.get()).assessment, null); assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
  await save("synthetic-demo-version"); await workspace.setModelVersion("different-model");
  assert.equal((await workspace.get()).assessment, null); assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
  await workspace.setModelVersion("synthetic-model"); await save("synthetic-demo-tamper");
  const record = JSON.parse(storage.getItem(DEMO_STORAGE_KEY)); record.request.loan_amnt = 17421;
  storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(record)); workspace.close();
  workspace = await createWorkspace(options(storage, {now: () => time}));
  assert.equal((await workspace.get()).assessment, null); assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
});

test("direct loads are empty and new independent tab storage cannot read another token", async () => {
  const first = await createWorkspace(options(new MemoryStorage()));
  const second = await createWorkspace(options(new MemoryStorage()));
  await first.saveDraft(draft());
  assert.equal((await second.get()).draft, null); assert.equal((await second.get()).assessment, null);
  const denied = {getItem() {throw new Error("denied");}, setItem() {throw new Error("denied");}, removeItem() {throw new Error("denied");}};
  const privateMode = await createWorkspace(options(denied)); assert.equal((await privateMode.get()).assessment, null);
  assert.equal(privateMode.available, false);
});

test("SharedWorker transport keeps separate tokens and recovers honestly after worker loss", async () => {
  const store = new WorkspaceStore(), connections = new WorkspaceConnections(store);
  class FakeWorker {
    constructor(_url, options) {
      assert.equal(options.extendedLifetime, true); assert.equal(options.credentials, "omit"); assert.equal(options.name, "revive-s7-volatile-v4");
      this.port = {start() {}, close() {}, postMessage: (data) => {
        const value = connections.handle(this.port, data);
        queueMicrotask(() => this.port.onmessage({data: {id: data.id, value}}));
      }};
    }
  }
  const storage = new MemoryStorage();
  let workspace = await createWorkspace(options(storage, {SharedWorkerImpl: FakeWorker}));
  assert.equal(workspace.available, true); await workspace.saveDraft(draft());
  const pending = await workspace.beginRequest("synthetic-worker-123");
  await workspace.saveAssessment(request("synthetic-worker-123"), response(), pending); workspace.close();
  workspace = await createWorkspace(options(storage, {SharedWorkerImpl: FakeWorker}));
  assert.ok((await workspace.get()).assessment);
  const other = await createWorkspace(options(new MemoryStorage(), {SharedWorkerImpl: FakeWorker}));
  assert.equal((await other.get()).assessment, null);
  store.states.clear(); assert.equal((await workspace.get()).assessment, null);
});

test("an edit during worker save completion cannot restore or serialize stale demo state", async () => {
  const store = new WorkspaceStore(), connections = new WorkspaceConnections(store); let deferGet = false, held;
  class DelayedWorker {
    constructor(_url, options) { assert.equal(options.extendedLifetime, true); this.port = {start() {}, close() {}, postMessage: (data) => {
      const value = connections.handle(this.port, data);
      const deliver = () => this.port.onmessage({data: {id: data.id, value}});
      if (deferGet && data.command === "get") {deferGet = false; held = deliver;}
      else queueMicrotask(deliver);
    }};}
  }
  const storage = new MemoryStorage();
  const workspace = await createWorkspace(options(storage, {SharedWorkerImpl: DelayedWorker}));
  await workspace.saveDraft(draft(), {isDemo: true});
  const pending = await workspace.beginRequest("synthetic-race-123"); deferGet = true;
  const saving = workspace.saveAssessment(request("synthetic-race-123"), response(), {...pending, isDemo: true});
  await new Promise((resolve) => setImmediate(resolve)); assert.ok(held);
  await workspace.saveDraft({values: {...values(), loan_amnt: "17421"}, debtMode: "both"});
  held(); assert.equal(await saving, false);
  assert.equal(storage.getItem(DEMO_STORAGE_KEY), null);
  assert.equal((await workspace.get()).assessment, null);
});

test("browsers that ignore extended lifetime use honest page-memory fallback", async () => {
  let closed = false;
  class BasicWorker {constructor() {this.port = {close() {closed = true;}};}}
  const workspace = await createWorkspace(options(new MemoryStorage(), {SharedWorkerImpl: BasicWorker}));
  assert.equal(workspace.available, false); assert.equal(workspace.storageMode, "page-memory"); assert.equal(closed, true);
});

test("an opener-created tab forks once and retains its token on subsequent pages", async () => {
  const previous = globalThis.opener;
  try {
    globalThis.opener = {synthetic: true};
    const storage = new MemoryStorage(); storage.setItem(TOKEN_STORAGE_KEY, "f".repeat(64));
    const workspace = await createWorkspace(options(storage));
    const token = storage.getItem(TOKEN_STORAGE_KEY); assert.notEqual(token, "f".repeat(64));
    assert.equal(globalThis.opener, null); workspace.close();
    await createWorkspace(options(storage)); assert.equal(storage.getItem(TOKEN_STORAGE_KEY), token);
  } finally { if (previous === undefined) delete globalThis.opener; else globalThis.opener = previous; }
});

test("worker ownership rejects unclaimed reads and another port cannot release the owner", () => {
  const store = new WorkspaceStore(), connections = new WorkspaceConnections(store);
  const a = {}, b = {}, token = "c".repeat(64);
  assert.throws(() => connections.handle(b, {token, command: "get"}), /ownership/);
  assert.deepEqual(connections.handle(a, {token, command: "claim"}), {claimed: true});
  connections.handle(a, {token, command: "saveDraft", payload: {draft: draft()}});
  assert.deepEqual(connections.handle(b, {token, command: "claim"}), {claimed: false});
  assert.equal(connections.handle(b, {token, command: "release"}), false);
  assert.throws(() => connections.handle(b, {token, command: "get"}), /ownership/);
  assert.ok(connections.handle(a, {token, command: "get"}).draft);
  assert.equal(connections.handle(a, {token, command: "release"}), true);
  assert.deepEqual(connections.handle(b, {token, command: "claim"}), {claimed: true});
  assert.ok(connections.handle(b, {token, command: "get"}).draft);
});

test("duplicated-tab token without opener forks before read while full navigation retains released state", async () => {
  const connections = new WorkspaceConnections();
  class Worker {
    constructor(_url, options) {
      assert.equal(options.extendedLifetime, true);
      this.port = {start() {}, close() {}, postMessage: (data) => {
        const value = connections.handle(this.port, data);
        queueMicrotask(() => this.port.onmessage({data: {id: data.id, value}}));
      }};
    }
  }
  const storage = new MemoryStorage();
  let original = await createWorkspace(options(storage, {SharedWorkerImpl: Worker, fresh: false}));
  await original.saveDraft({values: {...values(), loan_amnt: "17421"}, debtMode: "both"});
  const token = storage.getItem(TOKEN_STORAGE_KEY);
  const copied = new MemoryStorage(); copied.values = new Map(storage.values);
  const createdAt = Date.now();
  copied.setItem(DEMO_STORAGE_KEY, JSON.stringify({token, request: request(), response: response(), modelVersion: "synthetic-model", createdAt, expiresAt: createdAt + WORKSPACE_TTL_MS}));
  const duplicate = await createWorkspace(options(copied, {SharedWorkerImpl: Worker, fresh: false}));
  assert.notEqual(copied.getItem(TOKEN_STORAGE_KEY), token);
  assert.equal(copied.getItem(DEMO_STORAGE_KEY), null);
  assert.equal((await duplicate.get()).draft, null); assert.equal((await duplicate.get()).assessment, null);
  assert.equal((await original.get()).draft.values.loan_amnt, "17421");
  original.close();
  original = await createWorkspace(options(storage, {SharedWorkerImpl: Worker, fresh: false}));
  assert.equal(storage.getItem(TOKEN_STORAGE_KEY), token);
  assert.equal((await original.get()).draft.values.loan_amnt, "17421");
  duplicate.close(); original.close();
});

async function readinessHarness(run) {
  const previousFetch = globalThis.fetch, previousDocument = globalThis.document;
  const calls = [], writes = [], status = {dataset: {}};
  Object.defineProperty(status, "textContent", {set(value) { writes.push(value); }});
  globalThis.document = {getElementById: (id) => id === "metadata-status" ? status : null};
  globalThis.fetch = (path) => { const job = {...deferred(), path}; calls.push(job); return job.promise; };
  const answer = (start, version) => {
    for (const call of calls.slice(start, start + 2)) {
      const value = call.path === "/health" ? health() : metadata();
      call.resolve(json({...value, model_version: version}));
    }
  };
  try { await run({calls, writes, status, answer}); }
  finally { globalThis.fetch = previousFetch; globalThis.document = previousDocument; }
}

test("a slow older readiness response cannot roll back the model or erase a newer assessment", async () => {
  await readinessHarness(async ({answer, status}) => {
    const workspace = await createWorkspace(options(new MemoryStorage()));
    try {
      const older = readReadiness(workspace);
      const olderRejected = assert.rejects(older, {code: "STALE_READINESS"});
      const newer = readReadiness(workspace);
      answer(2, "synthetic-new"); await newer;
      const applicant = request("synthetic-readiness-123"), result = response();
      result.risk.model_version = "synthetic-new";
      const pending = await workspace.beginRequest(applicant.request_id);
      assert.equal(await workspace.saveAssessment(applicant, result, pending), true);
      answer(0, "synthetic-old"); await olderRejected;
      const state = await workspace.get();
      assert.equal(state.modelVersion, "synthetic-new");
      assert.equal(state.assessment.response.risk.model_version, "synthetic-new");
      assert.equal(status.dataset.state, "ready");
    } finally { workspace.close(); }
  });
});

test("a superseded readiness failure cannot overwrite a newer successful status", async () => {
  await readinessHarness(async ({calls, answer, writes, status}) => {
    const versions = [], workspace = {async setModelVersion(version) { versions.push(version); }};
    const olderRejected = assert.rejects(readReadiness(workspace), {code: "STALE_READINESS"});
    const newer = readReadiness(workspace);
    answer(2, "synthetic-new"); await newer;
    const count = writes.length;
    calls[0].reject(new Error("Synthetic older connection failure"));
    calls[1].resolve(json({...metadata(), model_version: "synthetic-old"}));
    await olderRejected;
    assert.deepEqual(versions, ["synthetic-new"]);
    assert.equal(writes.length, count); assert.equal(status.dataset.state, "ready");
  });
});

test("readiness superseded during a version write cannot publish its old metadata", async () => {
  await readinessHarness(async ({answer, writes}) => {
    const writing = deferred(), started = deferred(), versions = [];
    const workspace = {setModelVersion(version) {
      versions.push(version);
      if (version === "synthetic-old") { started.resolve(); return writing.promise; }
      return Promise.resolve();
    }};
    const olderRejected = assert.rejects(readReadiness(workspace), {code: "STALE_READINESS"});
    answer(0, "synthetic-old"); await started.promise;
    const newer = readReadiness(workspace);
    answer(2, "synthetic-new");
    assert.equal((await newer).model_version, "synthetic-new");
    const count = writes.length;
    writing.resolve(); await olderRejected;
    assert.deepEqual(versions, ["synthetic-old", "synthetic-new"]);
    assert.equal(writes.length, count);
  });
});

test("ngrok HTTPS API fetches skip the interstitial and retain same-origin credential-free transport", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "location");
  try {
    for (const [protocol, hostname, expected] of [
      ["https:", "example.ngrok-free.dev", "1"],
      ["https:", "example.ngrok-free.app", "1"],
      ["http:", "127.0.0.1", undefined],
      ["https:", "example.ngrok-free.dev.example.org", undefined],
    ]) {
      Object.defineProperty(globalThis, "location", {configurable: true, value: {protocol, hostname}});
      await fetchJSON("/api/v1/assess", {
        method: "POST", body: {},
        fetchImpl: async (path, options) => {
          assert.equal(path, "/api/v1/assess");
          assert.equal(options.credentials, "omit");
          assert.equal(options.headers["ngrok-skip-browser-warning"], expected);
          assert.equal(options.headers["Content-Type"], "application/json");
          return new Response("{}", {headers: {"Content-Type": "application/json"}});
        },
      });
    }
  } finally {
    if (original) Object.defineProperty(globalThis, "location", original);
    else delete globalThis.location;
  }
});
