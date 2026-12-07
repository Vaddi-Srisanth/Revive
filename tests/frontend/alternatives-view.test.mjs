import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET_DEFINITION} from '../../frontend/assets/js/api-client.js';
import {FICTIONAL_APPLICANT} from '../../frontend/assets/js/loan-contract.js';
import {clearAlternatives, createAlternativesTable, renderAlternatives, renderAlternativesBaseline, signedComparisonMoney, signedComparisonPp} from '../../frontend/assets/js/alternatives-view.js';

// Synthetic renderer fixtures, not actual model predictions or financial quotes.
function option(id, amount, emi, burden, interest, total, overrides = {}) {
  return {option_id: id, label: id === 'original' ? 'Original requested amount' : 'Synthetic smaller comparison',
    loan_amnt: amount, term_months: 36, illustrative_apr: 0.12, emi_usd: emi, existing_monthly_debt_usd: 1000,
    combined_burden_pct: burden, total_interest_usd: interest, total_repaid_usd: total,
    eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic illustrative guideline finding.'}]},
    loan_amount_supported: true, missing_fields: [], support_warnings: [], assumptions: ['Synthetic fixed-rate assumption.'],
    tradeoffs: ['Less financing is supplied; this is not a lender offer.'],
    delta: {loan_amnt_usd: amount === null ? null : amount - 15000, emi_usd: emi === null ? null : emi - 500,
      combined_burden_pp: burden === null ? null : burden - 30, total_interest_usd: interest === null ? null : interest - 3000,
      total_repaid_usd: total === null ? null : total - 18000}, policy_changed: false, ...overrides};
}
function comparison(overrides = {}) {
  return {schema_version: '1.0.0', method: 'bounded-smaller-amounts-v1', alternatives_policy_version: 'amount-comparison-v1',
    model_version: 'synthetic-model', assessment_policy_version: 'demo-policy-v1', assessment_id: 'synthetic-original', request_id: 'synthetic-comparison-request',
    prediction_not_run: true, risk_comparison_status: 'NOT_COMPUTED', minimum_financing_need_usd: 9000, max_candidates: 3,
    comparison_status: 'AVAILABLE', baseline: option('original', 15000, 500, 30, 3000, 18000),
    alternatives: [option('amount_90pct', 13500, 450, 29, 2700, 16200), option('amount_80pct', 12000, 400, 28, 2400, 14400), option('minimum_need', 9000, 300, 26, 1800, 10800)],
    no_valid_alternatives: false, reasons: [], assumptions: ['Synthetic fixture. Assumed 12% nominal annual APR, 36 months, fees excluded.'],
    limitations: ['Synthetic comparison only; no risk was computed and no approval is promised.'], ...overrides};
}
function original() {
  return {request: {...FICTIONAL_APPLICANT}, createdAt: Date.UTC(2026, 10, 14, 10), isDemo: true,
    response: {schema_version: '1.0.0', assessment_id: 'synthetic-original',
      risk: {status: 'AVAILABLE', predicted_chargeoff_probability: 0.12, risk_band: null, target_definition: TARGET_DEFINITION, model_version: 'synthetic-model', reason_codes: []},
      eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: []},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: 500, existing_monthly_debt_usd: 1000, combined_burden_pct: 30, assumptions: []},
      evidence: {missing_fields: [], warnings: []}, support: {in_distribution: true, warnings: []}, next_action: 'CONTINUE_REVIEW', limitations: ['Synthetic fixture.']}};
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
function documentWithAlternatives() {
  const doc = new Document(); for (const id of ['alternatives-baseline', 'alternatives-results', 'alternatives-announcement']) doc.add(id); return doc;
}

