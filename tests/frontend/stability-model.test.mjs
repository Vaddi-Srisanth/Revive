import test from 'node:test';
import assert from 'node:assert/strict';
import {FICTIONAL_APPLICANT, MODEL_FEATURES} from '../../frontend/assets/js/loan-contract.js';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {baselineControls, buildScenario, compareAssessments} from '../../frontend/assets/js/stability-model.js';

// Synthetic unit fixtures: none of these test probabilities is a measured prediction.
function assessment(requestOverrides = {}, responseOverrides = {}) {
  return {
    request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-original', ...requestOverrides},
    response: {
      schema_version: '1.0.0', assessment_id: 'synthetic-assessment',
      eligibility: {status: 'PASS', policy_version: 'synthetic-policy', checks: []},
      risk: {status: 'AVAILABLE', predicted_chargeoff_probability: 0.125, risk_band: null,
        target_definition: TARGET_DEFINITION, model_version: 'synthetic-model', reason_codes: []},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 498.214647,
        existing_monthly_debt_usd: 1000, combined_burden_pct: 29.96429294, assumptions: ['Synthetic unit fixture.']},
      evidence: {missing_fields: [], warnings: []}, support: {in_distribution: true, warnings: []},
      next_action: 'CONTINUE_REVIEW', limitations: ['Synthetic fixture, not measured model output.'],
      ...responseOverrides,
    },
    createdAt: 1794571200000, isDemo: true,
  };
}
const id = 'synthetic-scenario';
const controls = (a, overrides = {}) => ({...baselineControls(a), ...overrides});
const withoutId = (request) => Object.fromEntries(Object.entries(request).filter(([key]) => key !== 'request_id'));

test('zero change preserves exact baseline request, including a tolerated DTI/debt mismatch', () => {
  const a = assessment({dti: 20.3});
  const before = structuredClone(a);
  for (const debtMode of ['fixed-debt', 'explicit-dti']) {
    const result = buildScenario(a, controls(a, {debtMode}), {requestId: id});
    assert.deepEqual(result.errors, {});
    assert.deepEqual(withoutId(result.request), withoutId(a.request));
    assert.equal(result.request.request_id, id);
    assert.match(result.assumptions.join(' '), /retained exactly/);
  }
  assert.deepEqual(a, before);
});

test('loan-only scenarios retain original financial inputs and all remaining model evidence', () => {
  const a = assessment({dti: 20.5, emp_length: null, revol_util: null, delinq_2yrs: 0});
  const result = buildScenario(a, controls(a, {loan_amnt: '12000'}), {requestId: id});
  assert.deepEqual(result.errors, {});
  assert.equal(result.request.loan_amnt, 12000);
  for (const field of MODEL_FEATURES.filter((field) => field !== 'loan_amnt')) assert.equal(result.request[field], a.request[field]);
  assert.equal(result.request.existing_monthly_debt_usd, 1000);
  assert.equal(result.request.term_months, 36);
});

test('income scenarios send the actual baseline debt and leave DTI derivation to FastAPI', () => {
  const a = assessment({dti: 20.3});
  const result = buildScenario(a, controls(a, {annual_inc: '54000', loan_amnt: '13500'}), {requestId: id});
  assert.deepEqual(result.errors, {});
  assert.equal(result.request.annual_inc, 54000);
  assert.equal(result.request.loan_amnt, 13500);
  assert.equal(result.request.dti, null);
  assert.equal(result.request.existing_monthly_debt_usd, a.response.affordability.existing_monthly_debt_usd);
  for (const field of MODEL_FEATURES.filter((field) => !['loan_amnt', 'annual_inc', 'dti'].includes(field))) assert.equal(result.request[field], a.request[field]);
  assert.match(result.assumptions.join(' '), /held fixed/);
});

