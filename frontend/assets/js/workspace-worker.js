/**
 * The bounded in-memory workspace shared between pages when the browser supports its lifetime.
 * Token ownership isolates tabs, revisions reject late writes and a short lease expires financial state.
 */
import {assessmentKey, validateSection, SECTION_KINDS} from "./report-state.js";
import {isExactFictionalApplicant} from "./loan-contract.js";
import {validateAssessmentResponse} from "./api-client.js";

export const WORKSPACE_TTL_MS = 15 * 60 * 1000;
export const validToken = (token) => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
const clone = (value) => structuredClone(value);
export function emptyState(now = Date.now()) {
  return {sections: {}, draft: null, assessment: null, isDemo: false, revision: 0, pending: null,
    modelVersion: null, updatedAt: now};
}

/** Volatile state only. No network, files, browser storage, or applicant logging. */
export class WorkspaceStore {
  constructor({now = () => Date.now()} = {}) { this.now = now; this.states = new Map(); }

  // A command mutates only the claimed workspace; old request revisions cannot save a newer-looking assessment.
  handle(token, command, payload = {}) {
    if (!validToken(token)) throw new Error("Invalid workspace token.");
    const now = this.now();
    for (const [key, state] of this.states) if (now - state.updatedAt >= WORKSPACE_TTL_MS) this.states.delete(key);
    let state = this.states.get(token) ?? emptyState(now);
    if (command === "clear") {
      state = {...emptyState(now), revision: state.revision + 1};
    } else if (command === "saveDraft") {
      state = {...state, sections: {}, draft: clone(payload.draft), isDemo: Boolean(payload.isDemo), assessment: null,
        pending: null, revision: state.revision + 1, updatedAt: now};
    } else if (command === "invalidate") {
      state = {...state, sections: {}, assessment: null, isDemo: false, pending: null, revision: state.revision + 1, updatedAt: now};
    } else if (command === "beginRequest") {
      if (typeof payload.requestId !== "string" || !/^[a-zA-Z0-9-]{8,128}$/.test(payload.requestId)) throw new Error("Invalid request token.");
      state = {...state, sections: {}, assessment: null, pending: {revision: state.revision, requestId: payload.requestId}, updatedAt: now};
      this.states.set(token, state);
      return clone(state.pending);
    } else if (command === "saveAssessment") {
      if (!state.pending || payload.revision !== state.revision || payload.requestId !== state.pending.requestId
          || payload.request?.request_id !== payload.requestId) return false;
      validateAssessmentResponse(payload.response, {expectedModelVersion: state.modelVersion});
      const isDemo = Boolean(payload.isDemo) && isExactFictionalApplicant(payload.request);
      state = {...state, sections: {}, assessment: {request: clone(payload.request), response: clone(payload.response), createdAt: now, isDemo},
        isDemo, pending: null, modelVersion: payload.response.risk.model_version ?? state.modelVersion, updatedAt: now};
    } else if (command === "setModelVersion") {
      if (payload.version !== null && (typeof payload.version !== "string" || !payload.version.trim())) throw new Error("Invalid model version.");
      const previous = state.modelVersion ?? state.assessment?.response.risk.model_version;
      const changed = previous !== null && previous !== undefined && previous !== payload.version;
      state = {...state, modelVersion: payload.version, ...(changed ? {sections: {}, assessment: null, pending: null, revision: state.revision + 1} : {}), updatedAt: now};
    } else if (command === "saveSection") {
      if (!SECTION_KINDS.includes(payload.kind) || !state.assessment || state.pending
          || payload.sourceKey !== assessmentKey(state.assessment)) return false;
      try { validateSection(payload.kind, payload.data, state.assessment); } catch { return false; }
      state = {...state, sections: {...state.sections, [payload.kind]: {
        sourceKey: payload.sourceKey, data: clone(payload.data), createdAt: now,
      }}};
    } else if (command === "clearSection") {
      if (!SECTION_KINDS.includes(payload.kind)) return false;
      const sections = {...state.sections}; delete sections[payload.kind]; state = {...state, sections};
    } else if (command !== "get") throw new Error("Unsupported workspace action.");
    this.states.set(token, state);
    return command === "saveAssessment" ? true : clone(state);
  }
}

/** A live document must claim its token before any access; cloned tabs fork. */
// Connection ownership prevents a duplicated tab from reading another live document's financial workspace.
export class WorkspaceConnections {
  constructor(store = new WorkspaceStore()) { this.store = store; this.owners = new Map(); this.bindings = new Map(); }

  handle(port, {token, command, payload}) {
    if (!validToken(token)) throw new Error("Invalid workspace token.");
    if (command === "claim") {
      const owner = this.owners.get(token);
      if ((owner && owner !== port) || (this.bindings.has(port) && this.bindings.get(port) !== token)) return {claimed: false};
      this.owners.set(token, port); this.bindings.set(port, token);
      return {claimed: true};
    }
    if (command === "release") {
      if (this.owners.get(token) !== port) return false;
      this.owners.delete(token); this.bindings.delete(port);
      return true;
    }
    if (this.owners.get(token) !== port) throw new Error("Workspace ownership required.");
    return this.store.handle(token, command, payload);
  }
}

// This adapter runs only inside a SharedWorker; importing the store in tests creates no network or storage.
if (typeof self !== "undefined" && "onconnect" in self) {
  const connections = new WorkspaceConnections();
  self.onconnect = ({ports}) => {
    const port = ports[0];
    port.onmessage = ({data}) => {
      if (!data || typeof data.id !== "number") return;
      try { port.postMessage({id: data.id, value: connections.handle(port, data)}); }
      catch { port.postMessage({id: data.id, error: "Workspace action unavailable."}); }
    };
    port.start();
  };
}
