/**
 * Build one hypothetical request and compare two genuine API responses for the Stability Lab.
 * The name model here means a browser comparison helper, not an ML estimator or a causal explanation.
 */
/** Deterministic scenario requests and display deltas; inference and finance stay on FastAPI. */
import {MODEL_FEATURES, featureLabel} from './loan-contract.js';
import {ApiError, validateAssessmentResponse} from './api-client.js';

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const asControl = (value) => finite(value) ? String(value) : '';
const delta = (baseline, scenario) => finite(baseline) && finite(scenario) ? scenario - baseline : null;

function verified(assessment) {
  if (!assessment?.request || typeof assessment.request !== 'object' || Array.isArray(assessment.request)
      || assessment.request.term_months !== 36) {
    throw new ApiError('A verified 36-month baseline assessment is required. Return to Assessment.', {code: 'INVALID_BASELINE'});
  }
  validateAssessmentResponse(assessment.response);
  return assessment;
}

/** Input-accounting display only. Returned API debt never includes the proposed EMI. */
function accountingDti(assessment) {
  const supplied = assessment.request.dti;
  if (finite(supplied)) return supplied;
  const debt = assessment.response.affordability.existing_monthly_debt_usd;
  const income = assessment.request.annual_inc;
  if (!finite(debt) || !finite(income) || income <= 0) return null;
  const value = (debt / income) * 1200;
  return finite(value) ? value : null;
}

function dtiSource(assessment) {
  if (finite(assessment.request.dti)) return 'Supplied model DTI, retained exactly.';
  return accountingDti(assessment) === null
    ? 'Unavailable: missing income or existing-obligation evidence.'
    : 'Display-derived from backend existing debt and annual income; FastAPI normalizes model DTI.';
}

export function baselineControls(baselineAssessment) {
  const baseline = verified(baselineAssessment);
  return {
    loan_amnt: asControl(baseline.request.loan_amnt),
    annual_inc: asControl(baseline.request.annual_inc),
    dti: asControl(accountingDti(baseline)),
    debtMode: 'fixed-debt',
  };
}

function numberInput(value, field, errors, {positive = false} = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (!['string', 'number'].includes(typeof raw) || raw === ''
      || (typeof raw === 'string' && !decimal.test(raw))) {
    errors[field] = positive ? 'Enter a hypothetical amount greater than zero.' : 'Enter a hypothetical DTI of zero or more.';
    return null;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) errors[field] = 'Enter a finite number.';
  else if (typeof raw === 'string' && parsed === 0 && /[1-9]/.test(raw.toLowerCase().split('e')[0])) {
    errors[field] = 'This number is too small to represent accurately.';
  } else if (positive ? parsed <= 0 : parsed < 0) {
    errors[field] = positive ? 'Enter an amount greater than zero.' : 'Enter zero or a positive DTI.';
  }
  return errors[field] ? null : parsed;
}

const originalAccountingNote = 'No income or DTI change: the original DTI/debt source is retained exactly, including the API-accepted consistency tolerance.';
const fixedDebtNote = 'Existing monthly debt is held fixed at the baseline API amount. FastAPI derives DTI from the scenario income; proposed EMI is excluded from model DTI.';
const explicitDtiNote = 'The entered DTI replaces the existing-obligation assumption. FastAPI derives hypothetical debt from scenario income and DTI; it does not add that debt to the original obligations.';

