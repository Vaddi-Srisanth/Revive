/**
 * Render validated Evidence Priority findings in the exact order returned by FastAPI.
 * Safe text nodes, correction links and explicit affected outputs explain a rule-based review without inventing risk.
 */
import {MODEL_FEATURES, featureLabel} from './loan-contract.js';
import {validateEvidenceResponse} from './evidence-api.js';
import {formatAssessmentTime} from './results-view.js';

const priorities = {BLOCKING: 'Blocking', REVIEW: 'Review', INFORMATIONAL: 'Informational'};
const outputs = {
  HISTORICAL_RISK: 'Historical model risk', EMI: 'Illustrative EMI',
  COMBINED_BURDEN: 'Combined debt burden', ILLUSTRATIVE_ELIGIBILITY: 'Illustrative eligibility',
};
const effects = {WITHHELD: 'withheld', UNAVAILABLE: 'unavailable', REVIEW: 'review needed', CAVEAT: 'caveat applies'};
const sources = {
  'evidence-completeness': 'Evidence completeness rule',
  'model-support': 'Model support check',
  'affordability-policy': 'Illustrative affordability policy',
};
const headings = {
  SUFFICIENT: 'The required evidence is present.',
  NEEDS_EVIDENCE: 'Some answers need more evidence.',
  NEEDS_REVIEW: 'These findings need a closer review.',
  INFORMATIONAL: 'The evidence has qualifications.',
};
const summaries = {
  SUFFICIENT: 'No current evidence gap or support finding was identified by this policy. This is not an actual lending approval or a guarantee that the historical model applies today.',
  NEEDS_EVIDENCE: 'Start with the blocking findings below. Missing evidence is not a high-risk prediction, and no missing value is guessed.',
  NEEDS_REVIEW: 'Review the stated support or illustrative policy findings before interpreting the assessment. A review priority is not a credit-risk tier.',
  INFORMATIONAL: 'No blocking evidence finding was returned. Read the disclosed missing-value handling and caveats alongside the assessment.',
};
const correctionFields = new Set([...MODEL_FEATURES, 'existing_monthly_debt_usd', 'debt-mode']);
const find = (doc, id) => doc.querySelector('#' + id);
function element(doc, tag, value, className) {
  const node = doc.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function record(doc, label, value) {
  const node = element(doc, 'div');
  node.append(element(doc, 'dt', label), element(doc, 'dd', value));
  return node;
}
function list(doc, values, className = 'text-list') {
  const node = element(doc, 'ul', undefined, className);
  for (const value of values) node.append(element(doc, 'li', value));
  return node;
}
function labeledSection(doc, tag, id, title, className) {
  const node = element(doc, tag, undefined, className), heading = element(doc, 'h3', title);
  heading.id = id; node.setAttribute('aria-labelledby', id); node.append(heading);
  return node;
}
function inputLabel(field) {
  return field === 'debt-mode' ? 'existing obligations' : featureLabel(field).toLowerCase();
}

// Evidence presence, model-scoring readiness and affordability completeness answer different questions.
function renderSummary(doc, response, {assessment, draft, checkedAt}) {
  const host = find(doc, 'evidence-summary'); if (!host) return;
  host.replaceChildren();
  const top = element(doc, 'div', undefined, 'evidence-summary-top'), copy = element(doc, 'div');
  copy.append(element(doc, 'p', '01 / EVIDENCE COMPLETENESS', 'small-label'), element(doc, 'h2', headings[response.evidence_status]));
  const mode = draft ? 'Fictional draft · not assessed' : assessment?.isDemo ? 'Fictional demo inputs' : 'Fictional manual inputs · volatile';
  top.append(copy, element(doc, 'span', mode, 'label-tag'));
  host.append(top, element(doc, 'p', summaries[response.evidence_status], 'evidence-summary-copy'));
  const metrics = element(doc, 'dl', undefined, 'evidence-summary-metrics');
  metrics.append(record(doc, 'Required evidence present', response.required_evidence_present + ' / ' + response.required_evidence_total),
    record(doc, 'Model-scoring evidence', response.risk_evidence_status === 'READY' ? 'Ready' : 'Withheld'),
    record(doc, 'Affordability evidence', response.affordability_status === 'COMPLETE' ? 'Complete' : 'Incomplete'),
    record(doc, 'Illustrative eligibility', response.eligibility_status));
  host.append(metrics, element(doc, 'p', response.risk_evidence_status === 'READY'
    ? 'Evidence ready for model scoring. This check does not run a new model prediction; Ready is not a historical risk estimate.'
    : 'Historical risk evidence is withheld. No probability or high-risk label is inferred from missing or unsupported information.', 'evidence-summary-note'));
  if (response.affordability_status === 'INCOMPLETE') {
    host.append(element(doc, 'p', 'Affordability evidence is incomplete. Illustrative EMI is ' + (response.emi_available ? 'available' : 'unavailable')
      + '; combined debt burden is ' + (response.combined_burden_available ? 'available' : 'unavailable') + '. Review the financial dependencies in the findings below.', 'evidence-summary-notice'));
  }
  host.append(element(doc, 'p', draft
    ? 'This is a check of the recoverable fictional draft, not an assessment result. Correct the known inputs on Assessment, then reassess.'
    : 'These findings use the original assessed inputs. The saved model result remains on Assessment Results and is not replaced by this check.', 'evidence-summary-copy'));
  host.append(element(doc, 'p', 'Checked ' + formatAssessmentTime(checkedAt) + ' · rule-based decision impact', 'evidence-summary-copy'));
}

// Each finding explains its priority, affected outputs, source and a safe link to the relevant input.
function renderItem(doc, item, index) {
  const li = element(doc, 'li');
  const card = element(doc, 'article', undefined, 'evidence-card');
  card.dataset.field = item.field; card.dataset.issue = item.issue_code;
  const titleId = 'evidence-finding-' + (index + 1);
  card.setAttribute('aria-labelledby', titleId);
  const top = element(doc, 'div', undefined, 'evidence-card-top');
  const order = element(doc, 'span', String(index + 1).padStart(2, '0'), 'evidence-card-order'); order.setAttribute('aria-hidden', 'true');
  const heading = element(doc, 'div', undefined, 'evidence-card-heading'), title = element(doc, 'h3', item.evidence_name);
  title.id = titleId; heading.append(title, element(doc, 'p', item.issue, 'evidence-card-issue'));
  const priority = element(doc, 'span', priorities[item.priority], 'evidence-priority-badge');
  priority.dataset.priority = item.priority; priority.setAttribute('aria-label', 'Priority: ' + priorities[item.priority]);
  top.append(order, heading, priority); card.append(top);
  const reason = element(doc, 'p', undefined, 'evidence-card-reason');
  reason.append(element(doc, 'strong', 'Why this has priority'), element(doc, 'span', item.reason)); card.append(reason);
  const details = element(doc, 'dl', undefined, 'evidence-card-details');
  const affected = element(doc, 'div'); affected.append(element(doc, 'dt', 'Assessment outputs affected'));
  const value = element(doc, 'dd');
  value.append(list(doc, item.affected_outputs.map((finding) => outputs[finding.output] + ' · ' + effects[finding.effect]), 'evidence-output-list'));
  affected.append(value); details.append(affected, record(doc, 'Source of finding', sources[item.source])); card.append(details);
  const next = element(doc, 'div', undefined, 'evidence-next-step');
  next.append(element(doc, 'h4', 'Next action'), element(doc, 'p', item.next_action));
  const link = element(doc, 'a', 'Review ' + inputLabel(item.correction_field), 'button button-small button-secondary');
  link.href = 'assessment.html' + (correctionFields.has(item.correction_field) ? '#' + item.correction_field : '');
  next.append(link); card.append(next); li.append(card); return li;
}

// Keep the rule-based method and research limits discoverable beside the ranked findings.
function renderContext(doc, response, {assessment, draft, checkedAt}) {
  const host = find(doc, 'evidence-context'); if (!host) return;
  host.replaceChildren(element(doc, 'p', '03 / WHY THIS ORDER', 'small-label'), element(doc, 'h2', 'Rule-based decision impact.'));
  host.append(element(doc, 'p', 'The order follows demonstrable effects on assessment outputs. It is not feature importance, a value-of-information estimate or a prediction of how much a score would change.'));
  const method = element(doc, 'details', undefined, 'context-details');
  method.append(element(doc, 'summary', 'How these priorities are ordered'), list(doc, response.requirements)); host.append(method);
  host.append(element(doc, 'h3', 'Research and policy boundaries'), list(doc, response.limitations),
    element(doc, 'p', 'The historical model concerns selected US funded, resolved 36-month loans. The 12% nominal annual reducing-balance APR and 40% combined-burden guideline are illustrative; fees are excluded. PASS or REVIEW is never actual lender approval.'));
  const provenance = element(doc, 'details', undefined, 'context-details');
  provenance.append(element(doc, 'summary', 'Evidence policy and input record'));
  const recordList = element(doc, 'dl', undefined, 'evidence-policy-record');
  recordList.append(record(doc, 'Evidence method', response.method), record(doc, 'Evidence policy version', response.evidence_policy_version),
    record(doc, 'Model version', response.model_version || 'Unavailable'), record(doc, 'Illustrative policy version', response.assessment_policy_version),
    record(doc, 'Input source', draft ? 'Current fictional draft · not assessed' : 'Original fictional assessment'),
    record(doc, 'Checked at', formatAssessmentTime(checkedAt)));
  if (!draft && assessment?.response?.assessment_id) recordList.append(record(doc, 'Original assessment reference', assessment.response.assessment_id));
  provenance.append(recordList); host.append(provenance,
    element(doc, 'p', 'When supported, this completed evidence review may remain for up to 15 minutes in volatile report memory. Refresh requests a new check from recoverable inputs. Clearing or losing the workspace removes that source; no manual profile or evidence result is saved to durable browser storage.'));
}

/** Render only the validated server order; the browser never invents evidence priorities. */
// In plain English: Explain operational findings and next evidence actions; do not label this learned feature importance.
export function renderEvidence(doc, response, {assessment = null, draft = false, checkedAt = Date.now()} = {}) {
  validateEvidenceResponse(response);
  const context = {assessment, draft, checkedAt};
  renderSummary(doc, response, context);
  const host = find(doc, 'evidence-list');
  if (host) {
    host.replaceChildren(...response.items.map((item, index) => renderItem(doc, item, index)));
    if (!response.items.length) {
      const li = element(doc, 'li');
      const complete = labeledSection(doc, 'section', 'evidence-complete-heading', 'No evidence gaps identified.', 'evidence-complete-state');
      complete.append(element(doc, 'p', 'No follow-up evidence is requested for these inputs. Continue reviewing the assessment and its research limitations.'),
        element(doc, 'p', 'Evidence completeness does not establish real-world applicability, current applicant validity or actual approval.'));
      li.append(complete); host.append(li);
    }
  }
  renderContext(doc, response, context);
  const announcement = find(doc, 'evidence-announcement');
  if (announcement) announcement.textContent = response.items.length
    ? 'Evidence checked. ' + response.items.length + ' finding' + (response.items.length === 1 ? '' : 's') + '. Model-scoring evidence: ' + (response.risk_evidence_status === 'READY' ? 'ready; no new prediction run.' : 'withheld.')
    : 'Evidence checked. No current evidence gaps identified. This is not actual lender approval.';
}

// Losing or clearing the source must remove the old evidence details and announcement as well.
export function clearEvidence(doc) {
  for (const id of ['evidence-summary', 'evidence-list', 'evidence-context']) find(doc, id)?.replaceChildren();
  const content = find(doc, 'evidence-content'); if (content) content.hidden = true;
  const announcement = find(doc, 'evidence-announcement'); if (announcement) announcement.textContent = '';
}
