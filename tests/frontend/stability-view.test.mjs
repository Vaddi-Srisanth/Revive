import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBaseline, renderComparison, clearComparison} from '../../frontend/assets/js/stability-view.js';
import {compareAssessments} from '../../frontend/assets/js/stability-model.js';

// Synthetic UI contract fixtures only; these numbers are never product predictions.
function assessment({probability = 0.12, withheld = false, income = 60000, dti = 20, debt = 1000,
  emi = 498.214647, burden = 29.96429294, policy = 'PASS'} = {}) {
  return {
    request: {term_months: 36, loan_amnt: 15000, annual_inc: income, dti, existing_monthly_debt_usd: debt,
      emp_length: '5 years', home_ownership: 'RENT', purpose: 'debt_consolidation',
      fico_range_low: withheld ? null : 680, delinq_2yrs: 0, revol_util: 35, inq_last_6mths: 1, open_acc: 6},
    response: {
      schema_version: '1.0.0', assessment_id: 'synthetic-ui-assessment',
      risk: {status: withheld ? 'WITHHELD' : 'AVAILABLE', predicted_chargeoff_probability: withheld ? null : probability,
        risk_band: null, target_definition: 'historical-chargeoff-among-selected-resolved-36m-funded-loans',
        model_version: 'synthetic-only-model', reason_codes: withheld ? ['REQUIRED_EVIDENCE_MISSING'] : []},
      eligibility: {status: policy, policy_version: 'demo-policy-v1',
        checks: [{code: 'AFFORDABILITY', result: policy, explanation: 'Synthetic policy finding.'}]},
      affordability: {illustrative_apr: 0.12, term_months: 36, emi_usd: emi, existing_monthly_debt_usd: debt,
        combined_burden_pct: burden, assumptions: ['Synthetic finance assumption.']},
      evidence: {missing_fields: withheld ? ['fico_range_low'] : [], warnings: []},
      support: {in_distribution: true, warnings: []}, limitations: ['Synthetic historical research limitation.'],
      next_action: withheld ? 'REQUEST_EVIDENCE' : policy === 'PASS' ? 'CONTINUE_REVIEW' : 'REASSESS_TERMS',
    },
    createdAt: Date.UTC(2026, 10, 13, 12, 0), isDemo: true,
  };
}