// Copy the baseline first, change only the permitted controls and leave debt normalization to FastAPI.
// In plain English: Create a financially consistent hypothetical request from the original; keep unrelated model features unchanged.
export function buildScenario(baselineAssessment, controls = {}, {requestId} = {}) {
  const baseline = verified(baselineAssessment);
  const input = {...baselineControls(baseline), ...controls};
  const errors = {};
  const loan = numberInput(input.loan_amnt, 'loan_amnt', errors, {positive: true});
  const income = numberInput(input.annual_inc, 'annual_inc', errors, {positive: true});
  const mode = input.debtMode;
  if (!['fixed-debt', 'explicit-dti'].includes(mode)) errors.debtMode = 'Choose how hypothetical existing obligations should be handled.';
  const dti = mode === 'explicit-dti' ? numberInput(input.dti, 'dti', errors) : null;
  if (Object.keys(errors).length) return {request: null, errors, assumptions: []};

  const request = Object.fromEntries([...MODEL_FEATURES, 'existing_monthly_debt_usd'].map((field) => [field, baseline.request[field] ?? null]));
  request.term_months = 36;
  request.loan_amnt = loan;
  request.annual_inc = income;
  const incomeUnchanged = income === baseline.request.annual_inc;
  const dtiUnchanged = mode === 'fixed-debt' || dti === accountingDti(baseline);
  let assumptions;
  // Preserve a tolerated original DTI/debt pair exactly when no financial source changed.
  if (incomeUnchanged && dtiUnchanged) {
    // Recomputing an accepted DTI/debt pair could change an otherwise identical model input.
    assumptions = [originalAccountingNote];
  } else if (mode === 'fixed-debt') {
    const debt = baseline.response.affordability.existing_monthly_debt_usd;
    if (!finite(debt) || debt < 0) {
      errors.debtMode = 'Baseline existing monthly debt is unavailable. Return to Assessment or explicitly enter a hypothetical DTI.';
      return {request: null, errors, assumptions: []};
    }
    request.existing_monthly_debt_usd = debt;
    request.dti = null;
    assumptions = [fixedDebtNote];
  } else {
    request.dti = dti;
    request.existing_monthly_debt_usd = null;
    assumptions = [explicitDtiNote];
  }
  const id = requestId ?? globalThis.crypto?.randomUUID?.();
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,128}$/.test(id)) {
    throw new ApiError('A secure scenario request reference is unavailable. Reload and try again.', {code: 'INVALID_REQUEST_ID'});
  }
  request.request_id = id;
  return {request, errors, assumptions};
}

// Differences are display arithmetic on genuine results: dollars for money and percentage points for percentages.
// In plain English: Measure baseline versus scenario differences, including percentage-point changes, without causal claims.
export function compareAssessments(baselineAssessment, scenarioAssessment, {debtMode = 'fixed-debt'} = {}) {
  const baseline = verified(baselineAssessment), scenario = verified(scenarioAssessment);
  if (baseline.response.risk.model_version !== scenario.response.risk.model_version) {
    throw new ApiError('The model version changed. Reassess the original application before comparing.', {code: 'MODEL_VERSION_CHANGED'});
  }
  if (baseline.response.eligibility.policy_version !== scenario.response.eligibility.policy_version) {
    throw new ApiError('The policy version changed. Reassess the original application before comparing.', {code: 'POLICY_VERSION_CHANGED'});
  }
  const baselineDti = accountingDti(baseline), scenarioDti = accountingDti(scenario);
  const before = baseline.response, after = scenario.response;
  const bothAvailable = before.risk.status === 'AVAILABLE' && after.risk.status === 'AVAILABLE';
  const changedFeatures = [], unchangedFeatures = [];
  for (const field of MODEL_FEATURES) {
    const a = field === 'dti' ? baselineDti : baseline.request[field] ?? null;
    const b = field === 'dti' ? scenarioDti : scenario.request[field] ?? null;
    if (Object.is(a, b)) unchangedFeatures.push({field, label: featureLabel(field), value: a});
    else changedFeatures.push({field, label: featureLabel(field), baseline: a, scenario: b});
  }
  const originalFinancialInputs = ['annual_inc', 'dti', 'existing_monthly_debt_usd'].every((field) =>
    Object.is(baseline.request[field] ?? null, scenario.request[field] ?? null));
  return {
    riskDeltaPp: bothAvailable ? 100 * delta(before.risk.predicted_chargeoff_probability, after.risk.predicted_chargeoff_probability) : null,
    emiDeltaUsd: delta(before.affordability.emi_usd, after.affordability.emi_usd),
    burdenDeltaPp: delta(before.affordability.combined_burden_pct, after.affordability.combined_burden_pct),
    debtDeltaUsd: delta(before.affordability.existing_monthly_debt_usd, after.affordability.existing_monthly_debt_usd),
    policyChanged: before.eligibility.status !== after.eligibility.status,
    baselineDti, scenarioDti, changedFeatures, unchangedFeatures,
    dtiSources: {baseline: dtiSource(baseline), scenario: dtiSource(scenario)},
    assumptions: [originalFinancialInputs ? originalAccountingNote : debtMode === 'explicit-dti' ? explicitDtiNote : fixedDebtNote],
  };
}