test('explicit DTI replaces the debt assumption and never double counts baseline obligations', () => {
  const a = assessment();
  const result = buildScenario(a, controls(a, {debtMode: 'explicit-dti', annual_inc: '54000', dti: '25'}), {requestId: id});
  assert.equal(result.request.dti, 25);
  assert.equal(result.request.existing_monthly_debt_usd, null);
  assert.equal(result.request.annual_inc, 54000);
  assert.match(result.assumptions.join(' '), /does not add/);
  const changedOnlyDti = buildScenario(a, controls(a, {debtMode: 'explicit-dti', dti: '21'}), {requestId: id});
  assert.equal(changedOnlyDti.request.existing_monthly_debt_usd, null);
});

test('zero obligations and zero DTI remain known zero values', () => {
  const a = assessment({dti: 0, existing_monthly_debt_usd: 0});
  a.response.affordability.existing_monthly_debt_usd = 0;
  const fixed = buildScenario(a, controls(a, {annual_inc: '54000'}), {requestId: id});
  assert.equal(fixed.request.existing_monthly_debt_usd, 0);
  assert.equal(fixed.request.dti, null);
  const explicit = buildScenario(assessment(), controls(assessment(), {debtMode: 'explicit-dti', dti: '0'}), {requestId: id});
  assert.equal(explicit.request.dti, 0);
  assert.equal(explicit.request.existing_monthly_debt_usd, null);
});

test('missing financial anchor blocks income change until DTI is explicitly supplied', () => {
  const a = assessment({dti: null, existing_monthly_debt_usd: null});
  a.response.affordability.existing_monthly_debt_usd = null;
  assert.equal(baselineControls(a).dti, '');
  const fixed = buildScenario(a, controls(a, {annual_inc: '54000'}), {requestId: id});
  assert.equal(fixed.request, null);
  assert.match(fixed.errors.debtMode, /unavailable/);
  const explicit = buildScenario(a, controls(a, {debtMode: 'explicit-dti', annual_inc: '54000', dti: '20'}), {requestId: id});
  assert.deepEqual(explicit.errors, {});
  assert.equal(explicit.request.dti, 20);
  assert.equal(explicit.request.existing_monthly_debt_usd, null);
});

test('display-only baseline DTI uses returned backend debt, never proposed EMI', () => {
  const a = assessment({dti: null});
  assert.equal(baselineControls(a).dti, '20');
  a.response.affordability.emi_usd = 999;
  assert.equal(baselineControls(a).dti, '20');
  const large = assessment({dti: null, annual_inc: 1e308});
  large.response.affordability.existing_monthly_debt_usd = 1e308;
  assert.equal(baselineControls(large).dti, '1200');
  a.request.annual_inc = null;
  assert.equal(baselineControls(a).dti, '');
});

test('typed numerical controls reject missing, nonfinite, negative and malformed inputs', () => {
  const a = assessment();
  for (const value of ['', null, true, {}, 'NaN', 'Infinity', '1e999', '0x10', '1,000', '-1', '0', '1e-400']) {
    for (const field of ['loan_amnt', 'annual_inc']) {
      const result = buildScenario(a, controls(a, {[field]: value}), {requestId: id});
      assert.equal(result.request, null, `${field}: ${String(value)}`);
      assert.ok(result.errors[field]);
    }
  }
  for (const value of ['', null, false, '-1', '-1e-400', 'NaN']) {
    assert.ok(buildScenario(a, controls(a, {debtMode: 'explicit-dti', dti: value}), {requestId: id}).errors.dti);
  }
  assert.ok(buildScenario(a, controls(a, {debtMode: 'unsupported'}), {requestId: id}).errors.debtMode);
});

test('hidden DTI input is ignored in fixed-debt mode and inputs are never clipped to guessed support', () => {
  const a = assessment();
  const result = buildScenario(a, controls(a, {annual_inc: '54000', dti: 'not a number', loan_amnt: '999999999'}), {requestId: id});
  assert.deepEqual(result.errors, {});
  assert.equal(result.request.loan_amnt, 999999999);
  assert.equal(result.request.dti, null);
});

