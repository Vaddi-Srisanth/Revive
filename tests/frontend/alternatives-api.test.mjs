import test from 'node:test';
import assert from 'node:assert/strict';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {buildAlternativesRequest, getAlternatives, validateAlternativesResponse} from '../../frontend/assets/js/alternatives-api.js';

// Synthetic API-contract fixtures only. These rounded finance/probability values
// are not measured FastAPI output and never enter the running application.
function assessment() {
  return {
    request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-original-request'},
    response: {
      schema_version: '1.0.0', assessment_id: 'synthetic-assessment-id',
      risk: {status: 'AVAILABLE', predicted_chargeoff_probability: 0.125, risk_band: null,
        target_definition: TARGET_DEFINITION, model_version: 'synthetic-only-model', reason_codes: []},
      eligibility: {status: 'PASS', policy_version: 'demo-policy-v1',
        checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic illustrative check.'}]},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 500,
        existing_monthly_debt_usd: 1000, combined_burden_pct: 30, assumptions: ['Synthetic finance fixture.']},
      evidence: {missing_fields: [], warnings: []}, support: {in_distribution: null, warnings: []},
      next_action: 'CONTINUE_REVIEW', limitations: ['Synthetic historical demonstration fixture.'],
    },
    createdAt: Date.UTC(2026, 10, 14), isDemo: true,
  };
}
const metadata = () => ({model_loaded: true, model_version: 'synthetic-only-model', policy_version: 'demo-policy-v1',
  support: {numeric: {loan_amnt: {min: 500, max: 35000}}}});
const id = 'synthetic-alternatives-request';

function response(original = assessment(), {count = 3, minimum = 9000} = {}) {
  const a = original.response.affordability;
  const known = original.request.loan_amnt !== null;
  const originalMoney = {loan_amnt_usd: original.request.loan_amnt, emi_usd: a.emi_usd,
    combined_burden_pp: a.combined_burden_pct, total_interest_usd: known ? 3000 : null,
    total_repaid_usd: known ? 18000 : null};
  const row = (option_id, label, loan_amnt, emi_usd, burden, interest, repaid) => {
    const values = {loan_amnt_usd: loan_amnt, emi_usd, combined_burden_pp: burden,
      total_interest_usd: interest, total_repaid_usd: repaid};
    return {option_id, label, loan_amnt, term_months: 36, illustrative_apr: 0.12, emi_usd,
      existing_monthly_debt_usd: a.existing_monthly_debt_usd, combined_burden_pct: burden,
      total_interest_usd: interest, total_repaid_usd: repaid,
      eligibility: structuredClone(original.response.eligibility), loan_amount_supported: loan_amnt === null ? null : true,
      missing_fields: [...original.response.evidence.missing_fields], support_warnings: [],
      assumptions: ['Synthetic fixed-rate financial assumption.'], tradeoffs: ['Synthetic less-financing tradeoff.'],
      delta: Object.fromEntries(Object.entries(values).map(([key, value]) => [key,
        value === null || originalMoney[key] === null ? null : value - originalMoney[key]])), policy_changed: false};
  };
  const baseline = row('original', 'Original requested amount', original.request.loan_amnt,
    a.emi_usd, a.combined_burden_pct, originalMoney.total_interest_usd, originalMoney.total_repaid_usd);
  const candidates = known ? [
    row('amount_90pct', '90% synthetic comparison', 13500, 450, a.combined_burden_pct === null ? null : 29, 2700, 16200),
    row('amount_80pct', '80% synthetic comparison', 12000, 400, a.combined_burden_pct === null ? null : 28, 2400, 14400),
    row('minimum_need', 'Smallest supported synthetic comparison', 9000, 300, a.combined_burden_pct === null ? null : 26, 1800, 10800),
  ].slice(0, count) : [];
  return {schema_version: '1.0.0', method: 'bounded-smaller-amounts-v1', alternatives_policy_version: 'amount-comparison-v1',
    model_version: original.response.risk.model_version, assessment_policy_version: original.response.eligibility.policy_version,
    assessment_id: original.response.assessment_id, request_id: id, prediction_not_run: true,
    risk_comparison_status: 'NOT_COMPUTED', minimum_financing_need_usd: minimum, max_candidates: 3,
    comparison_status: a.combined_burden_pct === null ? 'INCOMPLETE' : candidates.length ? 'AVAILABLE' : 'NO_VALID_ALTERNATIVES',
    baseline, alternatives: candidates, no_valid_alternatives: !candidates.length,
    reasons: a.combined_burden_pct === null ? ['Synthetic unavailable burden; partial illustration.']
      : candidates.length ? [] : ['Synthetic no valid smaller supported amount.'],
    assumptions: ['Synthetic36month12%nominal example; no lender quotation.'],
    limitations: ['Synthetic finance-only fixture. No alternative historical risk was computed.']};
}
const ok = value => ({ok: true, status: 200, headers: {get: () => 'application/json'}, json: async () => structuredClone(value)});
const request = original => buildAlternativesRequest(original, metadata(), '9000', id);

