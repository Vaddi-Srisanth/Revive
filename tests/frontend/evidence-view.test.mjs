import test from 'node:test';
import assert from 'node:assert/strict';
import {renderEvidence, clearEvidence} from '../../frontend/assets/js/evidence-view.js';

// Synthetic evidence-policy fixtures only; these are not measured model outputs.
const effect = (output, state) => ({output, effect: state});
function finding(overrides = {}) {
  return {field: 'fico_range_low', evidence_name: 'FICO lower bound',
    issue_code: 'MISSING_REQUIRED_EVIDENCE', issue: 'Required model evidence is missing.',
    priority: 'BLOCKING', priority_rank: 1,
    reason: 'This unknown required input withholds historical risk and requires illustrative policy review.',
    affected_outputs: [effect('HISTORICAL_RISK', 'WITHHELD'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')],
    next_action: 'Enter only a known fictional FICO lower bound. Do not guess missing evidence.',
    source: 'evidence-completeness', correction_field: 'fico_range_low', ...overrides};
}
function response(overrides = {}) {
  return {schema_version: '1.0.0', method: 'decision-impact-policy-v1',
    evidence_policy_version: 'evidence-impact-v1', model_version: 'synthetic-model',
    assessment_policy_version: 'demo-policy-v1', assessment_id: null,
    request_id: 'synthetic-evidence-request', prediction_not_run: true,
    evidence_status: 'SUFFICIENT', risk_evidence_status: 'READY',
    affordability_status: 'COMPLETE', eligibility_status: 'PASS',
    emi_available: true, combined_burden_available: true,
    required_evidence_total: 9, required_evidence_present: 9, missing_fields: [], items: [],
    requirements: ['Synthetic policy fixture: financial dependencies precede risk-only blockers; remaining ties use fixed feature order.'],
    limitations: ['Synthetic fixture. Historical US funded, resolved 36-month loan research only.'],
    ...overrides};
}
function missingFico(overrides = {}) {
  return response({evidence_status: 'NEEDS_EVIDENCE', risk_evidence_status: 'WITHHELD',
    eligibility_status: 'REVIEW', required_evidence_present: 8, missing_fields: ['fico_range_low'],
    items: [finding()], ...overrides});
}

class Element {
  constructor(tag, ownerDocument) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = ownerDocument;
    this.children = []; this.attributes = {}; this.dataset = {}; this.style = {};
    this._text = ''; this.hidden = false; this.id = ''; this.className = '';
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(' '); }
  append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { this._text = ''; this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  querySelectorAll(selector) {
    return descendants(this).filter(node => selector.startsWith('#') ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase());
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
const descendants = node => node.children.flatMap(child => [child, ...descendants(child)]);
class Document extends Element {
  constructor() { super('document', null); this.ownerDocument = this; }
  createElement(tag) { return new Element(tag, this); }
  add(id, tag = 'div') { const node = this.createElement(tag); node.id = id; this.append(node); return node; }
}
function documentWithEvidence() {
  const doc = new Document();
  for (const id of ['evidence-summary', 'evidence-context', 'evidence-announcement', 'evidence-content']) doc.add(id);
  doc.add('evidence-list', 'ol'); return doc;
}
const options = {draft: true, checkedAt: Date.UTC(2026, 10, 14, 12)};

test('complete evidence has a genuine empty findings state without manufactured gaps or risk predictions', () => {
  const doc = documentWithEvidence(); renderEvidence(doc, response(), options);
  assert.match(doc.querySelector('#evidence-summary').textContent, /9 \/ 9/);
  assert.match(doc.querySelector('#evidence-list').textContent, /No evidence gaps identified/);
  assert.equal(doc.querySelectorAll('article').length, 0);
  assert.match(doc.querySelector('#evidence-summary').textContent, /Evidence ready for model scoring/);
  assert.match(doc.querySelector('#evidence-summary').textContent, /does not run a new model prediction/);
  assert.doesNotMatch(doc.querySelector('#evidence-summary').textContent, /0\.0%|15\.5%/);
  assert.match(doc.querySelector('#evidence-list').textContent, /not.*actual approval|actual approval/);
});
test('missing FICO remains withheld independently of complete finance and links to the real correction field', () => {
  const doc = documentWithEvidence(); renderEvidence(doc, missingFico(), options);
  const summary = doc.querySelector('#evidence-summary').textContent;
  assert.match(summary, /8 \/ 9/); assert.match(summary, /Withheld/); assert.match(summary, /Complete/);
  const card = doc.querySelector('article');
  assert.match(card.textContent, /Historical model risk · withheld/);
  assert.match(card.textContent, /Illustrative eligibility · review needed/);
  assert.match(card.textContent, /Priority|Blocking/);
  assert.equal(card.querySelector('a').href, 'assessment.html#fico_range_low');
  assert.match(card.textContent, /Do not guess/);
  assert.doesNotMatch(card.textContent, /Illustrative EMI · unavailable/);
});
test('incomplete financial evidence explains available EMI and unavailable combined burden separately', () => {
  const doc = documentWithEvidence();
  const annual = finding({field: 'annual_inc', evidence_name: 'Annual income', issue_code: 'MISSING_FINANCIAL_EVIDENCE',
    correction_field: 'annual_inc', affected_outputs: [effect('HISTORICAL_RISK', 'WITHHELD'), effect('COMBINED_BURDEN', 'UNAVAILABLE'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]});
  renderEvidence(doc, missingFico({required_evidence_present: 8, missing_fields: ['annual_inc'],
    affordability_status: 'INCOMPLETE', emi_available: true, combined_burden_available: false, items: [annual]}), options);
  const summary = doc.querySelector('#evidence-summary').textContent;
  assert.match(summary, /Affordability evidence is incomplete/);
  assert.match(summary, /EMI is available; combined debt burden is unavailable/);
  assert.match(doc.querySelector('article').textContent, /Combined debt burden · unavailable/);
});
test('missing obligations correction points to the existing source selector rather than an invented field', () => {
  const doc = documentWithEvidence();
  renderEvidence(doc, missingFico({missing_fields: ['dti'], affordability_status: 'INCOMPLETE', combined_burden_available: false,
    items: [finding({field: 'dti', evidence_name: 'Existing-obligation DTI / debt source',
      issue_code: 'MISSING_FINANCIAL_EVIDENCE', correction_field: 'debt-mode',
      affected_outputs: [effect('HISTORICAL_RISK', 'WITHHELD'), effect('COMBINED_BURDEN', 'UNAVAILABLE'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]})]}), options);
  assert.equal(doc.querySelector('article').querySelector('a').href, 'assessment.html#debt-mode');
  assert.match(doc.querySelector('article').querySelector('a').textContent, /existing obligations/);
});
test('multiple findings retain the server order and expose individual reasons, affected outputs and sources', () => {
  const doc = documentWithEvidence();
  const loan = finding({field: 'loan_amnt', correction_field: 'loan_amnt', evidence_name: 'Loan amount',
    issue_code: 'MISSING_FINANCIAL_EVIDENCE', affected_outputs: [effect('HISTORICAL_RISK', 'WITHHELD'), effect('EMI', 'UNAVAILABLE'), effect('COMBINED_BURDEN', 'UNAVAILABLE'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]});
  const annual = finding({field: 'annual_inc', correction_field: 'annual_inc', evidence_name: 'Annual income',
    issue_code: 'MISSING_FINANCIAL_EVIDENCE', priority_rank: 2,
    affected_outputs: [effect('HISTORICAL_RISK', 'WITHHELD'), effect('COMBINED_BURDEN', 'UNAVAILABLE'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]});
  renderEvidence(doc, missingFico({required_evidence_present: 6, missing_fields: ['loan_amnt', 'annual_inc', 'fico_range_low'],
    affordability_status: 'INCOMPLETE', emi_available: false, combined_burden_available: false,
    items: [loan, annual, finding({priority_rank: 3})]}), options);
  assert.deepEqual(doc.querySelectorAll('article').map(card => card.dataset.field), ['loan_amnt', 'annual_inc', 'fico_range_low']);
  for (const card of doc.querySelectorAll('article')) {
    assert.match(card.textContent, /Why this has priority/); assert.match(card.textContent, /Assessment outputs affected/);
    assert.match(card.textContent, /Source of finding/); assert.match(card.textContent, /Next action/);
  }
  assert.match(doc.querySelector('#evidence-context').textContent, /fixed feature order/);
});
test('unsupported categories withhold risk without claiming missing fields, fabricated values or high-risk scores', () => {
  const doc = documentWithEvidence();
  const unsupported = finding({field: 'purpose', correction_field: 'purpose', evidence_name: 'Loan purpose',
    issue_code: 'UNSUPPORTED_CATEGORY', issue: 'The supplied category is outside model support.', source: 'model-support'});
  renderEvidence(doc, missingFico({missing_fields: [], required_evidence_present: 9, items: [unsupported]}), options);
  assert.match(doc.querySelector('#evidence-summary').textContent, /9 \/ 9/);
  assert.match(doc.querySelector('#evidence-summary').textContent, /Withheld/);
  assert.match(doc.querySelector('article').textContent, /Model support check/);
  assert.match(doc.querySelector('article').textContent, /outside model support/);
  assert.equal(doc.querySelector('article').querySelector('a').href, 'assessment.html#purpose');
});
test('numeric support review keeps evidence readiness distinct from a newly calculated historical probability', () => {
  const doc = documentWithEvidence();
  const review = finding({field: 'loan_amnt', correction_field: 'loan_amnt', evidence_name: 'Loan amount',
    issue_code: 'OUTSIDE_OBSERVED_RANGE', priority: 'REVIEW', source: 'model-support',
    affected_outputs: [effect('HISTORICAL_RISK', 'CAVEAT'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]});
  renderEvidence(doc, response({evidence_status: 'NEEDS_REVIEW', eligibility_status: 'REVIEW', items: [review]}), options);
  assert.match(doc.querySelector('article').textContent, /Historical model risk · caveat applies/);
  assert.match(doc.querySelector('#evidence-summary').textContent, /not a historical risk estimate/);
});
test('affordability policy finding is actionable without being labeled an invented evidence gap', () => {
  const doc = documentWithEvidence();
  const review = finding({field: 'loan_amnt', correction_field: 'loan_amnt', evidence_name: 'Combined debt burden',
    issue_code: 'AFFORDABILITY_REVIEW', issue: 'Known financial inputs exceed the illustrative burden guideline.',
    priority: 'REVIEW', source: 'affordability-policy',
    affected_outputs: [effect('COMBINED_BURDEN', 'REVIEW'), effect('ILLUSTRATIVE_ELIGIBILITY', 'REVIEW')]});
  renderEvidence(doc, response({evidence_status: 'NEEDS_REVIEW', eligibility_status: 'REVIEW', items: [review]}), options);
  assert.match(doc.querySelector('article').textContent, /Known financial inputs/);
  assert.match(doc.querySelector('article').textContent, /Illustrative affordability policy/);
  assert.equal(doc.querySelector('article').querySelector('a').href, 'assessment.html#loan_amnt');
});
test('informational supported imputation is visibly qualified without inventing a required gap', () => {
  const doc = documentWithEvidence();
  const info = finding({field: 'revol_util', correction_field: 'revol_util', evidence_name: 'Revolving utilisation',
    issue_code: 'UTILISATION_IMPUTED', issue: 'Supported fitted development imputation applies.', priority: 'INFORMATIONAL',
    affected_outputs: [effect('HISTORICAL_RISK', 'CAVEAT')]});
  renderEvidence(doc, response({evidence_status: 'INFORMATIONAL', items: [info]}), options);
  assert.match(doc.querySelector('#evidence-summary').textContent, /9 \/ 9/);
  assert.match(doc.querySelector('article').textContent, /Informational/);
  assert.match(doc.querySelector('article').textContent, /fitted development imputation/);
});
test('server text stays inert across issue, reason, next action and limitations', () => {
  const doc = documentWithEvidence();
  const unsafe = finding({issue: '<img src=x onerror=alert(1)>', reason: '<script>alert(2)</script>',
    next_action: '<svg onload=alert(3)>', evidence_name: '<iframe src=javascript:alert(4)>'});
  renderEvidence(doc, missingFico({items: [unsafe], limitations: ['<a href=javascript:alert(5)>text</a>']}), options);
  assert.match(doc.textContent, /<img src=x onerror=alert\(1\)>/); assert.match(doc.textContent, /<script>alert\(2\)<\/script>/);
  for (const tag of ['img', 'script', 'svg', 'iframe']) assert.equal(doc.querySelectorAll(tag).length, 0);
  assert.ok(doc.querySelectorAll('a').every(link => link.href.startsWith('assessment.html')));
});
test('cards have unique accessible headings, explicit priorities and short result announcements', () => {
  const doc = documentWithEvidence(); renderEvidence(doc, missingFico(), options);
  for (const card of doc.querySelectorAll('article')) {
    const title = doc.querySelector('#' + card.getAttribute('aria-labelledby')); assert.equal(title.tagName, 'H3');
  }
  const badge = descendants(doc).find(node => node.className === 'evidence-priority-badge');
  assert.equal(badge.getAttribute('aria-label'), 'Priority: Blocking');
  assert.ok(doc.querySelector('#evidence-announcement').textContent.length < 200);
  assert.equal(doc.querySelector('#evidence-list').tagName, 'OL');
});
test('draft and original input provenance are explicit and never imply restoration or a new prediction', () => {
  const doc = documentWithEvidence(); renderEvidence(doc, response(), options);
  assert.match(doc.querySelector('#evidence-summary').textContent, /Fictional draft · not assessed/);
  const assessment = {isDemo: true, response: {assessment_id: 'synthetic-original'}};
  renderEvidence(doc, response(), {...options, draft: false, assessment});
  assert.match(doc.querySelector('#evidence-summary').textContent, /Fictional demo inputs/);
  assert.match(doc.querySelector('#evidence-summary').textContent, /saved model result.*not replaced/);
  assert.match(doc.querySelector('#evidence-context').textContent, /synthetic-original/);
  assert.match(doc.querySelector('#evidence-context').textContent, /evidence-impact-v1/);
  assert.match(doc.querySelector('#evidence-context').textContent, /PASS or REVIEW is never actual lender approval/);
});
test('malformed priorities and unsafe correction targets fail before replacing valid content', () => {
  const doc = documentWithEvidence(); renderEvidence(doc, response(), options);
  const before = doc.textContent;
  assert.throws(() => renderEvidence(doc, missingFico({items: [finding({correction_field: 'javascript:alert(1)'})]}), options));
  assert.equal(doc.textContent, before);
  assert.throws(() => renderEvidence(doc, missingFico({items: [finding({priority_rank: 4})]}), options));
  assert.equal(doc.textContent, before);
});
test('rendering does not mutate backend data and clearing removes evidence text, state and announcements', () => {
  const doc = documentWithEvidence(), data = missingFico(), before = structuredClone(data);
  renderEvidence(doc, data, options); assert.deepEqual(data, before); clearEvidence(doc);
  for (const id of ['evidence-summary', 'evidence-list', 'evidence-context', 'evidence-announcement']) assert.equal(doc.querySelector('#' + id).textContent, '');
  assert.equal(doc.querySelector('#evidence-content').hidden, true);
});
