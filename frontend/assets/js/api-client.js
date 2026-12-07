/**
 * The browser API boundary. It sends typed requests to FastAPI and validates the returned contracts.
 * It never loads a model or invents a score; timeout and cancellation prevent stale work from being shown.
 */
import {MODEL_FEATURES} from "./loan-contract.js";

const PATHS = new Set(["/health", "/api/v1/metadata", "/api/v1/assess", "/api/v1/evidence/priority", "/api/v1/alternatives"]);
const FIELDS = new Set([...MODEL_FEATURES, "existing_monthly_debt_usd", "term_months", "request_id"]);
export const TARGET_DEFINITION = "historical-chargeoff-among-selected-resolved-36m-funded-loans";
const text = (value) => typeof value === "string" && value.trim().length > 0;
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const strings = (value) => Array.isArray(value) && value.every(text);
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const nullable = (value, check) => value === null || check(value);
const nonnegative = (value) => finite(value) && value >= 0;

export class ApiError extends Error {
  constructor(message, {code = "API_ERROR", status = null, fieldErrors = {}} = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}
const malformed = () => new ApiError("The API returned an unsupported response. Retry or check the backend.", {code: "MALFORMED_RESPONSE"});

// Reject unsupported or contradictory response shapes before a renderer can display a probability.
export function validateAssessmentResponse(value, {expectedModelVersion} = {}) {
  if (!object(value) || value.schema_version !== "1.0.0" || !text(value.assessment_id)) throw malformed();
  const {risk, eligibility, affordability: a, evidence, support} = value;
  if (!object(risk) || !["AVAILABLE", "WITHHELD"].includes(risk.status)
      || risk.target_definition !== TARGET_DEFINITION || !nullable(risk.model_version, text)
      || !nullable(risk.risk_band, text) || !strings(risk.reason_codes)) throw malformed();
  const probability = risk.predicted_chargeoff_probability;
  if (risk.status === "AVAILABLE" ? !(finite(probability) && probability >= 0 && probability <= 1 && text(risk.model_version)) : probability !== null) throw malformed();
  if (expectedModelVersion && risk.model_version !== null && risk.model_version !== expectedModelVersion) {
    throw new ApiError("The model version changed. Refresh the form and assess again.", {code: "MODEL_VERSION_CHANGED"});
  }
  if (!object(eligibility) || !["PASS", "REVIEW", "FAIL"].includes(eligibility.status) || !text(eligibility.policy_version)
      || !Array.isArray(eligibility.checks) || !eligibility.checks.every((check) => object(check)
        && text(check.code) && ["PASS", "REVIEW", "FAIL", "SKIPPED"].includes(check.result) && text(check.explanation))) throw malformed();
  if (!object(a) || a.illustrative_apr !== 0.12 || a.term_months !== 36
      || !nullable(a.emi_usd, (v) => finite(v) && v > 0)
      || !nullable(a.existing_monthly_debt_usd, nonnegative) || !nullable(a.combined_burden_pct, nonnegative)
      || !strings(a.assumptions)) throw malformed();
  if (!object(evidence) || !strings(evidence.missing_fields) || !strings(evidence.warnings)
      || !object(support) || !nullable(support.in_distribution, (v) => typeof v === "boolean") || !strings(support.warnings)
      || !strings(value.limitations) || !["CONTINUE_REVIEW", "REQUEST_EVIDENCE", "REASSESS_TERMS", "REFER_HUMAN"].includes(value.next_action)) throw malformed();
  return value;
}

export function validateHealth(value) {
  if (!object(value) || value.service !== "revive-api" || typeof value.model_loaded !== "boolean"
      || value.status !== (value.model_loaded ? "ok" : "degraded") || !text(value.policy_version)
      || (value.model_loaded ? !text(value.model_version) : value.model_version !== null)) throw malformed();
  return value;
}

// Metadata supplies the exact feature units, supported values and illustrative policy assumptions.
export function validateMetadata(value) {
  validateHealth(value);
  const expectedUnits = ["USD", "USD/year", "percentage points", "category", "category", "category", "FICO points", "count", "percentage points", "count", "count"];
  if (value.currency !== "USD" || value.target_definition !== TARGET_DEFINITION || !text(value.cohort)
      || JSON.stringify(value.supported_term_months) !== "[36]" || !Array.isArray(value.model_features)
      || value.model_features.length !== MODEL_FEATURES.length || !value.model_features.every((v, i) => v === MODEL_FEATURES[i])
      || !object(value.feature_units) || !MODEL_FEATURES.every((field, i) => value.feature_units[field] === expectedUnits[i])
      || value.illustrative_apr !== 0.12 || value.illustrative_max_burden_pct !== 40 || !strings(value.limitations)
      || !object(value.support_rules) || value.support_rules.unfamiliar_category !== "withhold"
      || value.support_rules.outside_observed_numeric_range !== "warn without clipping"
      || (value.model_loaded && value.support === null)) throw malformed();
  if (value.support !== null) {
    if (!object(value.support) || !object(value.support.categories) || !object(value.support.numeric)
        || !["emp_length", "home_ownership", "purpose"].every((field) => object(value.support.categories[field])
          && Object.keys(value.support.categories[field]).every(text))) throw malformed();
    if (!Object.values(value.support.numeric).every((range) => object(range) && finite(range.min) && finite(range.max) && range.min <= range.max)) throw malformed();
  }
  return value;
}

// Keep useful field locations while discarding server details that could contain private inputs.
function validationErrors(payload) {
  const errors = {};
  if (Array.isArray(payload?.detail)) {
    for (const detail of payload.detail) {
      const field = Array.isArray(detail?.loc) ? detail.loc.find((part) => FIELDS.has(part)) : null;
      errors[field ?? "_form"] = field ? "The API could not validate this field. Check its value and units." : "The API could not validate these inputs. Check the form and debt consistency.";
    }
  }
  if (!Object.keys(errors).length) errors._form = "The API could not validate these inputs. Check the form and debt consistency.";
  return errors;
}

// All page features use this one transport: allowlisted relative route, JSON body and no browser credentials.
// In plain English: Send a bounded request to an allowed backend route, check the HTTP response and parse JSON; errors do not create fallback risk.
export async function fetchJSON(path, {method = "GET", body, signal, timeoutMs = 12000, fetchImpl = globalThis.fetch} = {}) {
  if (!PATHS.has(path) || !["GET", "POST"].includes(method)) throw new ApiError("Unsupported API route.", {code: "INVALID_ROUTE"});
  // A single deadline covers the connection and response body; cancelling also rejects delayed mock/transport work.
  const controller = new AbortController();
  let timer, timedOut = false;
  const aborted = () => new ApiError(timedOut ? "The backend took too long. Retry the assessment." : "The request was cancelled.", {code: timedOut ? "TIMEOUT" : "ABORTED"});
  const checkAborted = () => { if (controller.signal.aborted) throw aborted(); };
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, {once: true});
  if (signal?.aborted) controller.abort();
  const abortPromise = new Promise((_, reject) => {
    controller.signal.addEventListener("abort", () => reject(aborted()), {once: true});
  });
  timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  // ngrok's free-domain interstitial can answer credential-free fetches with non-JSON.
  const location = globalThis.location;
  const ngrok = location?.protocol === "https:" && /\.ngrok-free\.(dev|app)$/.test(location.hostname);
  try {
    checkAborted();
    const response = await Promise.race([fetchImpl(path, {
      method, signal: controller.signal, credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer",
      headers: {
        Accept: "application/json",
        ...(ngrok ? {"ngrok-skip-browser-warning": "1"} : {}),
        ...(body === undefined ? {} : {"Content-Type": "application/json"}),
      },
      ...(body === undefined ? {} : {body: JSON.stringify(body)}),
    }), abortPromise]);
    checkAborted();
    // Validation, unavailable-model and other server failures stay errors, never synthetic successful predictions.
    if (!response.ok) {
      if (response.status === 422) {
        let payload;
        try { payload = await Promise.race([response.json(), abortPromise]); }
        catch (error) { checkAborted(); if (error instanceof ApiError) throw error; payload = null; }
        checkAborted();
        throw new ApiError("Some inputs need attention. Check the highlighted fields.", {code: "VALIDATION_ERROR", status: 422, fieldErrors: validationErrors(payload)});
      }
      throw new ApiError(response.status === 503 ? "The trained model is unavailable. Check the local backend and retry." : "The backend could not complete this request. Retry after checking the local server.", {code: response.status === 503 ? "MODEL_UNAVAILABLE" : "HTTP_ERROR", status: response.status});
    }
    if (!response.headers?.get("content-type")?.toLowerCase().includes("application/json")) throw malformed();
    let value;
    try { value = await Promise.race([response.json(), abortPromise]); } catch (error) { checkAborted(); if (error instanceof ApiError) throw error; throw malformed(); }
    checkAborted();
    if (!object(value)) throw malformed();
    return value;
  } catch (error) {
    checkAborted();
    if (error instanceof ApiError) throw error;
    throw new ApiError("Cannot reach the REVIVE API. Check the connection and retry.", {code: "NETWORK_ERROR"});
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

export async function getHealth(options) { return validateHealth(await fetchJSON("/health", options)); }
export async function getMetadata(options) { return validateMetadata(await fetchJSON("/api/v1/metadata", options)); }
export async function assessApplication(request, options = {}) {
  return validateAssessmentResponse(await fetchJSON("/api/v1/assess", {...options, method: "POST", body: request}), options);
}
