import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentView, explainAssessment, formatMoney, formatAssessmentTime, formatProbabilityPercent, renderAssessment, renderInlineAssessment, renderResultsState} from '../../frontend/assets/js/results-view.js';

// These fixtures are synthetic UI test responses, never application predictions.
const result = (status = 'AVAILABLE', probability = 0) => ({
  schema_version: '1.0.0', assessment_id: 'fictional-only-test',
  risk: {status, predicted_chargeoff_probability: probability, risk_band: null,
    target_definition: 'historical-chargeoff-among-selected-resolved-36m-funded-loans',
    model_version: 'synthetic-test', reason_codes: status === 'WITHHELD' ? ['REQUIRED_EVIDENCE_MISSING'] : []},
  eligibility: {status: 'PASS', policy_version: 'demo-policy-v1', checks: [{code: 'AFFORDABILITY', result: 'PASS', explanation: 'Synthetic policy fixture.'}]},
  affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: null, existing_monthly_debt_usd: 0, combined_burden_pct: null, assumptions: ['Synthetic finance assumptions.']},
  evidence: {missing_fields: status === 'WITHHELD' ? ['fico_range_low'] : [], warnings: []},
  support: {in_distribution: null, warnings: []}, limitations: ['Synthetic research limitation.'],
  next_action: status === 'WITHHELD' ? 'REQUEST_EVIDENCE' : 'CONTINUE_REVIEW',
});
const assessment = (response = result()) => ({
  request: {loan_amnt: 12000, annual_inc: 72000, dti: null, existing_monthly_debt_usd: 900, fico_range_low: 680},
  response, createdAt: Date.UTC(2026, 10, 13, 10, 0), isDemo: false,
});

// Minimal DOM surface for actual renderer behavior; no browser dependencies or copied rendering logic.
class Element {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase(); this.ownerDocument = ownerDocument;
    this.children = []; this.attributes = {}; this.dataset = {}; this.hidden = false; this._text = ''; this.id = '';
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(' '); }
  append(...nodes) { for (const node of nodes) { node.parentElement = this; this.children.push(node); } }
  replaceChildren(...nodes) { this.children = []; this._text = ''; this.append(...nodes); }
  setAttribute(key, value) { this.attributes[key] = String(value); if (key === 'id') this.id = String(value); }
  getAttribute(key) { return key === 'id' ? this.id : this.attributes[key] ?? null; }
  querySelectorAll(selector) {
    const matches = [];
    for (const child of this.children) {
      if (selector.startsWith('#') ? child.id === selector.slice(1) : child.tagName === selector.toUpperCase()) matches.push(child);
      matches.push(...child.querySelectorAll(selector));
    }
    return matches;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  focus() { this.ownerDocument.activeElement = this; }
}
class Document extends Element {
  constructor() { super('document', null); this.ownerDocument = this; }
  createElement(tag) { return new Element(tag, this); }
  add(id, tag = 'div') { const node = this.createElement(tag); node.id = id; this.append(node); return node; }
}
function documentWithResults() {
  const doc = new Document();
  for (const id of ['risk-status', 'risk-value', 'risk-description', 'risk-reasons', 'eligibility-status', 'policy-checks', 'policy-version', 'emi-value', 'debt-value', 'burden-value', 'apr-value', 'term-value', 'affordability-assumptions', 'next-action', 'next-action-description', 'evidence-list', 'evidence-warnings', 'support-warnings', 'limitations-list', 'model-version', 'assessment-id', 'assessment-time', 'result-workspace-mode', 'edit-assessment', 'input-summary', 'results-announcement', 'results-saved-warning', 'results-saved-message']) doc.add(id);
  for (const state of ['loading', 'empty', 'error', 'content']) doc.add(`results-${state}`, 'section');
  return doc;
}

test('withheld view never turns null risk or absent finance into zero', () => {
  const view = assessmentView(result('WITHHELD', null));
  assert.equal(view.probability, 'Withheld'); assert.equal(view.emi, 'Not available');
  assert.equal(view.burden, 'Not available'); assert.equal(view.debt, '$0.00'); assert.match(view.action[0], /missing evidence/);
});
test('genuine zero probability stays available without an approval claim', () => {
  const view = assessmentView(result('AVAILABLE', 0)); assert.equal(view.probability, '0.00%'); assert.match(view.riskDescription, /not an approval/);
});
test('render model rejects a fabricated available-null combination', () => assert.throws(() => assessmentView(result('AVAILABLE', null))));
test('money rounds genuine server precision for presentation only', () => assert.equal(formatMoney(498.214647), '$498.21'));