test('valid finance-only response is context-bound and preserves precise dollar/pp deltas', () => {
  const original = assessment(), value = response(original), built = request(original);
  assert.equal(validateAlternativesResponse(value, {request: built, assessment: original, metadata: metadata()}), value);
  assert.equal(value.alternatives[0].delta.emi_usd, -50);
  assert.equal(value.alternatives[0].delta.combined_burden_pp, -1);
  assert.equal(value.alternatives[0].delta.total_interest_usd, -300);
  assert.equal(value.risk_comparison_status, 'NOT_COMPUTED');
});

test('request builder preserves the original typed source including tolerated DTI/debt pair and unknowns', () => {
  const original = assessment(); original.request.dti = 20.5; original.request.fico_range_low = null;
  original.response.risk = {...original.response.risk, status: 'WITHHELD', predicted_chargeoff_probability: null};
  const before = structuredClone(original);
  const built = request(original);
  assert.deepEqual(built.application, original.request);
  assert.equal(built.application.dti, 20.5);
  assert.equal(built.application.fico_range_low, null);
  built.application.loan_amnt = 12000;
  assert.deepEqual(original, before);
  assert.equal(built.assessment_id, before.response.assessment_id);
  assert.equal(built.max_candidates, 3);
});

test('typed positive minimum need never defaults, clips or becomes a false zero', () => {
  for (const value of ['', ' ', undefined, null, true, false, {}, 'NaN', 'Infinity', NaN, Infinity,
    '-1', -1, 0, '0', '0x10', '1,000', '1e999', '1e-400', 15000.01]) {
    assert.throws(() => buildAlternativesRequest(assessment(), metadata(), value, id),
      error => error.code === 'VALIDATION_ERROR' && Boolean(error.fieldErrors.minimum_financing_need_usd), String(value));
  }
  for (const value of ['9000', '+9000', '9e3', ' 9000 ', 9000]) {
    assert.equal(buildAlternativesRequest(assessment(), metadata(), value, id).minimum_financing_need_usd, 9000);
  }
});

test('request builder requires genuine current original and safe request context', () => {
  assert.throws(() => buildAlternativesRequest(null, metadata(), 9000, id), {code: 'INVALID_BASELINE'});
  const original = assessment();
  for (const value of [null, 'bad', 'x'.repeat(129), 'unsafe query?']) {
    assert.throws(() => buildAlternativesRequest(original, metadata(), 9000, value), {code: 'INVALID_REQUEST_ID'});
  }
  assert.throws(() => buildAlternativesRequest(original, {...metadata(), model_loaded: false}, 9000, id), {code: 'MODEL_UNAVAILABLE'});
  assert.throws(() => buildAlternativesRequest(original, {...metadata(), model_version: 'different'}, 9000, id), {code: 'VERSION_CHANGED'});
  assert.throws(() => buildAlternativesRequest(original, {...metadata(), policy_version: 'different'}, 9000, id), {code: 'VERSION_CHANGED'});
  const malformed = assessment(); malformed.request.annual_inc = '60000';
  assert.throws(() => request(malformed), {code: 'INVALID_BASELINE'});
  malformed.request.annual_inc = 60000; malformed.request.private_extra = 'must not transmit';
  assert.throws(() => request(malformed), {code: 'INVALID_BASELINE'});
});

test('withheld original risk stays separate from available financial illustrations', () => {
  const original = assessment(); original.request.fico_range_low = null;
  original.response.risk.status = 'WITHHELD'; original.response.risk.predicted_chargeoff_probability = null;
  original.response.evidence.missing_fields = ['fico_range_low'];
  original.response.eligibility.status = 'REVIEW';
  const value = response(original);
  assert.equal(validateAlternativesResponse(value, {request: request(original), assessment: original}), value);
  assert.equal(value.risk_comparison_status, 'NOT_COMPUTED');
  assert.equal(original.response.risk.predicted_chargeoff_probability, null);
});

