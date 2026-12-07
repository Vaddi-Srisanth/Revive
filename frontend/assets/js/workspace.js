/**
 * Connect page controllers to the volatile workspace and handle unsupported worker recovery honestly.
 * Only an opaque token and the exact labelled fictional demo may enter sessionStorage; manual profiles never do.
 */
import {assessmentKey} from "./report-state.js";
import {FICTIONAL_APPLICANT, isExactFictionalApplicant} from "./loan-contract.js";
import {validateAssessmentResponse} from "./api-client.js";
import {WorkspaceStore, emptyState, validToken, WORKSPACE_TTL_MS} from "./workspace-worker.js";

export const TOKEN_STORAGE_KEY = "revive.s4.workspace.v1";
export const DEMO_STORAGE_KEY = "revive.s4.fictional-demo.v1";
const clone = (value) => structuredClone(value);

function getStorage() { try { return globalThis.sessionStorage; } catch { return null; } }
function storageGet(storage, key) { try { return storage?.getItem(key) ?? null; } catch { return null; } }
function storageSet(storage, key, value) { try { storage?.setItem(key, value); return Boolean(storage); } catch { return false; } }
function storageRemove(storage, key) { try { storage?.removeItem(key); } catch { /* Privacy mode may deny storage. */ } }
function randomToken(cryptoImpl) {
  if (!cryptoImpl?.getRandomValues) throw new Error("Secure workspace tokens are unavailable.");
  return [...cryptoImpl.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The only financial persistence exception is the exact public fictional fixture with its original short expiry.
function readDemo(storage, token, now) {
  try {
    const record = JSON.parse(storageGet(storage, DEMO_STORAGE_KEY));
    if (!record || record.token !== token || !Number.isFinite(record.expiresAt) || record.expiresAt <= now
        || !Number.isFinite(record.createdAt) || record.createdAt > now || record.expiresAt - record.createdAt !== WORKSPACE_TTL_MS
        || !isExactFictionalApplicant(record.request)) throw new Error("Expired or invalid demo.");
    validateAssessmentResponse(record.response);
    if (record.modelVersion !== record.response.risk.model_version) throw new Error("Invalid demo model version.");
    return record;
  } catch { storageRemove(storage, DEMO_STORAGE_KEY); return null; }
}

// Request/response IDs and a short timeout keep a missing worker from hanging page actions.
function connectWorker(WorkerImpl, token, timeoutMs) {
  if (!WorkerImpl) return null;
  // Basic SharedWorker presence does not promise survival across full HTML navigation.
  // WebIDL reads this getter only when the extended-lifetime option is recognized.
  let extendedLifetimeRecognized = false;
  const worker = new WorkerImpl(new URL("./workspace-worker.js", import.meta.url), {
    type: "module", name: "revive-s7-volatile-v4", credentials: "omit",
    get extendedLifetime() { extendedLifetimeRecognized = true; return true; },
  });
  if (!extendedLifetimeRecognized) { worker.port.close(); return null; }
  const port = worker.port;
  let nextId = 0, closed = false;
  const pending = new Map();
  const fail = () => { for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error("Workspace transport unavailable.")); } pending.clear(); };
  port.onmessage = ({data}) => {
    const entry = pending.get(data?.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(data.id);
    if (data.error) entry.reject(new Error("Workspace transport unavailable."));
    else entry.resolve(data.value);
  };
  port.onmessageerror = fail;
  worker.onerror = fail;
  port.start();
  return {
    call(command, payload) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        const timer = setTimeout(() => { pending.delete(id); reject(new Error("Workspace timed out.")); }, timeoutMs);
        pending.set(id, {resolve, reject, timer});
        try { port.postMessage({id, token, command, payload}); }
        catch { clearTimeout(timer); pending.delete(id); reject(new Error("Workspace transport unavailable.")); }
      });
    },
    close() {
      if (closed) return;
      closed = true;
      // Releasing a connection preserves the volatile state for the next HTML page.
      try { port.postMessage({id: ++nextId, token, command: "release"}); } catch { /* A dead worker has no active state to release. */ }
      fail(); port.close();
    },
  };
}

