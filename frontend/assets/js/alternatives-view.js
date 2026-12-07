/**
 * Render genuine financial comparisons and provide the table reused by the printable report.
 * Smaller amounts are tradeoffs, not offers; alternative historical risk is explicitly not computed.
 */
import {featureLabel} from './loan-contract.js';
import {validateAlternativesResponse} from './alternatives-api.js';
import {validateAssessmentResponse} from './api-client.js';
import {formatAssessmentTime, formatMoney} from './results-view.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const money = value => finite(value) ? formatMoney(value) : 'Not available';
const percent = value => finite(value) ? value.toFixed(2) + '%' : 'Not available';
// Keep tiny nonzero differences visible below display precision rather than rounding them into apparent zero.
export function signedComparisonMoney(value) {
  if (!finite(value)) return 'Not comparable';
  if (value !== 0 && Math.abs(value) < 0.005) return (value < 0 ? '−' : '+') + '<$0.01';
  return (value < 0 ? '−' : value > 0 ? '+' : '') + formatMoney(Math.abs(value));
}
export function signedComparisonPp(value) {
  if (!finite(value)) return 'Not comparable';
  if (value !== 0 && Math.abs(value) < 0.005) return (value < 0 ? '−' : '+') + '<0.01 pp';
  return (value < 0 ? '−' : value > 0 ? '+' : '') + Math.abs(value).toFixed(2) + ' pp';
}
const find = (doc, id) => doc.querySelector('#' + id);
function element(doc, tag, value, className) {
  const node = doc.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function list(doc, values, className = 'text-list') {
  const node = element(doc, 'ul', undefined, className);
  for (const value of values) node.append(element(doc, 'li', value));
  return node;
}
function record(doc, label, value) {
  const node = element(doc, 'div'); node.append(element(doc, 'dt', label), element(doc, 'dd', value)); return node;
}
function financialMetrics(doc, values) {
  const node = element(doc, 'dl', undefined, 'alternatives-metrics');
  node.append(record(doc, 'Original amount · USD', money(values.loan_amnt)), record(doc, 'Illustrative EMI · USD / month', money(values.emi_usd)),
    record(doc, 'Combined debt burden', percent(values.combined_burden_pct)), record(doc, 'Illustrative policy', values.eligibility.status));
  return node;
}

/** The pre-submit summary comes only from the existing genuine S3 assessment. */
export function renderAlternativesBaseline(doc, assessment) {
  const host = find(doc, 'alternatives-baseline'); if (!host) return;
  if (!assessment) { host.replaceChildren(); return; }
  validateAssessmentResponse(assessment.response);
  host.replaceChildren(element(doc, 'p', 'ORIGINAL ASSESSMENT', 'small-label'), element(doc, 'h3', 'The request stays intact.'));
  host.append(financialMetrics(doc, {...assessment.response.affordability, loan_amnt: assessment.request.loan_amnt, eligibility: assessment.response.eligibility}),
    element(doc, 'p', 'Genuine original assessment from ' + formatAssessmentTime(assessment.createdAt) + '. Comparing smaller amounts does not replace this assessment or recalculate its historical risk.'));
}

/** Reused by the screen comparison and printable report. Values are server-calculated. */
// Reuse one semantic financial table for the screen and report so units and row order remain consistent.
export function createAlternativesTable(doc, response, {className = 'alternatives-table'} = {}) {
  validateAlternativesResponse(response);
  const table = element(doc, 'table', undefined, className);
  table.append(element(doc, 'caption', 'Original request versus smaller hypothetical amounts. USD values are rounded for display; changes use unrounded server values. pp means percentage points.'));
  const header = element(doc, 'thead'), heading = element(doc, 'tr');
  const labels = ['Amount · USD', 'EMI · USD / month', 'EMI change · USD / month', 'Combined burden', 'Burden change · pp', 'Total interest · USD', 'Total repaid · USD', 'Illustrative policy'];
  for (const label of labels) { const cell = element(doc, 'th', label); cell.setAttribute('scope', 'col'); heading.append(cell); }
  header.append(heading); table.append(header);
  const body = element(doc, 'tbody');
  for (const option of [response.baseline, ...response.alternatives]) {
    const row = element(doc, 'tr', undefined, option.option_id === 'original' ? 'original-row' : undefined);
    row.dataset.option = option.option_id;
    const first = element(doc, 'th'); first.setAttribute('scope', 'row');
    first.append(element(doc, 'span', option.label, 'alternatives-option-label'), element(doc, 'span', money(option.loan_amnt)));
    row.append(first);
    const values = [money(option.emi_usd), signedComparisonMoney(option.delta.emi_usd), percent(option.combined_burden_pct),
      signedComparisonPp(option.delta.combined_burden_pp), money(option.total_interest_usd), money(option.total_repaid_usd), option.eligibility.status];
    for (const [index, value] of values.entries()) {
      const cell = element(doc, 'td', value); cell.setAttribute('data-label', labels[index + 1]);
      cell.setAttribute('aria-label', labels[index + 1] + ': ' + value); row.append(cell);
    }
    body.append(row);
  }
  table.append(body); return table;
}

/** Describe only returned financial changes; no candidate risk is implied. */
export function describeAlternative(baseline, option) {
  return `Changing the requested amount from ${money(baseline.loan_amnt)} to ${money(option.loan_amnt)} changes the illustrative monthly repayment from ${money(baseline.emi_usd)} to ${money(option.emi_usd)}. Other stated financial assumptions remain unchanged. Less borrowing also provides less money; historical risk was not recalculated.`;
}

function optionNotes(doc, option) {
  const section = element(doc, 'section', undefined, 'alternatives-option-notes');
  const id = 'alternatives-notes-' + option.option_id;
  const heading = element(doc, 'h4', option.label); heading.id = id;
  section.setAttribute('aria-labelledby', id); section.append(heading);
  const changes = ['Loan amount change: ' + signedComparisonMoney(option.delta.loan_amnt_usd) + ' USD.',
    'Total interest change: ' + signedComparisonMoney(option.delta.total_interest_usd) + ' USD.',
    'Total repaid change: ' + signedComparisonMoney(option.delta.total_repaid_usd) + ' USD.'];
  section.append(list(doc, changes, 'alternatives-tradeoffs'));
  if (option.tradeoffs.length) section.append(list(doc, option.tradeoffs, 'alternatives-tradeoffs'));
  if (option.missing_fields.length) section.append(list(doc, option.missing_fields.map(field => 'Unavailable evidence: ' + featureLabel(field)), 'alternatives-tradeoffs'));
  if (option.support_warnings.length) section.append(list(doc, option.support_warnings, 'alternatives-tradeoffs'));
  section.append(list(doc, option.eligibility.checks.map(check => check.result + ' · ' + check.explanation), 'alternatives-tradeoffs'));
  return section;
}

/** Finance-only comparisons never display a manufactured alternative risk estimate. */
// Display the server-selected smaller amounts with explicit tradeoffs and no invented candidate prediction.
// In plain English: Explain returned smaller amounts, their payment tradeoffs and the fact that candidate risk was not computed.
export function renderAlternatives(doc, response, {assessment = null, checkedAt = Date.now()} = {}) {
  validateAlternativesResponse(response);
  const baseline = find(doc, 'alternatives-baseline');
  if (baseline) {
    baseline.replaceChildren(element(doc, 'p', 'ORIGINAL FINANCIAL COMPARISON', 'small-label'), element(doc, 'h3', 'The same original inputs.'));
    baseline.append(financialMetrics(doc, response.baseline), element(doc, 'p', 'The backend recalculated the original financial comparison with the same 36-month term and illustrative rate. The saved assessment and its original model result remain unchanged.'));
    if (response.baseline.loan_amount_supported !== true || response.baseline.support_warnings.length) {
      baseline.append(element(doc, 'p', 'The original inputs have support qualifications. Read the returned cautions before interpreting these financial comparisons.', 'alternatives-notice'));
      if (response.baseline.support_warnings.length) baseline.append(list(doc, response.baseline.support_warnings));
    }
  }
  const host = find(doc, 'alternatives-results'); if (!host) return;
  host.replaceChildren(element(doc, 'p', 'MEASURED FINANCIAL COMPARISONS', 'small-label'),
    element(doc, 'h3', response.no_valid_alternatives ? 'No valid smaller comparison.' : 'Smaller amounts, shared assumptions.'));
  host.append(element(doc, 'p', 'Declared minimum borrowing need: ' + money(response.minimum_financing_need_usd) + ' USD. Only the loan amount changes; other applicant inputs are retained.'));
  host.append(element(doc, 'p', 'Historical risk was not recalculated for these amounts. This is a financial comparison, not a lender offer, a promise of approval or evidence that changing an input causes a repayment outcome.', 'alternatives-notice'));
  if (response.comparison_status === 'INCOMPLETE') host.append(element(doc, 'p', 'Financial evidence is incomplete. Payment-only values may be available, while unknown combined burden and differences remain unavailable. Review the original evidence before interpreting an illustrative policy outcome.', 'alternatives-notice'));
  if (response.reasons.length) host.append(list(doc, response.reasons, 'alternatives-tradeoffs'));
  host.append(createAlternativesTable(doc, response));
  for (const option of response.alternatives) host.append(element(doc, 'p', describeAlternative(response.baseline, option)));
  for (const option of [response.baseline, ...response.alternatives]) host.append(optionNotes(doc, option));
  const context = element(doc, 'section', undefined, 'alternatives-context');
  const heading = element(doc, 'h4', 'Assumptions and limitations'); heading.id = 'alternatives-limits-heading';
  context.setAttribute('aria-labelledby', heading.id); context.append(heading, list(doc, response.assumptions), list(doc, response.limitations));
  context.append(element(doc, 'p', 'The assumed 12% nominal annual reducing-balance APR is not a lender quotation. The term remains 36 months, fees are excluded, and the 40% combined-burden guideline is illustrative. Smaller proceeds may leave a funding need unmet; no comparison is described as financially optimal.'));
  context.append(element(doc, 'p', 'Calculated ' + formatAssessmentTime(checkedAt) + (assessment ? ' for the original assessment.' : ' from the available fictional inputs.')));
  const report = element(doc, 'a', 'Open Decision Report', 'button button-secondary'); report.href = 'report.html'; context.append(report);
  host.append(context); host.hidden = false;
  const announcement = find(doc, 'alternatives-announcement');
  if (announcement) announcement.textContent = response.no_valid_alternatives
    ? 'No valid smaller comparison was returned. The original remains visible with the stated reasons.'
    : response.alternatives.length + ' smaller financial comparison' + (response.alternatives.length === 1 ? '' : 's') + ' ready. Historical risk was not recalculated.';
}

// Clearing removes the baseline, rows and announcement; no stale financial result remains in the DOM.
export function clearAlternatives(doc) {
  find(doc, 'alternatives-baseline')?.replaceChildren(); find(doc, 'alternatives-results')?.replaceChildren();
  const results = find(doc, 'alternatives-results'); if (results) results.hidden = true;
  const announcement = find(doc, 'alternatives-announcement'); if (announcement) announcement.textContent = '';
}