test('partial financial information keeps unavailable burdens and changes null', () => {
  const original = assessment(); original.request.annual_inc = null;
  original.response.affordability.combined_burden_pct = null;
  original.response.eligibility.status = 'REVIEW'; original.response.evidence.missing_fields = ['annual_inc'];
  original.response.risk.status = 'WITHHELD'; original.response.risk.predicted_chargeoff_probability = null;
  const value = response(original);
  assert.equal(validateAlternativesResponse(value, {assessment: original}), value);
  assert.equal(value.comparison_status, 'INCOMPLETE');
  assert.equal(value.baseline.delta.combined_burden_pp, null);
  assert.ok(value.alternatives.every(row => row.combined_burden_pct === null && row.delta.combined_burden_pp === null));
  const missingAmount = assessment(); missingAmount.request.loan_amnt = null;
  missingAmount.response.affordability.emi_usd = null; missingAmount.response.affordability.combined_burden_pct = null;
  missingAmount.response.risk.status = 'WITHHELD'; missingAmount.response.risk.predicted_chargeoff_probability = null;
  missingAmount.response.eligibility.status = 'REVIEW';
  assert.equal(validateAlternativesResponse(response(missingAmount), {assessment: missingAmount}).no_valid_alternatives, true);
});

test('known zero debt is distinct from unavailable debt and zero deltas remain numeric', () => {
  const original = assessment(); original.request.dti = 0; original.request.existing_monthly_debt_usd = 0;
  original.response.affordability.existing_monthly_debt_usd = 0;
  const value = response(original);
  assert.equal(validateAlternativesResponse(value, {assessment: original}), value);
  assert.equal(value.baseline.delta.emi_usd, 0);
  assert.ok(value.alternatives.every(row => row.existing_monthly_debt_usd === 0));
});

test('honest no-alternative response has an explicit reason and unchanged original', () => {
  const original = assessment(), value = response(original, {count: 0, minimum: 15000});
  assert.equal(validateAlternativesResponse(value, {assessment: original}), value);
  assert.equal(value.comparison_status, 'NO_VALID_ALTERNATIVES');
  assert.equal(value.baseline.loan_amnt, original.request.loan_amnt);
});

test('malformed or fabricated prediction fields cannot become successful alternatives', () => {
  const mutations = [
    value => { value.prediction_not_run = false; },
    value => { value.risk_comparison_status = 'AVAILABLE'; },
    value => { value.predicted_chargeoff_probability = 0.1; },
    value => { value.alternatives[0].model_risk_probability = 0.1; },
    value => { value.baseline.risk = {status: 'AVAILABLE', predicted_chargeoff_probability: 0}; },
    value => { value.alternatives[0].emi_usd = -1; },
    value => { value.alternatives[0].term_months = 60; },
    value => { value.alternatives[0].illustrative_apr = 0.1; },
    value => { value.alternatives[0].delta.emi_usd = null; },
    value => { value.alternatives[0].delta.combined_burden_pp = -0.01; },
    value => { value.alternatives[0].delta.total_interest_usd = NaN; },
    value => { value.alternatives[0].total_repaid_usd = null; },
    value => { value.no_valid_alternatives = true; },
    value => { value.alternatives.push(structuredClone(value.alternatives[0])); },
    value => { value.alternatives[0].loan_amount_supported = false; },
    value => { value.comparison_status = 'INCOMPLETE'; },
    value => { value.alternatives[0].support_warnings = [null]; },
    value => { value.alternatives[0].missing_fields = ['private_unsupported_key']; },
  ];
  for (const mutate of mutations) {
    const value = response(); mutate(value);
    assert.throws(() => validateAlternativesResponse(value), {code: 'MALFORMED_ALTERNATIVES'});
  }
});

test('amount ordering, explicit need and unchanged existing obligations are enforced', () => {
  const outOfOrder = response(); outOfOrder.alternatives.reverse();
  assert.throws(() => validateAlternativesResponse(outOfOrder), {code: 'MALFORMED_ALTERNATIVES'});
  const underNeed = response(); underNeed.minimum_financing_need_usd = 14000;
  assert.throws(() => validateAlternativesResponse(underNeed), {code: 'MALFORMED_ALTERNATIVES'});
  const debtChanged = response(); debtChanged.alternatives[0].existing_monthly_debt_usd = 0;
  assert.throws(() => validateAlternativesResponse(debtChanged), {code: 'MALFORMED_ALTERNATIVES'});
  const unsupported = response();
  assert.throws(() => validateAlternativesResponse(unsupported, {metadata: {support: {numeric: {loan_amnt: {min: 10000, max: 35000}}}}}), {code: 'MALFORMED_ALTERNATIVES'});
});