test('pre-submit summary uses the genuine original assessment and does not invent an alternative or risk estimate', () => {
  const doc = documentWithAlternatives(); renderAlternativesBaseline(doc, original());
  const text = doc.querySelector('#alternatives-baseline').textContent;
  assert.match(text, /\$15,000\.00/); assert.match(text, /\$500\.00/); assert.match(text, /30\.00%/);
  assert.match(text, /saved assessment|original assessment/); assert.doesNotMatch(text, /12\.00%/);
  assert.equal(doc.querySelector('#alternatives-results').textContent, '');
});
test('comparison rows retain original first and actual backend order with signed dollars, pp and borrowing costs', () => {
  const doc = documentWithAlternatives(), data = comparison(), before = structuredClone(data);
  renderAlternatives(doc, data, {assessment: original(), checkedAt: Date.UTC(2026, 10, 14, 11)});
  const rows = doc.querySelector('table').querySelector('tbody').children;
  assert.deepEqual(rows.map(row => row.dataset.option), ['original', 'amount_90pct', 'amount_80pct', 'minimum_need']);
  assert.match(rows[2].textContent, /\$12,000\.00/); assert.match(rows[2].textContent, /−\$100\.00/);
  assert.match(rows[2].textContent, /−2\.00 pp/); assert.match(rows[2].textContent, /\$2,400\.00/); assert.match(rows[2].textContent, /\$14,400\.00/);
  assert.match(doc.querySelector('#alternatives-results').textContent, /Declared minimum borrowing need: \$9,000\.00 USD/);
  assert.match(doc.querySelector('#alternatives-results').textContent, /Loan amount change: −\$3,000\.00 USD/);
  assert.deepEqual(data, before);
});
test('no alternative historical probabilities or fabricated improvement claims appear in financial comparisons', () => {
  const doc = documentWithAlternatives(); renderAlternatives(doc, comparison());
  const text = doc.querySelector('#alternatives-results').textContent;
  assert.match(text, /Historical risk was not recalculated/); assert.match(text, /not a lender offer/);
  assert.match(text, /not.*promise of approval/); assert.match(text, /not a lender quotation/);
  assert.match(text, /pp means percentage points/); assert.match(text, /40%.*illustrative/);
  assert.doesNotMatch(doc.querySelector('table').textContent, /charge-off|predicted probability/i);
});
test('partial payment-only results keep unknown burden and changes unavailable rather than zero', () => {
  const doc = documentWithAlternatives(), data = comparison();
  for (const row of [data.baseline, ...data.alternatives]) {
    row.combined_burden_pct = null; row.delta.combined_burden_pp = null;
    row.eligibility.status = 'REVIEW'; row.eligibility.checks[0].result = 'REVIEW'; row.missing_fields = ['annual_inc'];
  }
  data.comparison_status = 'INCOMPLETE'; data.reasons = ['Synthetic income evidence is missing.'];
  renderAlternatives(doc, data);
  const row = doc.querySelector('tbody').children[1];
  assert.match(row.textContent, /\$450\.00/); assert.match(row.textContent, /Not available/); assert.match(row.textContent, /Not comparable/);
  assert.match(doc.querySelector('#alternatives-results').textContent, /Financial evidence is incomplete/);
  assert.match(row.textContent, /REVIEW/);
});
test('no-valid-alternative state preserves the original comparison and the returned explanation', () => {
  const doc = documentWithAlternatives();
  renderAlternatives(doc, comparison({comparison_status: 'NO_VALID_ALTERNATIVES', no_valid_alternatives: true, alternatives: [], reasons: ['No smaller supported amount meets this stated need.']}));
  assert.match(doc.querySelector('#alternatives-results').textContent, /No valid smaller comparison/);
  assert.match(doc.querySelector('#alternatives-results').textContent, /No smaller supported amount meets/);
  assert.equal(doc.querySelector('tbody').children.length, 1);
  assert.match(doc.querySelector('tbody').children[0].textContent, /Original requested amount/);
});
test('original support warnings stay visible and are rendered as inert text', () => {
  const doc = documentWithAlternatives(), data = comparison();
  data.baseline.loan_amount_supported = false; data.baseline.support_warnings = ['<img src=x onerror=alert(1)>'];
  renderAlternatives(doc, data);
  assert.match(doc.querySelector('#alternatives-baseline').textContent, /support qualifications/);
  assert.match(doc.querySelector('#alternatives-baseline').textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(doc.querySelectorAll('img').length, 0);
});
test('server option labels, checks and limitations never become executable markup', () => {
  const doc = documentWithAlternatives(), data = comparison();
  data.alternatives[0].label = '<script>alert(2)</script>';
  data.alternatives[0].eligibility.checks[0].explanation = '<svg onload=alert(3)>';
  data.limitations = ['<iframe src=javascript:alert(4)>']; renderAlternatives(doc, data);
  assert.match(doc.textContent, /<script>alert\(2\)<\/script>/);
  for (const tag of ['script', 'svg', 'iframe']) assert.equal(doc.querySelectorAll(tag).length, 0);
  assert.ok(doc.querySelectorAll('a').every(link => link.href === 'report.html'));
});
test('tables expose column and row headings with mobile numeric labels and explicit units', () => {
  const doc = documentWithAlternatives(), table = createAlternativesTable(doc, comparison()); doc.append(table);
  const headers = table.querySelector('thead').querySelectorAll('th'); assert.equal(headers.length, 8);
  assert.ok(headers.every(node => node.getAttribute('scope') === 'col'));
  for (const row of table.querySelector('tbody').children) {
    assert.equal(row.children[0].getAttribute('scope'), 'row');
    for (const cell of row.children.slice(1)) {
      assert.ok(cell.getAttribute('data-label')); assert.ok(cell.getAttribute('aria-label').includes(': '));
    }
  }
});
test('small genuine deltas remain visibly below precision rather than silently presented as zero', () => {
  assert.equal(signedComparisonMoney(0.004), '+<$0.01'); assert.equal(signedComparisonMoney(-0.004), '−<$0.01');
  assert.equal(signedComparisonPp(0.004), '+<0.01 pp'); assert.equal(signedComparisonPp(-0.004), '−<0.01 pp');
  assert.equal(signedComparisonMoney(null), 'Not comparable'); assert.equal(signedComparisonPp(null), 'Not comparable');
});
test('malformed or prediction-bearing alternative payloads fail before replacing valid view contents', () => {
  const doc = documentWithAlternatives(); renderAlternatives(doc, comparison()); const before = doc.textContent;
  assert.throws(() => renderAlternatives(doc, {...comparison(), prediction_not_run: false})); assert.equal(doc.textContent, before);
  const data = comparison(); data.alternatives[0].predicted_chargeoff_probability = 0.1;
  assert.throws(() => renderAlternatives(doc, data)); assert.equal(doc.textContent, before);
});
test('clearing removes original and alternative private display state and leaves no stale announcement', () => {
  const doc = documentWithAlternatives(); renderAlternatives(doc, comparison()); clearAlternatives(doc);
  for (const id of ['alternatives-baseline', 'alternatives-results', 'alternatives-announcement']) assert.equal(doc.querySelector('#' + id).textContent, '');
  assert.equal(doc.querySelector('#alternatives-results').hidden, true);
});
