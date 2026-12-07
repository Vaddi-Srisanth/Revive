/**
 * Responsible Alternatives request/response boundary for bounded smaller loan amounts.
 * FastAPI computes EMI and policy; this module checks returned values, deltas and their original-assessment context.
 */
/** S7 amount-comparison transport. Financial calculations and selection stay on FastAPI. */
import {ApiError, fetchJSON, validateAssessmentResponse} from './api-client.js';
import {MODEL_FEATURES, serializeApplication} from './loan-contract.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const positive = value => finite(value) && value > 0;
const nonnegative = value => finite(value) && value >= 0;
const nullable = (value, check) => value === null || check(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 12000;
const reference = value => typeof value === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(value);
const strings = (value, limit = 8) => Array.isArray(value) && value.length <= limit && value.every(text);
const unique = values => new Set(values).size === values.length;
const required = new Set(MODEL_FEATURES.filter(field => !['emp_length', 'revol_util'].includes(field)));
const applicationFields = new Set([...MODEL_FEATURES, 'existing_monthly_debt_usd', 'term_months', 'request_id']);
const optionIds = new Set(['original', 'amount_90pct', 'amount_80pct', 'minimum_need']);
const optionKeys = ['option_id', 'label', 'loan_amnt', 'term_months', 'illustrative_apr', 'emi_usd',
  'existing_monthly_debt_usd', 'combined_burden_pct', 'total_interest_usd', 'total_repaid_usd',
  'eligibility', 'loan_amount_supported', 'missing_fields', 'support_warnings', 'assumptions',
  'tradeoffs', 'delta', 'policy_changed'];
const deltaFields = {loan_amnt_usd: 'loan_amnt', emi_usd: 'emi_usd', combined_burden_pp: 'combined_burden_pct',
  total_interest_usd: 'total_interest_usd', total_repaid_usd: 'total_repaid_usd'};
const topKeys = ['schema_version', 'method', 'alternatives_policy_version', 'model_version',
  'assessment_policy_version', 'assessment_id', 'request_id', 'prediction_not_run', 'risk_comparison_status',
  'minimum_financing_need_usd', 'max_candidates', 'comparison_status', 'baseline', 'alternatives',
  'no_valid_alternatives', 'reasons', 'assumptions', 'limitations'];
const keys = (value, names) => object(value) && Object.keys(value).length === names.length
  && names.every(name => Object.hasOwn(value, name));
const close = (a, b) => a === null || b === null ? a === b
  : finite(a) && finite(b) && Math.abs(a - b) <= 1e-10 * Math.max(1, Math.abs(a), Math.abs(b));
const malformed = () => new ApiError('The backend returned an unsupported alternatives response. Retry or check the local server.', {code: 'MALFORMED_ALTERNATIVES'});
const changed = () => new ApiError('The alternatives belong to a different original or request. Refresh the comparison.', {code: 'ALTERNATIVES_CONTEXT_CHANGED'});

// Every comparison row must preserve units, known/null financial values and illustrative policy structure.
function option(value) {
  if (!keys(value, optionKeys) || !optionIds.has(value.option_id) || !text(value.label)
      || !nullable(value.loan_amnt, positive) || value.term_months !== 36 || value.illustrative_apr !== 0.12
      || !nullable(value.emi_usd, positive) || !nullable(value.existing_monthly_debt_usd, nonnegative)
      || !nullable(value.combined_burden_pct, nonnegative) || !nullable(value.total_interest_usd, nonnegative)
      || !nullable(value.total_repaid_usd, positive)
      || !nullable(value.loan_amount_supported, v => typeof v === 'boolean')
      || !strings(value.missing_fields, 9) || !unique(value.missing_fields)
      || !value.missing_fields.every(field => required.has(field))
      || !strings(value.support_warnings, 24) || !strings(value.assumptions) || !strings(value.tradeoffs)
      || !keys(value.delta, Object.keys(deltaFields))
      || !Object.values(value.delta).every(v => nullable(v, finite))
      || typeof value.policy_changed !== 'boolean') throw malformed();
  const eligibility = value.eligibility;
  if (!keys(eligibility, ['status', 'policy_version', 'checks'])
      || !['PASS', 'REVIEW', 'FAIL'].includes(eligibility.status) || !text(eligibility.policy_version)
      || !Array.isArray(eligibility.checks) || eligibility.checks.length > 24
      || !eligibility.checks.every(check => keys(check, ['code', 'result', 'explanation'])
        && text(check.code) && ['PASS', 'REVIEW', 'FAIL', 'SKIPPED'].includes(check.result)
        && text(check.explanation))) throw malformed();
  const knownAmount = value.loan_amnt !== null;
  if ([value.emi_usd, value.total_interest_usd, value.total_repaid_usd].some(v => (v !== null) !== knownAmount)
      || (value.loan_amount_supported !== null) !== knownAmount
      || (value.combined_burden_pct !== null && (!knownAmount || value.existing_monthly_debt_usd === null))
      || (knownAmount && value.total_repaid_usd < value.loan_amnt)
      || (value.option_id !== 'original' && (!knownAmount || value.loan_amount_supported !== true))) throw malformed();
  return value;
}

/** Validate returned values and display deltas, never independently compute EMI or policy. */
// Check returned deltas and ordering; never recompute EMI or generate alternative risk in the browser.
export function validateAlternativesResponse(value, {request, assessment, metadata} = {}) {
  if (!keys(value, topKeys) || value.schema_version !== '1.0.0' || value.method !== 'bounded-smaller-amounts-v1'
      || value.alternatives_policy_version !== 'amount-comparison-v1' || value.prediction_not_run !== true
      || value.risk_comparison_status !== 'NOT_COMPUTED' || !reference(value.request_id)
      || !(value.assessment_id === null || reference(value.assessment_id))
      || !text(value.model_version) || value.model_version.length > 128
      || !text(value.assessment_policy_version) || value.assessment_policy_version.length > 128
      || !positive(value.minimum_financing_need_usd) || !Number.isInteger(value.max_candidates)
      || value.max_candidates < 1 || value.max_candidates > 3
      || !['AVAILABLE', 'INCOMPLETE', 'NO_VALID_ALTERNATIVES'].includes(value.comparison_status)
      || !Array.isArray(value.alternatives) || value.alternatives.length > value.max_candidates
      || typeof value.no_valid_alternatives !== 'boolean' || value.no_valid_alternatives !== !value.alternatives.length
      || !strings(value.reasons) || !strings(value.assumptions) || !strings(value.limitations)) throw malformed();
  const original = option(value.baseline);
  if (original.option_id !== 'original' || original.policy_changed
      || original.loan_amnt !== null && value.minimum_financing_need_usd > original.loan_amnt) throw malformed();
  const all = [original, ...value.alternatives.map(option)];
  if (!unique(all.map(item => item.option_id)) || !unique(value.alternatives.map(item => item.loan_amnt))) throw malformed();
  let previous = original.loan_amnt;
  for (const row of all) {
    if (row.eligibility.policy_version !== value.assessment_policy_version) throw malformed();
    for (const [key, field] of Object.entries(deltaFields)) {
      const before = original[field], after = row[field];
      const difference = before === null || after === null ? null : after - before;
      if (!close(row.delta[key], difference)) throw malformed();
    }
    if (row.option_id === 'original') continue;
    if (original.loan_amnt === null || row.loan_amnt >= previous
        || row.loan_amnt < value.minimum_financing_need_usd
        || !close(row.existing_monthly_debt_usd, original.existing_monthly_debt_usd)
        || (row.combined_burden_pct === null) !== (original.combined_burden_pct === null)
        || row.policy_changed !== (row.eligibility.status !== original.eligibility.status)) throw malformed();
    previous = row.loan_amnt;
  }
  const incomplete = original.combined_burden_pct === null;
  if (value.comparison_status !== (incomplete ? 'INCOMPLETE' : value.alternatives.length ? 'AVAILABLE' : 'NO_VALID_ALTERNATIVES')
      || (incomplete && !value.reasons.length) || (!value.alternatives.length && !value.reasons.length)) throw malformed();
  if (request) {
    if (value.request_id !== request.request_id || value.assessment_id !== (request.assessment_id ?? null)
        || value.minimum_financing_need_usd !== request.minimum_financing_need_usd
        || value.max_candidates !== (request.max_candidates ?? 3)
        || !close(original.loan_amnt, request.application?.loan_amnt ?? null)) throw changed();
    if (value.model_version !== request.expected_model_version
        || value.assessment_policy_version !== request.expected_policy_version) {
      throw new ApiError('The model or policy changed. Reassess before comparing amounts.', {code: 'VERSION_CHANGED'});
    }
  }
  if (assessment) {
    validateAssessmentResponse(assessment.response);
    const response = assessment.response, finance = response.affordability;
    if (!assessment.request || value.assessment_id !== response.assessment_id
        || !close(original.loan_amnt, assessment.request.loan_amnt ?? null)
        || !close(original.emi_usd, finance.emi_usd)
        || !close(original.existing_monthly_debt_usd, finance.existing_monthly_debt_usd)
        || !close(original.combined_burden_pct, finance.combined_burden_pct)
        || original.eligibility.status !== response.eligibility.status
        || original.eligibility.checks.length !== response.eligibility.checks.length
        || !original.eligibility.checks.every((check, index) => ['code', 'result', 'explanation'].every(key =>
          check[key] === response.eligibility.checks[index][key]))) throw changed();
    if (value.model_version !== response.risk.model_version
        || value.assessment_policy_version !== response.eligibility.policy_version) {
      throw new ApiError('The original model or policy is no longer current. Reassess the original.', {code: 'VERSION_CHANGED'});
    }
  }
  const bounds = metadata?.support?.numeric?.loan_amnt;
  if (bounds) {
    if (!nonnegative(bounds.min) || !positive(bounds.max) || bounds.min > bounds.max) throw malformed();
    for (const row of all) {
      if (row.loan_amnt !== null && row.loan_amount_supported !== (row.loan_amnt >= bounds.min && row.loan_amnt <= bounds.max)) throw malformed();
    }
  }
  return value;
}

/** Bind an unchanged typed original to one explicit minimum-need comparison. */
// An unchanged typed original and an explicit positive minimum need are required before requesting alternatives.
export function buildAlternativesRequest(assessment, metadata, minimumNeed, requestId) {
  if (!assessment?.request || !object(assessment.request) || assessment.request.term_months !== 36
      || Object.keys(assessment.request).some(field => !applicationFields.has(field))) {
    throw new ApiError('A verified original assessment is required. Return to Assessment.', {code: 'INVALID_BASELINE'});
  }
  validateAssessmentResponse(assessment.response);
  const built = serializeApplication(assessment.request, 'both');
  if (Object.keys(built.errors).length || [...MODEL_FEATURES, 'existing_monthly_debt_usd'].some(field =>
    !Object.is(assessment.request[field] ?? null, built.request[field]))) {
    throw new ApiError('The original inputs are not a current typed assessment. Reassess them first.', {code: 'INVALID_BASELINE', fieldErrors: built.errors});
  }
  const raw = typeof minimumNeed === 'string' ? minimumNeed.trim() : minimumNeed;
  const decimal = /^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const need = ['string', 'number'].includes(typeof raw) && raw !== ''
    && (typeof raw !== 'string' || decimal.test(raw)) ? Number(raw) : NaN;
  if (!positive(need) || (assessment.request.loan_amnt !== null && need > assessment.request.loan_amnt)) {
    throw new ApiError('Enter a positive minimum borrowing need no greater than the original requested amount.',
      {code: 'VALIDATION_ERROR', fieldErrors: {minimum_financing_need_usd: 'Enter a positive USD amount no greater than the original loan request.'}});
  }
  if (!reference(requestId)) throw new ApiError('Secure request references are unavailable. Reload and retry.', {code: 'INVALID_REQUEST_ID'});
  if (!metadata?.model_loaded || !text(metadata.model_version) || !text(metadata.policy_version)) {
    throw new ApiError('Trusted amount support is unavailable. Refresh backend status.', {code: 'MODEL_UNAVAILABLE'});
  }
  if (assessment.response.risk.model_version !== metadata.model_version
      || assessment.response.eligibility.policy_version !== metadata.policy_version) {
    throw new ApiError('The original model or policy changed. Reassess before comparing amounts.', {code: 'VERSION_CHANGED'});
  }
  return {application: structuredClone(assessment.request), minimum_financing_need_usd: need, max_candidates: 3,
    assessment_id: assessment.response.assessment_id, expected_model_version: metadata.model_version,
    expected_policy_version: metadata.policy_version, request_id: requestId};
}

// Only the real alternatives endpoint supplies these financial rows; model-version conflicts stay explicit errors.
// In plain English: Send the current bounded alternatives request and validate the genuine financial response.
export async function getAlternatives(request, {assessment, metadata, ...options} = {}) {
  let response;
  try { response = await fetchJSON('/api/v1/alternatives', {...options, method: 'POST', body: request}); }
  catch (error) {
    if (error.status === 409) throw new ApiError('The model or policy changed. Reassess before comparing amounts.', {code: 'VERSION_CHANGED', status: 409});
    throw error;
  }
  return validateAlternativesResponse(response, {request, assessment, metadata});
}