/** Only an opaque token and an exact, labelled fictional demo may enter sessionStorage. */
// Open the tab-owned volatile workspace and fall back honestly when cross-page memory is unavailable.
// In plain English: Provide bounded volatile manual state and the narrowly allowed exact-fictional fallback; do not persist real profiles.
export async function createWorkspace({storage = getStorage(), SharedWorkerImpl = globalThis.SharedWorker,
  cryptoImpl = globalThis.crypto, now = () => Date.now(), timeoutMs = 1500, fresh = Boolean(globalThis.opener)} = {}) {
  let token = storageGet(storage, TOKEN_STORAGE_KEY);
  if (!validToken(token) || fresh) {
    token = randomToken(cryptoImpl);
    storageSet(storage, TOKEN_STORAGE_KEY, token);
    storageRemove(storage, DEMO_STORAGE_KEY);
    // A newly opened tab gets its own token once, including later full navigations.
    if (fresh && globalThis.opener) { try { globalThis.opener = null; } catch { /* The page remains isolated if detachment is denied. */ } }
  }
  const local = new WorkspaceStore({now});
  let transport = null, closed = false, mutationEpoch = 0;
  let state = emptyState(now());
  // Without tab-scoped token access, full navigation cannot recover worker memory.
  const canHandoff = storageGet(storage, TOKEN_STORAGE_KEY) === token;
  try {
    transport = canHandoff ? connectWorker(SharedWorkerImpl, token, timeoutMs) : null;
    if (transport && !(await transport.call("claim"))?.claimed) {
      transport.close(); transport = null;
      // A duplicated tab may copy sessionStorage without an opener. Never read its prior token.
      token = randomToken(cryptoImpl);
      storageSet(storage, TOKEN_STORAGE_KEY, token);
      storageRemove(storage, DEMO_STORAGE_KEY);
      if (storageGet(storage, TOKEN_STORAGE_KEY) === token) transport = connectWorker(SharedWorkerImpl, token, timeoutMs);
      if (transport && !(await transport.call("claim"))?.claimed) { transport.close(); transport = null; }
    }
  } catch { transport?.close(); transport = null; }
  const forgetDemo = () => storageRemove(storage, DEMO_STORAGE_KEY);
  // If worker transport dies, continue in page memory without serializing a manual profile.
  async function call(command, payload) {
    if (closed) throw new Error("This workspace is closed.");
    if (transport) {
      try {
        const value = await transport.call(command, payload);
        if (value && typeof value === "object" && "revision" in value && "draft" in value) state = clone(value);
        return value;
      } catch {
        transport.close(); transport = null;
        local.states.set(token, clone(state));
      }
    }
    const value = local.handle(token, command, payload);
    if (value && typeof value === "object" && "draft" in value) state = clone(value);
    return value;
  }
  function demoState(current) {
    const demo = readDemo(storage, token, now());
    if (current.assessment || !demo) return current;
    if (current.modelVersion !== null && current.modelVersion !== demo.modelVersion) { forgetDemo(); return current; }
    return {...current, isDemo: true, modelVersion: demo.modelVersion,
      draft: {values: Object.fromEntries(Object.entries(FICTIONAL_APPLICANT).map(([key, value]) => [key, String(value)])), debtMode: "both"},
      assessment: {request: demo.request, response: demo.response, createdAt: demo.createdAt, isDemo: true}};
  }
  await call("get");
  const workspace = {
    get available() { return Boolean(transport); },
    get storageMode() { return transport ? "shared-worker" : readDemo(storage, token, now()) ? "fictional-session" : "page-memory"; },
    async get() { return clone(demoState(await call("get"))); },
    async saveDraft(draft, {isDemo = false} = {}) { mutationEpoch++; forgetDemo(); return call("saveDraft", {draft, isDemo}); },
    async beginRequest(requestId) { mutationEpoch++; forgetDemo(); return call("beginRequest", {requestId}); },
    // The response must match the current request and model before it can become the recorded original.
    async saveAssessment(request, response, {isDemo = false, revision, requestId} = {}) {
      const epoch = mutationEpoch;
      validateAssessmentResponse(response, {expectedModelVersion: state.modelVersion});
      const saved = await call("saveAssessment", {request, response, isDemo, revision, requestId});
      if (!saved || epoch !== mutationEpoch) return false;
      state = await call("get");
      if (epoch !== mutationEpoch || state.assessment?.request.request_id !== requestId) return false;
      if (isDemo && isExactFictionalApplicant(request)) {
        const createdAt = now();
        storageSet(storage, DEMO_STORAGE_KEY, JSON.stringify({token, request, response,
          modelVersion: response.risk.model_version, createdAt, expiresAt: createdAt + WORKSPACE_TTL_MS}));
      } else forgetDemo();
      return true;
    },
    async saveSection(kind, data, assessment) {
      return Boolean(await call("saveSection", {kind, data, sourceKey: assessmentKey(assessment)}));
    },
    async clearSection(kind) { return call("clearSection", {kind}); },
    async invalidate() { mutationEpoch++; forgetDemo(); return call("invalidate"); },
    async clear() { mutationEpoch++; forgetDemo(); return call("clear"); },
    async setModelVersion(version) {
      const demo = readDemo(storage, token, now());
      if ((state.modelVersion !== null && state.modelVersion !== version) || (demo && demo.modelVersion !== version)) { mutationEpoch++; forgetDemo(); }
      return call("setModelVersion", {version});
    },
    close() { if (transport) transport.close(); transport = null; closed = true; },
  };
  return workspace;
}
