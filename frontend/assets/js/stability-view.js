/**
 * Render the original/scenario comparison, units, warnings and honest zero-based charts.
 * Every displayed score comes from a validated API response; formatting never changes the underlying values.
 */
import {featureLabel} from './loan-contract.js';
import {validateAssessmentResponse} from './api-client.js';
import {formatAssessmentTime, formatMoney, formatProbabilityPercent} from './results-view.js';
import {baselineControls} from './stability-model.js';

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const percent = (value) => finite(value) ? value.toFixed(2) + '%' : 'Not available';
const riskValue = (assessment) => assessment.response.risk.status === 'AVAILABLE'
  ? formatProbabilityPercent(assessment.response.risk.predicted_chargeoff_probability) : 'Withheld';
const signedMoney = (value) => {
  if (!finite(value)) return 'Not comparable';
  if (value !== 0 && Math.abs(value) < 0.005) return (value < 0 ? '−' : '+') + '<$0.01';
  return (value < 0 ? '−' : value > 0 ? '+' : '') + formatMoney(Math.abs(value));
};
const signedPp = (value) => {
  if (!finite(value)) return 'Not comparable';
  if (value !== 0 && Math.abs(value) < 0.005) return (value < 0 ? '−' : '+') + '<0.01 pp';
  return (value < 0 ? '−' : value > 0 ? '+' : '') + Math.abs(value).toFixed(2) + ' pp';
};
const find = (doc, id) => doc.querySelector('#' + id);
function element(doc, tag, value, className) {
  const node = doc.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function list(doc, values, fallback) {
  const node = element(doc, 'ul', undefined, 'text-list');
  for (const value of values.length ? values : [fallback]) node.append(element(doc, 'li', value));
  return node;
}
function record(doc, label, value) {
  const row = element(doc, 'div');
  row.append(element(doc, 'dt', label), element(doc, 'dd', value));
  return row;
}
function section(doc, key, title, className = 'lab-panel') {
  const node = element(doc, 'section', undefined, className);
  const heading = element(doc, 'h3', title); heading.id = 'lab-' + key + '-heading';
  node.setAttribute('aria-labelledby', heading.id); node.append(heading);
  return node;
}
function inputValue(field, value) {
  if (value === null || value === undefined) return 'Unknown / not supplied';
  if (['loan_amnt', 'annual_inc', 'existing_monthly_debt_usd'].includes(field)) return formatMoney(value);
  if (['dti', 'revol_util'].includes(field)) return percent(value);
  return String(value).replaceAll('_', ' ');
}
function inputDelta(item) {
  const value = finite(item.baseline) && finite(item.scenario) ? item.scenario - item.baseline : null;
  if (item.field === 'annual_inc') return signedMoney(value) + (finite(value) ? ' USD / year' : '');
  if (item.field === 'loan_amnt') return signedMoney(value) + (finite(value) ? ' USD' : '');
  if (item.field === 'dti') return signedPp(value);
  return null;
}
// Put missing or unsupported original evidence before the metrics so a reviewer sees why scoring may be withheld.
function baselineEvidenceNotice(doc, baseline) {
  const response = baseline.response;
  const withheld = response.risk.status === 'WITHHELD';
  if (!withheld && !response.support.warnings.length && response.support.in_distribution !== false) return null;
  const notice = element(doc, 'section', undefined, 'notice lab-baseline-evidence');
  const heading = element(doc, 'h3', 'Original assessment needs review'); heading.id = 'lab-original-evidence-heading';
  notice.setAttribute('aria-labelledby', heading.id); notice.append(heading);
  notice.append(element(doc, 'p', withheld
    ? 'The historical prediction is withheld. Review the original evidence before interpreting a comparison.'
    : 'The original assessment has observed-support cautions. Review them before interpreting a comparison.'));
  const missing = response.evidence.missing_fields.map((field) => 'Missing evidence: ' + featureLabel(field));
  const warnings = [...response.support.warnings];
  if (response.support.in_distribution === false && !warnings.length) warnings.push('The backend reports that the original inputs are outside observed model support.');
  if (missing.length || warnings.length) notice.append(list(doc, [...missing, ...warnings]));
  if (withheld && !missing.length) notice.append(element(doc, 'p', 'The backend withheld this score for missing or unsupported evidence; no probability is assumed.'));
  const edit = element(doc, 'a', 'Edit original assessment', 'button button-small button-secondary');
  const field = response.evidence.missing_fields[0];
  edit.href = 'assessment.html' + (field && /^[a-z_0-9]+$/.test(field) ? '#' + field : '');
  notice.append(edit); return notice;
}

/** The original workflow response stays separate from every hypothetical response. */
export function renderBaseline(doc, baseline) {
  validateAssessmentResponse(baseline.response);
  const host = find(doc, 'baseline-summary'); if (!host) return;
  host.replaceChildren();
  const top = element(doc, 'div', undefined, 'lab-baseline-top');
  const copy = element(doc, 'div');
  copy.append(element(doc, 'p', '01 / YOUR ORIGINAL ASSESSMENT', 'small-label'), element(doc, 'h2', 'The starting point.'));
  top.append(copy, element(doc, 'span', baseline.isDemo ? 'Fictional demo baseline' : 'Fictional manual baseline · volatile', 'label-tag'));
  host.append(top, element(doc, 'p', 'This verified assessment is preserved. Comparing a scenario does not replace the original.', 'lab-intro'));
  const metrics = element(doc, 'dl', undefined, 'lab-baseline-metrics');
  metrics.append(record(doc, 'Historical charge-off probability', riskValue(baseline)),
    record(doc, 'Illustrative EMI · USD / month', formatMoney(baseline.response.affordability.emi_usd)),
    record(doc, 'Combined debt burden', percent(baseline.response.affordability.combined_burden_pct)),
    record(doc, 'Illustrative eligibility', baseline.response.eligibility.status));
  host.append(metrics);
  const notice = baselineEvidenceNotice(doc, baseline); if (notice) host.append(notice);
  const inputs = element(doc, 'dl', undefined, 'lab-baseline-inputs');
  const dti = baselineControls(baseline).dti;
  inputs.append(record(doc, 'Loan amount · USD', formatMoney(baseline.request.loan_amnt)),
    record(doc, 'Annual income · USD / year', formatMoney(baseline.request.annual_inc)),
    record(doc, 'Existing monthly debt · USD / month', formatMoney(baseline.response.affordability.existing_monthly_debt_usd)),
    record(doc, 'Existing-obligation DTI', dti === '' ? 'Not available' : percent(Number(dti))));
  host.append(inputs, element(doc, 'p', baseline.request.dti === null || baseline.request.dti === undefined
    ? 'DTI shown above is a display-only accounting ratio from backend-returned debt and supplied income. FastAPI derives the actual model input.'
    : 'The supplied model DTI is preserved, including the API’s accepted debt-consistency tolerance.', 'lab-small-note'));
  const source = element(doc, 'p', undefined, 'lab-source-line');
  source.append(element(doc, 'span', 'Assessed ' + formatAssessmentTime(baseline.createdAt)),
    element(doc, 'span', 'Model ' + (baseline.response.risk.model_version || 'Unavailable'), 'mono-value'));
  host.append(source);
}

function comparisonTable(doc, baseline, scenario, model) {
  const table = element(doc, 'table', undefined, 'lab-comparison-table');
  table.append(element(doc, 'caption', 'Original assessment versus one hypothetical scenario. Changes use unrounded API values; display values are rounded.'));
  const head = element(doc, 'thead'), headings = element(doc, 'tr');
  for (const label of ['Measure', 'Original', 'Hypothetical', 'Change']) {
    const cell = element(doc, 'th', label); cell.setAttribute('scope', 'col'); headings.append(cell);
  }
  head.append(headings); table.append(head);
  const body = element(doc, 'tbody');
  const a = baseline.response, b = scenario.response;
  const rows = [
    ['Historical charge-off probability', riskValue(baseline), riskValue(scenario), signedPp(model.riskDeltaPp)],
    ['Illustrative EMI · USD / month', formatMoney(a.affordability.emi_usd), formatMoney(b.affordability.emi_usd), signedMoney(model.emiDeltaUsd) + (finite(model.emiDeltaUsd) ? ' / month' : '')],
    ['Combined debt burden', percent(a.affordability.combined_burden_pct), percent(b.affordability.combined_burden_pct), signedPp(model.burdenDeltaPp)],
    ['Existing debt · USD / month', formatMoney(a.affordability.existing_monthly_debt_usd), formatMoney(b.affordability.existing_monthly_debt_usd), signedMoney(model.debtDeltaUsd) + (finite(model.debtDeltaUsd) ? ' / month' : '')],
    ['Illustrative eligibility', a.eligibility.status, b.eligibility.status, model.policyChanged ? 'Status changed' : 'Unchanged'],
  ];
  for (const [label, original, hypothetical, change] of rows) {
    const row = element(doc, 'tr'); const heading = element(doc, 'th', label); heading.setAttribute('scope', 'row'); row.append(heading);
    for (const [index, value] of [original, hypothetical, change].entries()) {
      const cell = element(doc, 'td', value); const column = ['Original', 'Hypothetical', 'Change'][index];
      cell.setAttribute('data-label', column); cell.setAttribute('aria-label', column + ': ' + value); row.append(cell);
    }
    body.append(row);
  }
  table.append(body); return table;
}

// Start bars at zero and retain text values; a tiny measured risk change must not look like a large effect.
function chart(doc, key, title, values, maximum) {
  const node = element(doc, 'div', undefined, 'lab-chart'); node.dataset.chart = key;
  // The semantic table carries the same exact values for assistive technology.
  node.setAttribute('aria-hidden', 'true');
  node.append(element(doc, 'h4', title));
  const scale = element(doc, 'p', '0% — ' + maximum.toFixed(0) + '% · zero-based scale', 'lab-chart-scale'); node.append(scale);
  for (const [index, value] of values.entries()) {
    const row = element(doc, 'div', undefined, 'lab-chart-row');
    row.append(element(doc, 'span', index === 0 ? 'Original' : 'Hypothetical', 'lab-chart-label'));
    if (finite(value)) {
      const track = element(doc, 'div', undefined, 'lab-chart-track');
      const bar = element(doc, 'span', undefined, index === 0 ? 'lab-chart-bar' : 'lab-chart-bar lab-chart-bar-scenario');
      bar.style.width = Math.min(100, Math.max(0, value / maximum * 100)) + '%';
      bar.dataset.value = String(value); track.append(bar);
      row.append(track, element(doc, 'span', percent(value), 'lab-chart-value'));
    } else row.append(element(doc, 'span', 'Not available — no bar', 'lab-chart-unavailable'));
    node.append(row);
  }
  return node;
}
function evidencePanel(doc, key, title, assessment) {
  const response = assessment.response, node = section(doc, key, title);
  node.append(element(doc, 'p', 'Model risk: ' + (response.risk.status === 'AVAILABLE' ? 'Available' : 'Withheld'), 'lab-evidence-state'),
    element(doc, 'h4', 'Missing evidence'), list(doc, response.evidence.missing_fields.map(featureLabel), 'No required evidence is missing.'),
    element(doc, 'h4', 'Preprocessing notes'), list(doc, response.evidence.warnings, 'No missing-value adjustments were needed.'),
    element(doc, 'h4', 'Observed-support warnings'), list(doc, response.support.warnings, 'No observed-support warnings returned. This does not establish real-world applicability.'),
    element(doc, 'h4', 'Illustrative policy checks'), list(doc, response.eligibility.checks.map((item) => item.result + ' · ' + item.explanation), 'No policy checks returned.'));
  if (response.risk.status === 'WITHHELD') node.append(element(doc, 'p', 'No model probability or risk change is inferred from missing or unsupported evidence.', 'lab-small-note'));
  return node;
}
function scenarioEvidenceNotice(doc, scenario) {
  const response = scenario.response;
  const withheld = response.risk.status === 'WITHHELD';
  if (!withheld && !response.support.warnings.length && response.support.in_distribution !== false) return null;
  const notice = element(doc, 'section', undefined, 'notice lab-baseline-evidence');
  const heading = element(doc, 'h3', 'Hypothetical result needs review'); heading.id = 'lab-scenario-caution-heading';
  notice.setAttribute('aria-labelledby', heading.id); notice.append(heading);
  notice.append(element(doc, 'p', withheld
    ? 'The hypothetical prediction is withheld. No model probability or risk change is assumed.'
    : 'The hypothetical result has observed-support cautions. Read them before interpreting the estimates below.'));
  const findings = [...response.evidence.missing_fields.map((field) => 'Missing evidence: ' + featureLabel(field)), ...response.support.warnings];
  if (response.support.in_distribution === false && !response.support.warnings.length) findings.push('The backend reports that the hypothetical inputs are outside observed model support.');
  if (findings.length) notice.append(list(doc, findings));
  return notice;
}

/** Only validated API responses and deterministic comparison arithmetic reach this view. */
// Show measured differences and accounting assumptions without claiming that the input change causes an outcome.
// In plain English: Show the genuine paired results and measured differences without inventing outcomes.
export function renderComparison(doc, baseline, scenario, model) {
  validateAssessmentResponse(baseline.response); validateAssessmentResponse(scenario.response);
  const host = find(doc, 'comparison-body'); if (!host) return;
  host.replaceChildren();
  const top = element(doc, 'div', undefined, 'lab-comparison-top');
  const copy = element(doc, 'div');
  copy.append(element(doc, 'p', '03 / MEASURED MODEL SENSITIVITY', 'small-label'), element(doc, 'h2', 'What changed. What did not.'));
  top.append(copy, element(doc, 'span', 'Actual FastAPI response', 'label-tag'));
  host.append(top);
  const caution = scenarioEvidenceNotice(doc, scenario); if (caution) host.append(caution);
  host.append(comparisonTable(doc, baseline, scenario, model));
  const charts = element(doc, 'div', undefined, 'lab-chart-grid');
  const a = baseline.response, b = scenario.response;
  const risks = [a, b].map((response) => response.risk.status === 'AVAILABLE' ? response.risk.predicted_chargeoff_probability * 100 : null);
  const burdens = [a.affordability.combined_burden_pct, b.affordability.combined_burden_pct];
  const burdenMaximum = Math.max(100, Math.ceil(Math.max(...burdens.filter(finite), 0) / 25) * 25);
  charts.append(chart(doc, 'risk', 'Historical charge-off probability', risks, 100),
    chart(doc, 'burden', 'Combined debt burden', burdens, burdenMaximum));
  host.append(charts, element(doc, 'p', 'Bars start at zero. These are individual model estimates and illustrative finance calculations, not causal effects, confidence intervals or guarantees.', 'lab-small-note'));
  const changes = section(doc, 'changed-inputs', 'The inputs behind this comparison.');
  const changed = element(doc, 'dl', undefined, 'lab-change-list');
  for (const item of model.changedFeatures) {
    const row = record(doc, item.label || featureLabel(item.field), inputValue(item.field, item.baseline) + ' → ' + inputValue(item.field, item.scenario));
    const delta = inputDelta(item);
    if (delta !== null) row.querySelector('dd').append(element(doc, 'span', 'Change: ' + delta, 'lab-input-delta'));
    row.dataset.field = item.field; changed.append(row);
  }
  changes.append(changed);
  if (!model.changedFeatures.length) changes.append(element(doc, 'p', 'No model inputs changed. This is a fresh API comparison of the original request.'));
  if (model.dtiSources) changes.append(element(doc, 'p', 'DTI provenance — Original: ' + model.dtiSources.baseline + '. Hypothetical: ' + model.dtiSources.scenario + '.', 'lab-small-note'));
  changes.append(element(doc, 'h4', 'Accounting assumptions'), list(doc, model.assumptions, 'Original financial inputs were retained.'));
  const constants = element(doc, 'details', undefined, 'context-details lab-constants');
  constants.append(element(doc, 'summary', 'Features held constant (' + model.unchangedFeatures.length + ')'));
  const unchanged = element(doc, 'dl', undefined, 'lab-change-list');
  for (const item of model.unchangedFeatures) unchanged.append(record(doc, item.label || featureLabel(item.field), inputValue(item.field, item.value)));
  constants.append(unchanged, element(doc, 'p', 'Term: 36 months. Nominal annual APR: 12%, monthly reducing balance, fees excluded. Neither changes in this lab.', 'lab-small-note'));
  changes.append(constants); host.append(changes);
  const evidence = element(doc, 'div', undefined, 'lab-evidence-grid');
  evidence.append(evidencePanel(doc, 'baseline-evidence', 'Original evidence and policy', baseline),
    evidencePanel(doc, 'scenario-evidence', 'Hypothetical evidence and policy', scenario)); host.append(evidence);
  const provenance = section(doc, 'comparison-record', 'Traceable to the same model.');
  const records = element(doc, 'dl', undefined, 'lab-provenance-grid');
  records.append(record(doc, 'Original assessment', a.assessment_id), record(doc, 'Original assessed at', formatAssessmentTime(baseline.createdAt)),
    record(doc, 'Hypothetical assessment', b.assessment_id), record(doc, 'Hypothetical assessed at', formatAssessmentTime(scenario.createdAt)),
    record(doc, 'Model version', b.risk.model_version || 'Unavailable'), record(doc, 'Policy version', b.eligibility.policy_version));
  provenance.append(records); host.append(provenance);
  const limitations = section(doc, 'comparison-limits', 'Sensitivity is not causality.', 'lab-panel lab-limitations');
  limitations.append(element(doc, 'p', 'Changing an input shows how this historical model and illustrative policy respond. It does not establish that changing real finances causes a particular repayment outcome or earns lender approval.'),
    list(doc, [...new Set([...a.limitations, ...b.limitations])], 'US historical funded, resolved 36-month loans only.'),
    element(doc, 'p', 'Hypothetical controls reset to the original baseline on refresh. When supported, a completed comparison is retained for up to 15 minutes in volatile report memory; it is not written to durable browser storage.', 'lab-small-note'));
  host.append(limitations);
  const announcement = find(doc, 'comparison-announcement');
  if (announcement) announcement.textContent = 'Scenario compared. Historical risk change: ' + signedPp(model.riskDeltaPp) + '. Combined debt burden change: ' + signedPp(model.burdenDeltaPp) + '. Review evidence and limitations.';
}

// Remove both the previous numbers and their live announcement when a comparison becomes stale.
export function clearComparison(doc) {
  find(doc, 'comparison-body')?.replaceChildren();
  const content = find(doc, 'comparison-content'); if (content) content.hidden = true;
  const announcement = find(doc, 'comparison-announcement'); if (announcement) announcement.textContent = '';
}