test('request and original response correlation reject mismatched or stale results', () => {
  const original = assessment(), value = response(original), built = request(original);
  assert.throws(() => validateAlternativesResponse({...value, request_id: 'other-request'}, {request: built}), {code: 'ALTERNATIVES_CONTEXT_CHANGED'});
  assert.throws(() => validateAlternativesResponse(value, {request: {...built, minimum_financing_need_usd: 8000}}), {code: 'ALTERNATIVES_CONTEXT_CHANGED'});
  assert.throws(() => validateAlternativesResponse(value, {request: {...built, expected_model_version: 'different'}}), {code: 'VERSION_CHANGED'});
  const differentOriginal = structuredClone(original); differentOriginal.response.affordability.emi_usd = 501;
  assert.throws(() => validateAlternativesResponse(value, {assessment: differentOriginal}), {code: 'ALTERNATIVES_CONTEXT_CHANGED'});
  const changedPolicy = structuredClone(value);
  changedPolicy.baseline.eligibility.checks[0].explanation = 'Invented explanation despite the same context.';
  assert.throws(() => validateAlternativesResponse(changedPolicy, {assessment: original}), {code: 'ALTERNATIVES_CONTEXT_CHANGED'});
  const impossibleNeed = response(original, {count: 0, minimum: 17000});
  assert.throws(() => validateAlternativesResponse(impossibleNeed), {code: 'MALFORMED_ALTERNATIVES'});
});

test('successful transport sends only the exact bounded JSON request to the approved local route', async () => {
  const original = assessment(), built = request(original), value = response(original);
  let seen;
  const returned = await getAlternatives(built, {assessment: original, metadata: metadata(), fetchImpl: async (path, options) => {
    seen = {path, options}; return ok(value);
  }});
  assert.deepEqual(returned, value);
  assert.equal(seen.path, '/api/v1/alternatives'); assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.credentials, 'omit'); assert.equal(seen.options.cache, 'no-store');
  assert.deepEqual(JSON.parse(seen.options.body), built);
  assert.ok(!seen.path.includes('?'));
});

test('backend conflict, unavailable, validation, network and malformed responses stay explicit failures', async () => {
  const original = assessment(), built = request(original);
  for (const [status, code] of [[409, 'VERSION_CHANGED'], [503, 'MODEL_UNAVAILABLE'], [422, 'VALIDATION_ERROR']]) {
    await assert.rejects(getAlternatives(built, {fetchImpl: async () => ({ok: false, status,
      json: async () => ({detail: [{loc: ['body', 'minimum_financing_need_usd'], msg: 'private-input'}]})})}), {code});
  }
  await assert.rejects(getAlternatives(built, {fetchImpl: async () => { throw new Error('synthetic offline'); }}), {code: 'NETWORK_ERROR'});
  await assert.rejects(getAlternatives(built, {fetchImpl: async () => ok({})}), {code: 'MALFORMED_ALTERNATIVES'});
  await assert.rejects(getAlternatives(built, {fetchImpl: async () => ({ok: true, headers: {get: () => 'text/html'}})}), {code: 'MALFORMED_RESPONSE'});
});

test('timeout and cancelled requests cannot produce a late successful comparison', async () => {
  const built = request(assessment());
  await assert.rejects(getAlternatives(built, {timeoutMs: 5, fetchImpl: () => new Promise(() => {})}), {code: 'TIMEOUT'});
  let resolve;
  const delayed = new Promise(yes => { resolve = yes; });
  const controller = new AbortController();
  const pending = getAlternatives(built, {signal: controller.signal, fetchImpl: () => delayed});
  controller.abort(); await assert.rejects(pending, {code: 'ABORTED'});
  resolve(ok(response()));
});

test('returned explanatory strings remain inert data for safe rendering', () => {
  const value = response(); value.alternatives[0].tradeoffs = ['<img src=x onerror=alert(1)>'];
  assert.equal(validateAlternativesResponse(value).alternatives[0].tradeoffs[0], '<img src=x onerror=alert(1)>');
});