test('full renderer distinguishes real zero from withheld and hides irrelevant withholding reasons', () => {
  const doc = documentWithResults(); renderAssessment(doc, assessment());
  assert.equal(doc.querySelector('#risk-value').textContent, '0.00%');
  assert.equal(doc.querySelector('#risk-reasons').hidden, true);
  assert.equal(doc.querySelector('#risk-status').dataset.state, 'available');
  renderAssessment(doc, assessment(result('WITHHELD', null)));
  assert.equal(doc.querySelector('#risk-value').textContent, 'Withheld');
  assert.equal(doc.querySelector('#risk-reasons').hidden, false);
  assert.match(doc.querySelector('#risk-reasons').textContent, /Required evidence is missing/);
  assert.equal(doc.querySelector('#edit-assessment').href, 'assessment.html#fico_range_low');
});
test('request summary describes backend-derived DTI without calculating or inventing a numeric input', () => {
  const doc = documentWithResults(); renderAssessment(doc, assessment());
  const item = doc.querySelector('#input-summary').children.find((node) => node.dataset.field === 'dti');
  assert.equal(item.children[1].textContent, 'Derived by backend from supplied income and qualifying debt');
});
test('request summary uses returned debt provenance and keeps truly missing evidence unknown', () => {
  const doc = documentWithResults(); const saved = assessment();
  saved.request.dti = 15; saved.request.existing_monthly_debt_usd = null;
  saved.response.affordability.existing_monthly_debt_usd = 900;
  renderAssessment(doc, saved);
  let items = doc.querySelector('#input-summary').children;
  assert.equal(items.find((node) => node.dataset.field === 'existing_monthly_debt_usd').children[1].textContent, '$900.00 (derived by backend)');
  saved.request.dti = null; saved.response.affordability.existing_monthly_debt_usd = null;
  renderAssessment(doc, saved); items = doc.querySelector('#input-summary').children;
  assert.equal(items.find((node) => node.dataset.field === 'dti').children[1].textContent, 'Unknown / not supplied');
  assert.equal(items.find((node) => node.dataset.field === 'existing_monthly_debt_usd').children[1].textContent, 'Unknown / not supplied');
});
test('non-content states hide Edit and give short announcements; fatal errors receive focus', () => {
  const doc = documentWithResults();
  for (const state of ['loading', 'empty', 'error']) {
    renderResultsState(doc, state, {focus: state === 'error'});
    assert.equal(doc.querySelector('#edit-assessment').hidden, true);
    assert.equal(doc.querySelector(`#results-${state}`).hidden, false);
    assert.equal(doc.querySelector('#results-content').hidden, true);
    assert.ok(doc.querySelector('#results-announcement').textContent.length > 0);
  }
  assert.equal(doc.activeElement, doc.querySelector('#results-error'));
});
test('a saved verified response uses a compact warning, without the fatal error panel', () => {
  const doc = documentWithResults(); renderResultsState(doc, 'content', {notice: 'Previously verified response at a known timestamp.'});
  assert.equal(doc.querySelector('#results-error').hidden, true);
  assert.equal(doc.querySelector('#results-content').hidden, false);
  assert.equal(doc.querySelector('#edit-assessment').hidden, false);
  assert.equal(doc.querySelector('#results-saved-warning').hidden, false);
  assert.match(doc.querySelector('#results-announcement').textContent, /Earlier verified assessment/);
  renderResultsState(doc, 'content'); assert.equal(doc.querySelector('#results-saved-warning').hidden, true);
});
test('manual inline fallback groups genuine outputs, next action, assumptions and provenance semantically', () => {
  const doc = new Document(); const announcement = doc.add('inline-results-announcement'); const container = doc.add('inline-results-body');
  const saved = assessment(result('WITHHELD', null)); saved.response.affordability.emi_usd = 398.571717;
  renderInlineAssessment(container, saved);
  const headings = container.querySelectorAll('h3').map((node) => node.textContent);
  for (const title of ['Suggested next action', 'Historical charge-off risk', 'Illustrative eligibility', 'Payment affordability', 'Evidence and model support', 'Assessment record', 'Research limitations']) assert.ok(headings.includes(title), title);
  for (const section of container.querySelectorAll('section')) assert.ok(container.querySelector(`#${section.getAttribute('aria-labelledby')}`));
  assert.match(container.textContent, /Provide missing evidence/); assert.match(container.textContent, /Withheld/);
  assert.match(container.textContent, /\$398\.57/); assert.match(container.textContent, /12\.0% nominal annual APR/); assert.match(container.textContent, /36 months/);
  assert.match(container.textContent, /Synthetic finance assumptions/); assert.match(container.textContent, /fictional-only-test/); assert.match(container.textContent, /synthetic-test/);
  assert.ok(container.textContent.includes(formatAssessmentTime(saved.createdAt)));
  assert.match(announcement.textContent, /Prediction withheld/); assert.ok(announcement.textContent.length < 160);
});
test('inline renderer keeps server text as text, without interpreting markup', () => {
  const doc = new Document(); const container = doc.add('inline-results-body'); const saved = assessment();
  saved.response.eligibility.checks[0].explanation = '<img src=x onerror=alert(1)>';
  renderInlineAssessment(container, saved);
  assert.match(container.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(container.querySelectorAll('img').length, 0);
});


test('plain financial explanation uses actual validated numbers and separate policy reasons', () => {
  const a = assessment(); a.request.annual_inc = 60000;
  Object.assign(a.response.affordability, {emi_usd: 498.2146471927679, existing_monthly_debt_usd: 1000, combined_burden_pct: 29.96429294385536});
  let text = explainAssessment(a);
  assert.match(text.finance, /\$5,000.00/); assert.match(text.finance, /\$1,498.21/); assert.match(text.finance, /29.96%/);
  assert.match(text.policy, /within REVIVE's illustrative 40%/);
  a.response.eligibility.status = 'REVIEW'; text = explainAssessment(a);
  assert.match(text.policy, /other evidence or support checks/);
  a.response.eligibility.checks[0].result = 'REVIEW'; a.response.affordability.combined_burden_pct = 51.23456;
  text = explainAssessment(a); assert.match(text.policy, /51.23%/); assert.match(text.policy, /does not establish inability/);
});
test('plain explanations preserve zero debt, missing income and withheld risk without inventing causes', () => {
  const a = assessment(result('WITHHELD', null)); a.response.affordability.emi_usd = 400;
  let text = explainAssessment(a); assert.match(text.evidence, /FICO/); assert.match(text.evidence, /payment remains available/);
  a.request.annual_inc = null; text = explainAssessment(a); assert.match(text.finance, /Unknown values/); assert.doesNotMatch(text.finance, /\$0.00/);
  a.request.annual_inc = 60000; a.response.affordability.combined_burden_pct = 8; text = explainAssessment(a);
  assert.match(text.finance, /Existing monthly debt payments are \$0.00/);
});

test('formatProbabilityPercent shows exact zero as 0.00%', () => {
  assert.equal(formatProbabilityPercent(0), '0.00%');
});
test('formatProbabilityPercent shows tiny positive probabilities as below threshold', () => {
  assert.equal(formatProbabilityPercent(0.0001), '<0.1%');
  assert.equal(formatProbabilityPercent(0.0004), '<0.1%');
  assert.equal(formatProbabilityPercent(0.000999), '<0.1%');
});
test('formatProbabilityPercent shows exactly 0.001 as 0.10%', () => {
  assert.equal(formatProbabilityPercent(0.001), '0.10%');
});
test('formatProbabilityPercent shows exactly 0.999 as 99.90%', () => {
  assert.equal(formatProbabilityPercent(0.999), '99.90%');
});
test('formatProbabilityPercent formats the frozen reference probability', () => {
  assert.equal(formatProbabilityPercent(0.1553717735807111), '15.54%');
});
test('formatProbabilityPercent formats mid values with two decimals', () => {
  assert.equal(formatProbabilityPercent(0.5), '50.00%');
});
test('formatProbabilityPercent shows above-99.9-percent as greater-than threshold', () => {
  assert.equal(formatProbabilityPercent(0.999001), '>99.9%');
  assert.equal(formatProbabilityPercent(0.9995), '>99.9%');
});
test('formatProbabilityPercent shows exact one as 100.00%', () => {
  assert.equal(formatProbabilityPercent(1), '100.00%');
});
test('formatProbabilityPercent keeps null and undefined as Withheld', () => {
  assert.equal(formatProbabilityPercent(null), 'Withheld');
  assert.equal(formatProbabilityPercent(undefined), 'Withheld');
});
test('formatProbabilityPercent rejects non-finite values', () => {
  assert.equal(formatProbabilityPercent(NaN), 'Not available');
  assert.equal(formatProbabilityPercent(Infinity), 'Not available');
});
