import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {compareAssessments} from '../../frontend/assets/js/stability-model.js';
import {clearReport, renderReport} from '../../frontend/assets/js/report-view.js';

// Explicit synthetic report fixtures. No probabilities or financial amounts here are a measured evaluation.
const time = Date.UTC(2026, 10, 14, 12);
function original() {
  return {request: {...FICTIONAL_APPLICANT, request_id: 'synthetic-original-request'}, createdAt: time, isDemo: true,
    response: {schema_version: '1.0.0', assessment_id: 'synthetic-original',
      risk: {status: 'AVAILABLE', predicted_chargeoff_probability: 0.12, risk_band: null, target_definition: TARGET_DEFINITION, model_version: 'synthetic-model', reason_codes: []},
      eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic illustrative 40% guideline.'}]},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 500, existing_monthly_debt_usd: 1000, combined_burden_pct: 30, assumptions: ['Synthetic 12% nominal annual reducing-balance assumption.']},
      evidence: {missing_fields: [], warnings: []}, support: {in_distribution: true, warnings: []}, next_action: 'CONTINUE_REVIEW',
      limitations: ['Synthetic fixture: historical US funded, resolved 36-month loans issued 2011–2014.']}};
}
function evidence() {
  return {schema_version: '1.0.0', method: 'decision-impact-policy-v1', evidence_policy_version: 'evidence-impact-v1',
    model_version: 'synthetic-model', assessment_policy_version: 'demo-policy-v1', assessment_id: 'synthetic-original', request_id: 'synthetic-evidence-request',
    prediction_not_run: true, evidence_status: 'SUFFICIENT', risk_evidence_status: 'READY', affordability_status: 'COMPLETE', eligibility_status: 'PASS',
    emi_available: true, combined_burden_available: true, required_evidence_total: 9, required_evidence_present: 9,
    missing_fields: [], items: [], requirements: ['Synthetic deterministic policy.'], limitations: ['Synthetic evidence limitations.']};
}
function option(id, amount, emi, burden, interest, total) {
  return {option_id: id, label: id === 'original' ? 'Original requested amount' : 'Synthetic smaller comparison',
    loan_amnt: amount, term_months: 36, illustrative_apr: 0.12, emi_usd: emi, existing_monthly_debt_usd: 1000,
    combined_burden_pct: burden, total_interest_usd: interest, total_repaid_usd: total,
    eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic illustrative 40% guideline.'}]},
    loan_amount_supported: true, missing_fields: [], support_warnings: [], assumptions: ['Synthetic fixed financial assumption.'],
    tradeoffs: ['Less borrowing supplies less financing; this is not a lender offer.'],
    delta: {loan_amnt_usd: amount - 15000, emi_usd: emi - 500, combined_burden_pp: burden - 30, total_interest_usd: interest - 3000, total_repaid_usd: total - 18000}, policy_changed: false};
}
function alternatives() {
  return {schema_version: '1.0.0', method: 'bounded-smaller-amounts-v1', alternatives_policy_version: 'amount-comparison-v1',
    model_version: 'synthetic-model', assessment_policy_version: 'demo-policy-v1', assessment_id: 'synthetic-original', request_id: 'synthetic-alternatives-request',
    prediction_not_run: true, risk_comparison_status: 'NOT_COMPUTED', minimum_financing_need_usd: 9000, max_candidates: 3,
    comparison_status: 'AVAILABLE', baseline: option('original', 15000, 500, 30, 3000, 18000),
    alternatives: [option('amount_80pct', 12000, 400, 28, 2400, 14400)], no_valid_alternatives: false, reasons: [],
    assumptions: ['Synthetic fixed 36-month, assumed 12% nominal APR.'], limitations: ['Synthetic finance-only comparison limitations.']};
}
function snapshot() {
  return {assessment: original(), generatedAt: time + 1000, backend: {status: 'CURRENT', message: 'Synthetic current local context.'},
    sections: Object.fromEntries(['evidence', 'stability', 'alternatives'].map(kind => [kind, {status: 'MISSING', data: null, createdAt: null, reason: 'This ' + kind + ' analysis has not been computed or recovered.'}]))};
}
function completeSnapshot() {
  const value = snapshot();
  value.sections.evidence = {status: 'AVAILABLE', data: evidence(), createdAt: time + 200, reason: 'Synthetic verified fixture.'};
  const scenario = {...value.assessment.request, loan_amnt: 12000, request_id: 'synthetic-scenario-request'};
  const response = structuredClone(value.assessment.response);
  response.assessment_id = 'synthetic-hypothetical'; response.risk.predicted_chargeoff_probability = 0.13;
  response.affordability.emi_usd = 400; response.affordability.combined_burden_pct = 28;
  const comparison = compareAssessments(value.assessment, {request: scenario, response}, {debtMode: 'fixed-debt'});
  value.sections.stability = {status: 'AVAILABLE', data: {scenario, response, comparison, debtMode: 'fixed-debt'}, createdAt: time + 400, reason: 'Synthetic completed sensitivity.'};
  value.sections.alternatives = {status: 'AVAILABLE', data: alternatives(), createdAt: time + 600, reason: 'Synthetic completed financial comparison.'};
  return value;
}
class Element {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.attributes = {}; this.dataset = {}; this._text = ''; this.hidden = false; this.id = ''; this.className = ''; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(' '); }
  append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { this._text = ''; this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  querySelectorAll(selector) { return descendants(this).filter(node => selector.startsWith('#') ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase()); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
const descendants = node => node.children.flatMap(child => [child, ...descendants(child)]);
class Document extends Element {
  constructor() { super('document', null); this.ownerDocument = this; }
  createElement(tag) { return new Element(tag, this); }
  add(id) { const node = this.createElement('div'); node.id = id; this.append(node); return node; }
}
function documentWithReport() { const doc = new Document(); for (const id of ['report-document', 'report-content', 'report-announcement']) doc.add(id); return doc; }
const section = (doc, name) => descendants(doc).find(node => node.dataset.section === name);

test('report renders the actual original assessment separately from missing uncomputed analyses', () => {
  const doc = documentWithReport(); renderReport(doc, snapshot());
  assert.match(doc.textContent, /REVIVE demonstration assessment/); assert.match(doc.textContent, /Not a credit approval letter/);
  assert.match(section(doc, 'risk').textContent, /12\.00%/); assert.match(section(doc, 'finance').textContent, /\$500\.00/);
  assert.match(section(doc, 'finance').textContent, /30\.00%/); assert.match(section(doc, 'policy').textContent, /PASS/);
  for (const kind of ['evidence', 'stability', 'alternatives']) assert.match(section(doc, kind).textContent, /has not been computed or recovered/);
  assert.equal(doc.querySelectorAll('table').length, 0);
});
test('complete report includes genuine evidence, sensitivity and financial sections without claiming alternative risk', () => {
  const doc = documentWithReport(); renderReport(doc, completeSnapshot());
  assert.match(section(doc, 'evidence').textContent, /Required evidence present: 9 \/ 9/);
  assert.match(section(doc, 'evidence').textContent, /no new prediction was run/);
  assert.match(section(doc, 'stability').textContent, /12\.00%/); assert.match(section(doc, 'stability').textContent, /13\.00%/);
  assert.match(section(doc, 'stability').textContent, /\+1\.00 pp/); assert.match(section(doc, 'stability').textContent, /−\$100\.00/);
  assert.match(section(doc, 'alternatives').textContent, /Declared minimum borrowing need: \$9,000\.00 USD/);
  assert.match(section(doc, 'alternatives').textContent, /Historical risk was not recalculated/);
  assert.match(section(doc, 'alternatives').textContent, /\$2,400\.00/); assert.match(section(doc, 'alternatives').textContent, /\$14,400\.00/);
  assert.equal(doc.querySelectorAll('table').length, 2);
});
test('report preserves genuine zero risk, zero debt and zero bureau counts without treating them as unknown', () => {
  const doc = documentWithReport(), data = snapshot();
  data.assessment.response.risk.predicted_chargeoff_probability = 0;
  data.assessment.request.dti = 0; data.assessment.request.existing_monthly_debt_usd = 0;
  data.assessment.request.open_acc = 0; data.assessment.response.affordability.existing_monthly_debt_usd = 0;
  data.assessment.response.affordability.combined_burden_pct = 10;
  renderReport(doc, data);
  assert.match(section(doc, 'risk').textContent, /0\.00%/); assert.match(section(doc, 'finance').textContent, /\$0\.00/);
  const inputs = section(doc, 'inputs').querySelector('dl').children;
  assert.ok(inputs.some(node => /Open accounts0$/.test(node.textContent.replaceAll(' ', '')) || node.textContent.includes('Open accounts 0')));
});
test('withheld original model risk stays explicit and preserves actionable missing evidence', () => {
  const doc = documentWithReport(), data = snapshot(), response = data.assessment.response;
  data.assessment.request.fico_range_low = null; response.risk.status = 'WITHHELD'; response.risk.predicted_chargeoff_probability = null;
  response.risk.reason_codes = ['REQUIRED_EVIDENCE_MISSING']; response.evidence.missing_fields = ['fico_range_low'];
  response.eligibility.status = 'REVIEW'; response.next_action = 'REQUEST_EVIDENCE'; renderReport(doc, data);
  assert.match(section(doc, 'risk').textContent, /WITHHELD/); assert.doesNotMatch(section(doc, 'risk').textContent, /0\.00%/);
  assert.match(section(doc, 'evidence').textContent, /FICO lower bound/); assert.match(section(doc, 'policy').textContent, /Provide missing evidence/);
  assert.match(section(doc, 'inputs').textContent, /Unknown \/ not supplied/);
});
test('stale and unavailable section reasons print explicitly without old numerical results', () => {
  const doc = documentWithReport(), data = snapshot();
  data.sections.stability = {status: 'STALE', data: null, createdAt: time - 1000, reason: 'This sensitivity belongs to expired original inputs.'};
  data.sections.alternatives = {status: 'UNAVAILABLE', data: null, createdAt: null, reason: 'The prior comparison could not be verified.'};
  renderReport(doc, data);
  assert.match(section(doc, 'stability').textContent, /Stale · excluded/); assert.match(section(doc, 'stability').textContent, /expired original inputs/);
  assert.match(section(doc, 'alternatives').textContent, /Unavailable/); assert.equal(doc.querySelectorAll('table').length, 0);
});
test('offline report labels the recorded original as previously verified rather than fresh scoring', () => {
  const doc = documentWithReport(), data = snapshot();
  data.backend = {status: 'UNAVAILABLE', message: 'Local backend unavailable. Previously verified original results only; no fresh prediction is claimed.'};
  renderReport(doc, data); assert.match(doc.querySelector('header').textContent, /Previously verified original results only/);
  assert.match(doc.querySelector('header').textContent, /UTC/); assert.match(doc.querySelector('header').textContent, /synthetic-model/);
});
test('ranked unresolved evidence preserves source order, affected outputs and next actions', () => {
  const doc = documentWithReport(), data = snapshot(), evidenceData = evidence();
  data.assessment.request.fico_range_low = null; data.assessment.response.risk.status = 'WITHHELD';
  data.assessment.response.risk.predicted_chargeoff_probability = null; data.assessment.response.evidence.missing_fields = ['fico_range_low'];
  data.assessment.response.eligibility.status = 'REVIEW'; data.assessment.response.next_action = 'REQUEST_EVIDENCE';
  Object.assign(evidenceData, {evidence_status: 'NEEDS_EVIDENCE', risk_evidence_status: 'WITHHELD', eligibility_status: 'REVIEW', required_evidence_present: 8, missing_fields: ['fico_range_low'],
    items: [{field: 'fico_range_low', evidence_name: 'FICO lower bound', issue_code: 'MISSING_REQUIRED_EVIDENCE', issue: 'Synthetic missing evidence.', priority: 'BLOCKING', priority_rank: 1,
      reason: 'Synthetic required input is absent.', affected_outputs: [{output: 'HISTORICAL_RISK', effect: 'WITHHELD'}], next_action: 'Enter known fictional evidence only.', source: 'evidence-completeness', correction_field: 'fico_range_low'}]});
  data.sections.evidence = {status: 'AVAILABLE', data: evidenceData, createdAt: time + 300, reason: 'Synthetic completed review.'};
  renderReport(doc, data); const content = section(doc, 'evidence').textContent;
  assert.match(content, /FICO lower bound · blocking/); assert.match(content, /Historical model risk · withheld/);
  assert.match(content, /Enter known fictional evidence only/); assert.match(content, /Evidence completeness rule/);
});
test('partial finance comparisons remain labeled incomplete with unavailable burden instead of zero', () => {
  const doc = documentWithReport(), data = snapshot();
  data.assessment.request.annual_inc = null; data.assessment.response.risk.status = 'WITHHELD'; data.assessment.response.risk.predicted_chargeoff_probability = null;
  data.assessment.response.affordability.combined_burden_pct = null; data.assessment.response.eligibility.status = 'REVIEW';
  data.assessment.response.evidence.missing_fields = ['annual_inc'];
  data.assessment.response.risk.reason_codes = ['REQUIRED_EVIDENCE_MISSING'];
  data.assessment.response.eligibility.checks.push({code: 'REQUIRED_EVIDENCE', result: 'REVIEW', explanation: 'Synthetic missing annual income requires review.'});
  const values = alternatives(); values.comparison_status = 'INCOMPLETE'; values.reasons = ['Known income is missing; no combined burden is available.'];
  for (const row of [values.baseline, ...values.alternatives]) { row.combined_burden_pct = null; row.delta.combined_burden_pp = null; row.missing_fields = ['annual_inc']; row.eligibility = structuredClone(data.assessment.response.eligibility); }
  data.sections.alternatives = {status: 'AVAILABLE', data: values, createdAt: time + 300, reason: 'Synthetic partial financial response.'};
  renderReport(doc, data);
  assert.match(section(doc, 'alternatives').textContent, /Financial evidence is incomplete/);
  assert.match(section(doc, 'alternatives').querySelector('table').textContent, /Not available/);
  assert.match(section(doc, 'alternatives').querySelector('table').textContent, /Not comparable/);
});
test('submitted derived-debt provenance is explicit without inventing missing input values', () => {
  const doc = documentWithReport(), data = snapshot(); data.assessment.request.existing_monthly_debt_usd = null;
  renderReport(doc, data); assert.match(section(doc, 'inputs').textContent, /Not supplied; backend-derived debt: \$1,000\.00 USD \/ month/);
});
test('dynamic original, policy and limitation text remains inert with only local fixed navigation links', () => {
  const doc = documentWithReport(), data = snapshot();
  data.assessment.request.purpose = '<img src=x onerror=alert(1)>';
  data.assessment.response.eligibility.checks[0].explanation = '<svg onload=alert(2)>';
  data.assessment.response.limitations = ['<script>alert(3)</script>'];
  data.backend = {status: 'UNAVAILABLE', message: '<iframe src=javascript:alert(4)>'}; renderReport(doc, data);
  assert.match(doc.textContent, /<img src=x onerror=alert\(1\)>/); assert.match(doc.textContent, /<script>alert\(3\)<\/script>/);
  for (const tag of ['img', 'svg', 'script', 'iframe']) assert.equal(doc.querySelectorAll(tag).length, 0);
  assert.ok(doc.querySelectorAll('a').every(link => ['explore.html#evidence-content', 'stability.html', 'explore.html#responsible-alternatives'].includes(link.href)));
});
test('report sections and tables have semantic headings and mobile/print text equivalents', () => {
  const doc = documentWithReport(); renderReport(doc, completeSnapshot());
  for (const node of doc.querySelectorAll('section')) assert.equal(doc.querySelector('#' + node.getAttribute('aria-labelledby')).tagName, 'H3');
  for (const table of doc.querySelectorAll('table')) {
    assert.ok(table.querySelector('caption'));
    assert.ok(table.querySelector('thead').querySelectorAll('th').every(th => th.getAttribute('scope') === 'col'));
    assert.ok(table.querySelectorAll('td').every(td => td.getAttribute('aria-label')));
  }
  assert.ok(doc.querySelector('#report-announcement').textContent.length < 220);
});
test('malformed or missing original sources never replace a valid report with polished invented content', () => {
  const doc = documentWithReport(); renderReport(doc, snapshot()); const before = doc.textContent;
  assert.throws(() => renderReport(doc, {...snapshot(), assessment: null})); assert.equal(doc.textContent, before);
  const invalid = snapshot(); invalid.sections.stability = {status: 'AVAILABLE', data: null, createdAt: time, reason: 'Invalid synthetic section.'};
  assert.throws(() => renderReport(doc, invalid)); assert.equal(doc.textContent, before);
});
test('report rendering does not mutate source snapshots and clearing removes all report data', () => {
  const doc = documentWithReport(), data = completeSnapshot(), before = structuredClone(data);
  renderReport(doc, data); assert.deepEqual(data, before); clearReport(doc);
  assert.equal(doc.querySelector('#report-document').textContent, ''); assert.equal(doc.querySelector('#report-content').hidden, true);
  assert.equal(doc.querySelector('#report-announcement').textContent, '');
});
