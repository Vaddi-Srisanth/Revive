/**
 * Evidence Priority request/response boundary. It checks the server contract and binds findings to the correct inputs.
 * Priority rules run on FastAPI; the browser does not learn rankings or guess missing evidence.
 */
/** S6 transport and contract checks. Priority and financial rules stay on FastAPI. */
import {ApiError, fetchJSON, validateAssessmentResponse} from './api-client.js';
import {MODEL_FEATURES, serializeApplication} from './loan-contract.js';

const fields = new Set([...MODEL_FEATURES, 'existing_monthly_debt_usd']);
const correctionFields = new Set([...fields, 'debt-mode']);
const required = new Set(MODEL_FEATURES.filter(field => !['emp_length', 'revol_util'].includes(field)));
const outputs = new Set(['HISTORICAL_RISK', 'EMI', 'COMBINED_BURDEN', 'ILLUSTRATIVE_ELIGIBILITY']);
const priorities = ['BLOCKING', 'REVIEW', 'INFORMATIONAL'];
const effects = new Set(['WITHHELD', 'UNAVAILABLE', 'REVIEW', 'CAVEAT']);
const sources = new Set(['evidence-completeness', 'model-support', 'affordability-policy']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 12000;
const strings = value => Array.isArray(value) && value.length <= 32 && value.every(text);
const unique = values => new Set(values).size === values.length;
const malformed = () => new ApiError('The backend returned an unsupported evidence response. Refresh evidence or check the local server.', {code: 'MALFORMED_EVIDENCE'});

// Check method, ordering, missing fields and affected outputs before accepting the server policy result.
export function validateEvidenceResponse(value, {expectedRequestId, expectedAssessmentId, expectedModelVersion, expectedPolicyVersion} = {}) {
  if (!object(value) || value.schema_version !== '1.0.0' || value.method !== 'decision-impact-policy-v1'
      || value.evidence_policy_version !== 'evidence-impact-v1' || value.prediction_not_run !== true
      || !text(value.request_id) || !(value.assessment_id === null || text(value.assessment_id))
      || !text(value.model_version) || !text(value.assessment_policy_version)
      || !['SUFFICIENT', 'NEEDS_EVIDENCE', 'NEEDS_REVIEW', 'INFORMATIONAL'].includes(value.evidence_status)
      || !['READY', 'WITHHELD'].includes(value.risk_evidence_status)
      || !['COMPLETE', 'INCOMPLETE'].includes(value.affordability_status)
      || !['PASS', 'REVIEW'].includes(value.eligibility_status)
      || typeof value.emi_available !== 'boolean' || typeof value.combined_burden_available !== 'boolean'
      || value.required_evidence_total !== 9 || !Number.isInteger(value.required_evidence_present)
      || !strings(value.missing_fields) || !unique(value.missing_fields) || !value.missing_fields.every(field => required.has(field))
      || value.required_evidence_present !== 9 - value.missing_fields.length
      || !strings(value.requirements) || !strings(value.limitations)
      || !Array.isArray(value.items) || value.items.length > 24) throw malformed();
  let previous = -1;
  const identities = [];
  for (const [index, item] of value.items.entries()) {
    const level = priorities.indexOf(item?.priority);
    if (!object(item) || !fields.has(item.field) || !correctionFields.has(item.correction_field)
        || !text(item.evidence_name) || !text(item.issue_code) || !text(item.issue) || !text(item.reason)
        || !text(item.next_action) || !sources.has(item.source) || level < previous || level < 0
        || item.priority_rank !== index + 1 || !Array.isArray(item.affected_outputs)
        || !item.affected_outputs.length || item.affected_outputs.length > 4
        || !item.affected_outputs.every(effect => object(effect) && outputs.has(effect.output) && effects.has(effect.effect))
        || !unique(item.affected_outputs.map(effect => effect.output))) throw malformed();
    previous = level; identities.push(item.field + ':' + item.issue_code);
  }
  if (!unique(identities)) throw malformed();
  const blocked = value.items.some(item => item.priority === 'BLOCKING');
  const review = value.items.some(item => item.priority === 'REVIEW');
  const expectedStatus = blocked ? 'NEEDS_EVIDENCE' : review ? 'NEEDS_REVIEW' : value.items.length ? 'INFORMATIONAL' : 'SUFFICIENT';
  const riskBlocked = value.items.some(item => item.affected_outputs.some(effect => effect.output === 'HISTORICAL_RISK' && effect.effect === 'WITHHELD'));
  if (value.evidence_status !== expectedStatus || (value.missing_fields.length > 0 && !blocked)
      || (value.risk_evidence_status === 'WITHHELD') !== riskBlocked
      || (value.affordability_status === 'COMPLETE') !== value.combined_burden_available
      || (value.combined_burden_available && !value.emi_available)) throw malformed();
  if (expectedRequestId !== undefined && value.request_id !== expectedRequestId
      || expectedAssessmentId !== undefined && value.assessment_id !== expectedAssessmentId) {
    throw new ApiError('The evidence response belongs to a different request. Refresh evidence.', {code: 'EVIDENCE_CONTEXT_CHANGED'});
  }
  if (expectedModelVersion !== undefined && value.model_version !== expectedModelVersion
      || expectedPolicyVersion !== undefined && value.assessment_policy_version !== expectedPolicyVersion) {
    throw new ApiError('The model or policy changed. Reassess the original inputs before reviewing evidence.', {code: 'VERSION_CHANGED'});
  }
  return value;
}

/** Includes revision/pending state so a replaced or edited original cannot accept a late result. */
export function evidenceSignature(state) {
  return JSON.stringify([state?.revision, state?.pending, state?.modelVersion,
    state?.assessment ?? null, state?.draft ?? null]);
}

/** Read an immutable original or the existing volatile draft; never save a new profile. */
export function evidenceSource(state) {
  if (!state?.assessment && !state?.draft) return null;
  if (state.assessment && (!object(state.assessment.request) || state.assessment.request.term_months !== 36)
      || !state.assessment && (!object(state.draft?.values) || !['debt', 'dti', 'both'].includes(state.draft?.debtMode))) {
    throw new ApiError('The original inputs could not be recovered. Return to Assessment.', {code: 'INVALID_DRAFT'});
  }
  const assessment = state.assessment ? structuredClone(state.assessment) : null;
  if (assessment) validateAssessmentResponse(assessment.response);
  const values = assessment?.request ?? state.draft?.values;
  const mode = assessment ? 'both' : state.draft?.debtMode;
  const built = serializeApplication(values, mode);
  return {application: built.request, errors: built.errors, assessment,
    draft: !assessment, isDemo: Boolean(assessment?.isDemo ?? state.isDemo),
    signature: evidenceSignature(state)};
}

// Bind the request to the original assessment and expected model/policy versions.
export function buildEvidenceRequest(source, metadata, requestId) {
  if (!source || Object.keys(source.errors).length) throw new ApiError('Correct the original inputs before requesting evidence priority.', {code: 'INVALID_DRAFT', fieldErrors: source?.errors});
  if (typeof requestId !== 'string' || !/^[a-zA-Z0-9-]{8,128}$/.test(requestId)) {
    throw new ApiError('Secure request references are unavailable. Reload the local page and retry.', {code: 'INVALID_REQUEST_ID'});
  }
  if (!metadata?.model_loaded || !text(metadata.model_version) || !text(metadata.policy_version)) {
    throw new ApiError('The trusted model support is unavailable. Start the local backend and refresh evidence.', {code: 'MODEL_UNAVAILABLE'});
  }
  if (source.assessment && (source.assessment.response.risk.model_version !== metadata.model_version
      || source.assessment.response.eligibility.policy_version !== metadata.policy_version)) {
    throw new ApiError('The original model or policy is no longer current. Reassess the original inputs.', {code: 'VERSION_CHANGED'});
  }
  return {application: structuredClone(source.application), assessment_id: source.assessment?.response.assessment_id ?? null,
    expected_model_version: metadata.model_version, expected_policy_version: metadata.policy_version, request_id: requestId};
}

// Reuse the shared JSON transport; this endpoint returns evidence findings, not a new risk estimate.
// In plain English: Request the backend evidence review with current assessment/version references.
export async function getEvidencePriority(request, options = {}) {
  let response;
  try { response = await fetchJSON('/api/v1/evidence/priority', {...options, method: 'POST', body: request}); }
  catch (error) {
    if (error.status === 409) throw new ApiError('The model or policy changed. Refresh evidence or reassess the original inputs.', {code: 'VERSION_CHANGED', status: 409});
    throw error;
  }
  return validateEvidenceResponse(response, {expectedRequestId: request.request_id, expectedAssessmentId: request.assessment_id,
    expectedModelVersion: request.expected_model_version, expectedPolicyVersion: request.expected_policy_version});
}