test('scenario request construction is deterministic, immutable and limited to the contract', () => {
  const a = assessment();
  const input = controls(a, {annual_inc: '54000', unknown_control: 'ignored'});
  const before = structuredClone({a, input});
  assert.deepEqual(buildScenario(a, input, {requestId: id}), buildScenario(a, input, {requestId: id}));
  assert.deepEqual({a, input}, before);
  assert.deepEqual(Object.keys(buildScenario(a, input, {requestId: id}).request).sort(), [...MODEL_FEATURES, 'term_months', 'existing_monthly_debt_usd', 'request_id'].sort());
  assert.throws(() => buildScenario(a, input, {requestId: 'bad'}), {code: 'INVALID_REQUEST_ID'});
});

test('comparisons use raw API precision with dollar and percentage-point units', () => {
  const a = assessment();
  const s = assessment({annual_inc: 54000, dti: null});
  s.response.risk.predicted_chargeoff_probability = 0.13123456;
  s.response.affordability.combined_burden_pct = 33.2936588222;
  s.response.affordability.emi_usd = 400.123456;
  const result = compareAssessments(a, s);
  assert.equal(result.riskDeltaPp, 100 * (0.13123456 - 0.125));
  assert.equal(result.burdenDeltaPp, 33.2936588222 - 29.96429294);
  assert.equal(result.emiDeltaUsd, 400.123456 - 498.214647);
  assert.equal(result.debtDeltaUsd, 0);
  assert.equal(result.baselineDti, 20);
  assert.equal(result.scenarioDti, 1000 * 1200 / 54000);
  assert.deepEqual(result.changedFeatures.map((x) => x.field), ['annual_inc', 'dti']);
  assert.equal(result.unchangedFeatures.length, 9);
  assert.equal(result.policyChanged, false);
  assert.match(result.dtiSources.scenario, /Display-derived/);
});

test('explicit DTI financial assumptions and actual policy transitions are described accurately', () => {
  const a = assessment(), s = assessment({dti: 25, annual_inc: 54000, existing_monthly_debt_usd: null});
  s.response.affordability.existing_monthly_debt_usd = 1125;
  s.response.eligibility.status = 'REVIEW';
  const result = compareAssessments(a, s, {debtMode: 'explicit-dti'});
  assert.equal(result.debtDeltaUsd, 125);
  assert.equal(result.scenarioDti, 25);
  assert.equal(result.policyChanged, true);
  assert.match(result.assumptions.join(' '), /replaces/);
});

test('withheld risk and unavailable finance remain null, while genuine zero risk remains zero', () => {
  const a = assessment(), s = assessment({fico_range_low: null});
  s.response.risk = {...s.response.risk, status: 'WITHHELD', predicted_chargeoff_probability: null, reason_codes: ['REQUIRED_EVIDENCE_MISSING']};
  s.response.affordability.emi_usd = null;
  s.response.affordability.combined_burden_pct = null;
  s.response.affordability.existing_monthly_debt_usd = null;
  const unavailable = compareAssessments(a, s);
  assert.equal(unavailable.riskDeltaPp, null);
  assert.equal(unavailable.emiDeltaUsd, null);
  assert.equal(unavailable.burdenDeltaPp, null);
  assert.equal(unavailable.debtDeltaUsd, null);
  const zero = assessment();zero.response.risk.predicted_chargeoff_probability = 0;
  assert.equal(compareAssessments(a, zero).riskDeltaPp, -12.5);
  assert.equal(compareAssessments(zero, zero).riskDeltaPp, 0);
});

test('model or policy mismatch and malformed API responses cannot produce a comparison', () => {
  const a = assessment(), s = assessment();
  s.response.risk.model_version = 'synthetic-new-version';
  assert.throws(() => compareAssessments(a, s), {code: 'MODEL_VERSION_CHANGED'});
  s.response.risk.model_version = a.response.risk.model_version;
  s.response.eligibility.policy_version = 'synthetic-new-policy';
  assert.throws(() => compareAssessments(a, s), {code: 'POLICY_VERSION_CHANGED'});
  s.response.eligibility.policy_version = a.response.eligibility.policy_version;
  s.response.risk.predicted_chargeoff_probability = null;
  assert.throws(() => compareAssessments(a, s), {code: 'MALFORMED_RESPONSE'});
  assert.throws(() => baselineControls({...a, request: {...a.request, term_months: 60}}), {code: 'INVALID_BASELINE'});
});