class Element {
  constructor(tag, ownerDocument) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = ownerDocument;
    this.children = []; this.attributes = {}; this.dataset = {}; this.style = {};
    this._text = ''; this.hidden = false; this.id = '';
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(' '); }
  append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { this._text = ''; this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  querySelectorAll(selector) {
    return all(this).filter((node) => selector.startsWith('#') ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase());
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}
const all = (node) => node.children.flatMap((child) => [child, ...all(child)]);
class Document extends Element {
  constructor() { super('document', null); this.ownerDocument = this; }
  createElement(tag) { return new Element(tag, this); }
  add(id) { const node = this.createElement('div'); node.id = id; this.append(node); return node; }
}
function documentWithLab() {
  const doc = new Document();
  for (const id of ['baseline-summary', 'comparison-body', 'comparison-content', 'comparison-announcement']) doc.add(id);
  return doc;
}

test('baseline renderer displays genuine zero, supplied DTI, units and provenance separately', () => {
  const doc = documentWithLab(); renderBaseline(doc, assessment({probability: 0}));
  const text = doc.querySelector('#baseline-summary').textContent;
  assert.match(text, /0\.00%/); assert.match(text, /\$498\.21/); assert.match(text, /USD \/ month/);
  assert.match(text, /20\.00%/); assert.match(text, /Fictional demo baseline/); assert.match(text, /synthetic-only-model/);
  assert.match(text, /preserved/i); assert.match(text, /not replace/);
});
test('baseline renderer keeps withheld risk and missing finance distinct from actual zero debt', () => {
  const doc = documentWithLab(); renderBaseline(doc, assessment({withheld: true, emi: null, burden: null, debt: 0}));
  const text = doc.querySelector('#baseline-summary').textContent;
  assert.match(text, /Withheld/); assert.match(text, /Not available/); assert.match(text, /\$0\.00/);
  assert.doesNotMatch(text, /Historical charge-off probability0\.00%/);
});
test('withheld original evidence is actionable before any scenario can be compared', () => {
  const doc = documentWithLab(); renderBaseline(doc, assessment({withheld: true}));
  const text = doc.querySelector('#baseline-summary').textContent;
  assert.match(text, /Original assessment needs review/); assert.match(text, /prediction is withheld/);
  assert.match(text, /Missing evidence: FICO lower bound/);
  assert.equal(doc.querySelector('#baseline-summary').querySelector('a').href, 'assessment.html#fico_range_low');
  assert.equal(doc.querySelector('#comparison-body').textContent, '');
  renderBaseline(doc, assessment());
  assert.equal(doc.querySelector('#lab-original-evidence-heading'), null);
});
test('original support cautions are visible and safely rendered without needing a comparison', () => {
  const doc = documentWithLab(), base = assessment();
  base.response.support.in_distribution = false;
  base.response.support.warnings = ['<img src=x onerror=alert(1)>'];
  renderBaseline(doc, base);
  const text = doc.querySelector('#baseline-summary').textContent;
  assert.match(text, /observed-support cautions/); assert.match(text, /<img src=x onerror=alert\(1\)>/);
  assert.equal(doc.querySelector('img'), null);
  assert.equal(doc.querySelector('#baseline-summary').querySelector('a').href, 'assessment.html');
  assert.equal(doc.querySelector('#comparison-body').textContent, '');
});
test('comparison uses raw API deltas, explicit units, policy status change and semantic headings', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment({probability: 0.135, income: 54000, dti: null, burden: 42.5, policy: 'REVIEW'});
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const text = doc.querySelector('#comparison-body').textContent;
  assert.match(text, /12\.00%/); assert.match(text, /13\.50%/); assert.match(text, /\+1\.50 pp/);
  assert.match(text, /\+12\.54 pp/); assert.match(text, /Status changed/);
  assert.match(text, /Original/); assert.match(text, /Hypothetical/); assert.match(text, /Change/);
  assert.match(text, /Historical charge-off probability/); assert.match(text, /Illustrative eligibility/);
  assert.match(text, /Original evidence and policy/); assert.match(text, /Hypothetical evidence and policy/);
  for (const section of doc.querySelectorAll('section')) assert.ok(doc.querySelector('#' + section.getAttribute('aria-labelledby')));
  for (const cell of doc.querySelectorAll('td')) assert.match(cell.getAttribute('aria-label'), /^(Original|Hypothetical|Change): /);
  assert.ok(doc.querySelector('#comparison-announcement').textContent.length < 200);
});
test('hypothetical support or withheld caution precedes metrics and keeps returned text inert', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment({policy: 'REVIEW'});
  scenario.response.support.in_distribution = false;
  scenario.response.support.warnings = ['loan_amnt outside observed support. <img src=x onerror=alert(1)>'];
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const host = doc.querySelector('#comparison-body');
  let notice = doc.querySelector('#lab-scenario-caution-heading').parentElement;
  assert.ok(host.children.indexOf(notice) < host.children.findIndex((node) => node.tagName === 'TABLE'));
  assert.match(notice.textContent, /loan_amnt outside observed support/);
  assert.match(notice.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(notice.querySelector('img'), null);
  const withheld = assessment({withheld: true});
  renderComparison(doc, base, withheld, compareAssessments(base, withheld));
  notice = doc.querySelector('#lab-scenario-caution-heading').parentElement;
  assert.match(notice.textContent, /prediction is withheld/);
  assert.match(notice.textContent, /Missing evidence: FICO lower bound/);
  assert.ok(host.children.indexOf(notice) < host.children.findIndex((node) => node.tagName === 'TABLE'));
});
test('withheld comparison never draws a missing prediction as a zero-width risk bar', () => {
  const doc = documentWithLab(), base = assessment({withheld: true}), scenario = assessment({withheld: true});
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const risk = all(doc).find((node) => node.dataset.chart === 'risk');
  assert.equal(all(risk).filter((node) => node.dataset.value !== undefined).length, 0);
  assert.match(risk.textContent, /Not available — no bar/);
  assert.match(doc.querySelector('#comparison-body').textContent, /Not comparable/);
  assert.match(doc.querySelector('#comparison-body').textContent, /FICO lower bound/);
});
test('risk visuals use the full zero-to-100 scale and high burdens get a zero-based expanded scale', () => {
  const doc = documentWithLab(), base = assessment({probability: 0}), scenario = assessment({probability: 0.1, burden: 155});
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const risk = all(doc).find((node) => node.dataset.chart === 'risk');
  const burden = all(doc).find((node) => node.dataset.chart === 'burden');
  const riskBars = all(risk).filter((node) => node.dataset.value !== undefined);
  assert.match(risk.textContent, /0% — 100%/); assert.equal(riskBars[0].style.width, '0%'); assert.equal(riskBars[1].style.width, '10%');
  assert.match(burden.textContent, /0% — 175%/);
  assert.equal(risk.getAttribute('aria-hidden'), 'true');
  assert.ok(all(burden).filter((node) => node.dataset.value !== undefined).every((node) => Number.parseFloat(node.style.width) <= 100));
});
test('small measured changes are identified as below display precision rather than erased', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment({probability: 0.1200001});
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  assert.match(doc.querySelector('#comparison-body').textContent, /\+<0\.01 pp/);
  assert.match(doc.querySelector('#comparison-body').textContent, /unrounded API values/);
});
test('changed and constant features preserve unknown and zero meanings with accounting provenance', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment({income: 54000, dti: null});
  base.request.emp_length = null; scenario.request.emp_length = null;
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const text = doc.querySelector('#comparison-body').textContent;
  assert.match(text, /Annual income/); assert.match(text, /\$60,000\.00 → \$54,000\.00/);
  assert.match(text, /20\.00% → 22\.22%/); assert.match(text, /Unknown \/ not supplied/);
  assert.match(text, /DTI provenance/); assert.match(text, /backend existing debt/);
  assert.match(text, /36 months/); assert.match(text, /12%/); assert.match(text, /not causal effects/);
});
test('changed inputs show signed raw-value dollar and percentage-point differences with units', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment({income: 54000, dti: null});
  scenario.request.loan_amnt = 12000;
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  const inputRow = (field) => all(doc).find((node) => node.dataset.field === field).textContent;
  assert.match(inputRow('loan_amnt'), /Change: −\$3,000\.00 USD/);
  assert.match(inputRow('annual_inc'), /Change: −\$6,000\.00 USD \/ year/);
  assert.match(inputRow('dti'), /Change: \+2\.22 pp/);
  scenario.request.loan_amnt = base.request.loan_amnt + 0.004;
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  assert.match(inputRow('loan_amnt'), /Change: \+<\$0\.01 USD/);
});
test('backend and request text is rendered as text without executable HTML', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment();
  scenario.response.support.warnings = ['<img src=x onerror=alert(1)>'];
  scenario.response.eligibility.checks[0].explanation = '<script>alert(2)</script>';
  scenario.request.home_ownership = '<svg onload=alert(3)>';
  renderComparison(doc, base, scenario, compareAssessments(base, scenario));
  assert.match(doc.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.match(doc.textContent, /<script>alert\(2\)<\/script>/);
  assert.match(doc.textContent, /<svg onload=alert\(3\)>/);
  for (const tag of ['img', 'script', 'svg']) assert.equal(doc.querySelectorAll(tag).length, 0);
});
test('clear comparison removes old numbers and announcements without touching the baseline', () => {
  const doc = documentWithLab(), base = assessment(), scenario = assessment();
  renderBaseline(doc, base); const before = doc.querySelector('#baseline-summary').textContent;
  renderComparison(doc, base, scenario, compareAssessments(base, scenario)); clearComparison(doc);
  assert.equal(doc.querySelector('#comparison-content').hidden, true);
  assert.equal(doc.querySelector('#comparison-body').textContent, '');
  assert.equal(doc.querySelector('#comparison-announcement').textContent, '');
  assert.equal(doc.querySelector('#baseline-summary').textContent, before);
});
