/**
 * DOM rendering for genuine assessment outputs and the same-page manual-result fallback.
 * Historical risk, illustrative policy and affordability stay separate; null risk is displayed as withheld.
 */
import {featureLabel} from './loan-contract.js';
import {validateAssessmentResponse} from './api-client.js';

const money = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 2});
export const formatMoney = (value) => value === null || value === undefined ? 'Not available' : money.format(value);
export const formatPercent = (value) => value === null || value === undefined ? 'Not available' : `${value.toFixed(1)}%`;

// Format a raw model-risk probability (fraction 0 to 1) for display as a percentage.
// Thresholds are applied to the raw fraction, not the multiplied percentage, so there is
// no unit ambiguity: 0.001 raw = 0.1%, shown as '0.10%'; anything below shows '<0.1%'.
export const formatProbabilityPercent = (rawProbability) => {
  if (rawProbability === null || rawProbability === undefined) return 'Withheld';
  if (typeof rawProbability !== 'number' || !Number.isFinite(rawProbability)) return 'Not available';
  if (rawProbability === 0) return '0.00%';
  if (rawProbability > 0 && rawProbability < 0.001) return '<0.1%';
  if (rawProbability > 0.999 && rawProbability < 1) return '>99.9%';
  if (rawProbability === 1) return '100.00%';
  return `${(rawProbability * 100).toFixed(2)}%`;
};
export function formatAssessmentTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Not available';
}
const ACTIONS = {
  CONTINUE_REVIEW: ['Continue review', 'The illustrative checks are complete. These results are not a lender approval.'],
  REQUEST_EVIDENCE: ['Provide missing evidence', 'Return to the form and enter only known fictional facts. Do not guess bureau values.'],
  REASSESS_TERMS: ['Review the requested amount', 'The combined burden exceeds the illustrative guideline. Reassess the fictional application.'],
  REFER_HUMAN: ['Human review required', 'Review the support warnings and policy findings before interpreting this historical estimate.'],
};
const REASONS = {
  REQUIRED_EVIDENCE_MISSING: 'Required evidence is missing.',
  UNFAMILIAR_CATEGORY: 'A category is outside the development vocabulary.',
};
/** Explain validated financial outputs, without attributing risk to individual features. */
// In plain English: Translate validated request and response numbers into separate finance, policy and missing-evidence sentences without inventing model causes.
export function explainAssessment({request, response}) {
  validateAssessmentResponse(response);
  const a = response.affordability;
  const known = value => typeof value === 'number' && Number.isFinite(value);
  const income = known(request.annual_inc) && request.annual_inc > 0 ? request.annual_inc / 12 : null;
  let finance = 'Monthly affordability cannot be fully explained until income, qualifying existing debt and the proposed payment are available. Unknown values have not been replaced with zero.';
  if (known(income) && known(a.existing_monthly_debt_usd) && known(a.emi_usd) && known(a.combined_burden_pct)) {
    const combined = a.existing_monthly_debt_usd + a.emi_usd;
    if (Number.isFinite(combined)) finance = `The applicant earns approximately ${formatMoney(income)} per month before deductions. Existing monthly debt payments are ${formatMoney(a.existing_monthly_debt_usd)}. The proposed loan adds ${formatMoney(a.emi_usd)} per month, bringing combined payments to approximately ${formatMoney(combined)}, or ${a.combined_burden_pct.toFixed(2)}% of monthly income.`;
  }
  const check = response.eligibility.checks.find(item => item.code === 'AFFORDABILITY');
  const burden = known(a.combined_burden_pct) ? a.combined_burden_pct.toFixed(2) + '%' : 'not available';
  let policy = `The returned illustrative policy outcome is ${response.eligibility.status}. Read the individual checks; this is not a bank approval or rejection.`;
  if (check?.result === 'PASS') policy += ` The affordability check passes: the calculated combined burden is ${burden}, within REVIVE's illustrative 40% guideline.`;
  else if (check?.result === 'REVIEW') policy += ` The affordability check needs review: the calculated combined burden is ${burden}, above REVIVE's illustrative 40% guideline. This alone does not establish inability to repay.`;
  else policy += ' The combined-burden check could not be completed from the available financial evidence.';
  if (response.eligibility.status === 'REVIEW' && check?.result === 'PASS') policy += ' The overall case still needs review because other evidence or support checks are unresolved.';
  const missing = response.evidence.missing_fields.map(featureLabel);
  const evidence = response.risk.status === 'WITHHELD'
    ? `The historical risk estimate is withheld${missing.length ? ' because required evidence is missing: ' + missing.join(', ') : '; review the model-support and withholding reasons'}. ${known(a.emi_usd) ? 'The monthly payment remains available because its formula does not depend on the credit score.' : 'The payment is also unavailable where financial inputs are missing.'}`
    : 'Required evidence was supplied for this estimate; completeness does not verify authenticity or suitability for real lending.';
  return {finance, policy, evidence};
}
// Translate the validated API contract into display labels; WITHHELD remains unavailable rather than zero risk.
export function assessmentView(response) {
  validateAssessmentResponse(response);
  const available = response.risk.status === 'AVAILABLE';
  return {
    probability: available ? formatProbabilityPercent(response.risk.predicted_chargeoff_probability) : 'Withheld',
    riskDescription: available ? `The model estimates a historical charge-off probability of approximately ${(response.risk.predicted_chargeoff_probability * 100).toFixed(2)}% for this profile. This statistical estimate reflects patterns in historical US lending data, not a guarantee of future repayment. This is not an approval decision or a prediction validated for current applicants.` : 'No model probability is available for this assessment. Review the missing evidence and support warnings below.',
    reasons: response.risk.reason_codes.map((code) => REASONS[code] || code),
    emi: formatMoney(response.affordability.emi_usd), debt: formatMoney(response.affordability.existing_monthly_debt_usd),
    burden: formatPercent(response.affordability.combined_burden_pct), apr: formatPercent(response.affordability.illustrative_apr * 100),
    action: ACTIONS[response.next_action],
  };
}
function find(root, id) { return root.querySelector(`#${id}`); }
function set(root, id, value) { const node = find(root, id); if (node) node.textContent = value; }
// API and applicant values enter textContent, which cannot execute returned markup.
function element(root, tag, value, className) {
  const node = (root.ownerDocument || root).createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function list(root, items, empty) {
  const node = element(root, 'ul', undefined, 'text-list');
  for (const item of items.length ? items : empty ? [empty] : []) node.append(element(root, 'li', item));
  return node;
}
function fillList(root, id, items, empty) {
  const node = find(root, id); if (!node) return;
  const values = items.length ? items : empty ? [empty] : [];
  node.replaceChildren(...values.map((item) => element(root, 'li', item)));
}
function row(root, label, value) {
  const item = element(root, 'div');
  item.append(element(root, 'dt', label), element(root, 'dd', value));
  return item;
}
function inputValue(key, value, request, response) {
  if (value === null || value === undefined) {
    if (key === 'dti' && request.annual_inc > 0 && request.existing_monthly_debt_usd !== null
        && request.existing_monthly_debt_usd !== undefined) return 'Derived by backend from supplied income and qualifying debt';
    if (key === 'existing_monthly_debt_usd' && response.affordability.existing_monthly_debt_usd !== null) {
      return `${formatMoney(response.affordability.existing_monthly_debt_usd)} (derived by backend)`;
    }
    return 'Unknown / not supplied';
  }
  if (['loan_amnt', 'annual_inc', 'existing_monthly_debt_usd'].includes(key)) return formatMoney(value);
  return ['dti', 'revol_util'].includes(key) ? formatPercent(value) : String(value).replaceAll('_', ' ');
}

/** Announce a short state change; do not place the entire assessment in a live region. */
export function renderResultsState(root, name, {notice = '', focus = false} = {}) {
  for (const id of ['loading', 'empty', 'error', 'content']) {
    const node = find(root, `results-${id}`); if (node) node.hidden = id !== name;
  }
  const edit = find(root, 'edit-assessment'); if (edit) edit.hidden = name !== 'content';
  const warning = find(root, 'results-saved-warning'); if (warning) warning.hidden = name !== 'content' || !notice;
  set(root, 'results-saved-message', notice);
  const messages = {
    loading: 'Opening your assessment.',
    empty: 'No current assessment. Start a fictional application.',
    error: 'The assessment could not be opened. Review the error message and retry.',
    content: notice ? 'Earlier verified assessment loaded. The backend is unavailable; this result has not been refreshed.' : 'Assessment ready. Historical risk, illustrative policy and affordability are shown separately.',
  };
  set(root, 'results-announcement', messages[name] || '');
  if (focus) find(root, `results-${name}`)?.focus({preventScroll: false});
}

// Fill the separate risk, policy, finance and evidence regions from the same recorded response.
// In plain English: Put actual API results into the Results page using safe text nodes, keeping risk and illustrative policy separate.
export function renderAssessment(root, assessment) {
  const {request, response, createdAt, isDemo} = assessment;
  const view = assessmentView(response);
  const explanation = explainAssessment(assessment);
  set(root, 'financial-explanation', explanation.finance);
  set(root, 'policy-explanation', explanation.policy);
  set(root, 'missing-evidence-explanation', explanation.evidence);
  set(root, 'risk-status', response.risk.status === 'AVAILABLE' ? 'Historical model estimate' : 'Prediction withheld');
  const riskStatus = find(root, 'risk-status'); if (riskStatus) riskStatus.dataset.state = response.risk.status.toLowerCase();
  set(root, 'risk-value', view.probability); set(root, 'risk-description', view.riskDescription);
  fillList(root, 'risk-reasons', view.reasons);
  const reasons = find(root, 'risk-reasons'); if (reasons) reasons.hidden = !view.reasons.length;
  set(root, 'eligibility-status', response.eligibility.status);
  const eligibility = find(root, 'eligibility-status'); if (eligibility) eligibility.dataset.state = response.eligibility.status.toLowerCase();
  set(root, 'policy-version', response.eligibility.policy_version);
  fillList(root, 'policy-checks', response.eligibility.checks.map((check) => `${check.result} · ${check.explanation}`), 'No policy checks returned.');
  set(root, 'emi-value', view.emi); set(root, 'debt-value', view.debt); set(root, 'burden-value', view.burden);
  set(root, 'apr-value', view.apr); set(root, 'term-value', String(response.affordability.term_months));
  fillList(root, 'affordability-assumptions', response.affordability.assumptions, 'No additional assumptions returned.');
  set(root, 'next-action', view.action[0]); set(root, 'next-action-description', view.action[1]);
  fillList(root, 'evidence-list', response.evidence.missing_fields.map(featureLabel), 'No required evidence is missing.');
  fillList(root, 'evidence-warnings', response.evidence.warnings, 'No missing-value adjustments were needed.');
  fillList(root, 'support-warnings', response.support.warnings, 'No observed-support warnings returned. This does not establish real-world applicability.');
  fillList(root, 'limitations-list', response.limitations, 'Restricted educational demonstration; no real lending approval.');
  set(root, 'model-version', response.risk.model_version || 'Unavailable'); set(root, 'assessment-id', response.assessment_id);
  set(root, 'assessment-time', formatAssessmentTime(createdAt));
  set(root, 'result-workspace-mode', isDemo ? 'Fictional demo applicant · genuine API response' : 'Manually entered fictional inputs · volatile response');
  const summary = find(root, 'input-summary');
  if (summary) {
    summary.replaceChildren();
    for (const [key, value] of Object.entries(request).filter(([key]) => !['request_id', 'term_months'].includes(key))) {
      const item = row(root, featureLabel(key), inputValue(key, value, request, response));
      item.dataset.field = key; summary.append(item);
    }
  }
  const edit = find(root, 'edit-assessment');
  if (edit) {
    edit.textContent = response.next_action === 'REQUEST_EVIDENCE' ? 'Add fictional evidence' : 'Edit assessment';
    const field = response.evidence.missing_fields[0];
    edit.href = 'assessment.html' + (field && /^[a-z_0-9]+$/.test(field) ? `#${field}` : '');
  }
}

/** A complete, structured result stays on the page when volatile handoff is unavailable. */
// Render the same substantive result on Assessment when manual cross-page transfer is unavailable.
// In plain English: Display the complete genuine result on Assessment when manual cross-page volatile transfer is unavailable.
export function renderInlineAssessment(container, assessment) {
  const {response, createdAt, isDemo} = assessment;
  const view = assessmentView(response);
  const explanation = explainAssessment(assessment);
  container.replaceChildren();
  const section = (key, title) => {
    const node = element(container, 'section', undefined, 'inline-result-section');
    const heading = element(container, 'h3', title); heading.id = `inline-${key}-heading`;
    node.setAttribute('aria-labelledby', heading.id); node.append(heading); return node;
  };
  const action = section('action', 'Suggested next action'); action.className += ' inline-next-action';
  action.append(element(container, 'p', view.action[0], 'inline-action-title'), element(container, 'p', view.action[1]));
  container.append(action);
  const pair = element(container, 'div', undefined, 'inline-result-pair');
  const risk = section('risk', 'Historical charge-off risk');
  risk.append(element(container, 'p', view.probability, 'inline-metric'), element(container, 'p', view.riskDescription));
  if (view.reasons.length) risk.append(list(container, view.reasons));
  const policy = section('policy', 'Illustrative eligibility');
  policy.append(element(container, 'p', response.eligibility.status, 'inline-metric'), element(container, 'p', 'Demonstration policy checks only; this is not actual lender approval.'),
    list(container, response.eligibility.checks.map((check) => `${check.result} · ${check.explanation}`), 'No policy checks returned.'));
  pair.append(risk, policy); container.append(pair);
  const finance = section('finance', 'Payment affordability');
  const metrics = element(container, 'dl', undefined, 'inline-finance-grid');
  metrics.append(row(container, 'Proposed payment · USD / month', view.emi), row(container, 'Existing debt · USD / month', view.debt), row(container, 'Combined burden · including proposed payment', view.burden));
  finance.append(metrics, element(container, 'p', `${view.apr} nominal annual APR · reducing balance · ${response.affordability.term_months} months · fees excluded.`),
    list(container, response.affordability.assumptions, 'No additional assumptions returned.'));
  container.append(finance);
  finance.append(element(container, 'p', explanation.finance), element(container, 'p', explanation.policy), element(container, 'p', explanation.evidence));
  const evidence = section('evidence', 'Evidence and model support');
  evidence.append(element(container, 'h4', 'Missing evidence'), list(container, response.evidence.missing_fields.map(featureLabel), 'No required evidence is missing.'),
    element(container, 'h4', 'Missing-value notes'), list(container, response.evidence.warnings, 'No missing-value adjustments were needed.'),
    element(container, 'h4', 'Support warnings'), list(container, response.support.warnings, 'No observed-support warnings returned. This does not establish real-world applicability.'));
  container.append(evidence);
  const record = section('record', 'Assessment record');
  const details = element(container, 'dl', undefined, 'inline-record');
  details.append(row(container, 'Model version', response.risk.model_version || 'Unavailable'), row(container, 'Policy version', response.eligibility.policy_version),
    row(container, 'Assessment reference', response.assessment_id), row(container, 'Assessed at', formatAssessmentTime(createdAt)));
  record.append(element(container, 'p', isDemo ? 'Fictional demo applicant · genuine API response' : 'Manually entered fictional inputs · this result is held in page memory only.'), details);
  container.append(record);
  const limitations = section('limitations', 'Research limitations');
  limitations.append(list(container, response.limitations, 'Restricted educational demonstration; no real lending approval.'),
    element(container, 'p', 'For fictional educational review only. No actual lending decision or guarantee of repayment.'));
  container.append(limitations);
  set(container.ownerDocument, 'inline-results-announcement', response.risk.status === 'WITHHELD' ? 'Assessment ready. Prediction withheld. Review the next action and missing evidence.' : 'Assessment ready. A historical model estimate, illustrative policy checks and affordability are available below.');
}
