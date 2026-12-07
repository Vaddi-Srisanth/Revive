/**
 * Render a validated decision report using inert DOM text, semantic headings and financial tables.
 * This file explains recorded outputs; it performs no fresh inference and does not certify a lending decision.
 */
import {MODEL_FEATURES, featureLabel} from './loan-contract.js';
import {assessmentView, explainAssessment, formatMoney, formatProbabilityPercent} from './results-view.js';
import {validateReportSnapshot} from './report-state.js';
import {createAlternativesTable, describeAlternative, signedComparisonMoney, signedComparisonPp} from './alternatives-view.js';

const finite = value => typeof value === 'number' && Number.isFinite(value);
const money = value => finite(value) ? formatMoney(value) : 'Not available';
const percent = value => finite(value) ? value.toFixed(2) + '%' : 'Not available';
const risk = response => response.risk.status === 'AVAILABLE' ? formatProbabilityPercent(response.risk.predicted_chargeoff_probability) : 'WITHHELD';
const outputLabels = {HISTORICAL_RISK: 'Historical model risk', EMI: 'Illustrative EMI', COMBINED_BURDEN: 'Combined debt burden', ILLUSTRATIVE_ELIGIBILITY: 'Illustrative eligibility'};
const effectLabels = {WITHHELD: 'withheld', UNAVAILABLE: 'unavailable', REVIEW: 'review needed', CAVEAT: 'caveat applies'};
const sourceLabels = {'evidence-completeness': 'Evidence completeness rule', 'model-support': 'Model support check', 'affordability-policy': 'Illustrative affordability policy'};
const states = {MISSING: 'Not available', STALE: 'Stale · excluded', UNAVAILABLE: 'Unavailable'};
const find = (doc, id) => doc.querySelector('#' + id);
// All report text is inert DOM text, so applicant/API strings cannot become executable HTML.
function element(doc, tag, value, className) {
  const node = doc.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function record(doc, label, value) {
  const node = element(doc, 'div'); node.append(element(doc, 'dt', label), element(doc, 'dd', value)); return node;
}
function list(doc, values, fallback) {
  const node = element(doc, 'ul', undefined, 'text-list');
  for (const value of values.length ? values : fallback ? [fallback] : []) node.append(element(doc, 'li', value));
  return node;
}
function section(doc, id, title) {
  const node = element(doc, 'section', undefined, 'report-section'), heading = element(doc, 'h3', title);
  heading.id = 'report-' + id + '-heading'; node.setAttribute('aria-labelledby', heading.id); node.dataset.section = id; node.append(heading); return node;
}
function utc(value) {
  const date = new Date(value); return Number.isFinite(date.getTime()) ? date.toISOString().replace('T', ' ').replace('Z', ' UTC') : 'Not available';
}
function inputValue(field, value, response) {
  if (value === null || value === undefined) {
    if (field === 'existing_monthly_debt_usd' && finite(response.affordability.existing_monthly_debt_usd)) return 'Not supplied; backend-derived debt: ' + money(response.affordability.existing_monthly_debt_usd) + ' USD / month';
    return 'Unknown / not supplied';
  }
  if (field === 'loan_amnt') return money(value) + ' USD';
  if (field === 'annual_inc') return money(value) + ' USD / year';
  if (field === 'existing_monthly_debt_usd') return money(value) + ' USD / month';
  if (field === 'dti' || field === 'revol_util') return percent(value);
  return String(value).replaceAll('_', ' ');
}
// Missing or stale sections get an explanation and recovery link instead of fabricated content.
function unavailable(doc, node, entry, href, action) {
  if (entry.status === 'AVAILABLE') return false;
  node.append(element(doc, 'span', states[entry.status] || 'Unavailable', 'report-state-label'),
    element(doc, 'p', entry.reason || 'No current result for this section is available. No values have been assumed.', 'report-section-note'));
  const link = element(doc, 'a', action, 'report-section-link'); link.href = href; node.append(link); return true;
}
function renderHeader(doc, host, snapshot) {
  const a = snapshot.assessment, response = a.response;
  const header = element(doc, 'header', undefined, 'report-header');
  header.append(element(doc, 'p', 'REVIVE / FICTIONAL EDUCATIONAL REVIEW', 'report-kicker'),
    element(doc, 'h2', 'REVIVE demonstration assessment', 'report-title'),
    element(doc, 'p', 'Not a credit approval letter. This record combines an actual historical-model assessment with illustrative policy and financial calculations. It is not a lender offer or a guarantee of repayment.', 'report-disclaimer'));
  const recordList = element(doc, 'dl', undefined, 'report-provenance');
  recordList.append(record(doc, 'Original assessment date / time', utc(a.createdAt)), record(doc, 'Report prepared', utc(snapshot.generatedAt)),
    record(doc, 'Assessment reference', response.assessment_id), record(doc, 'Historical model identification', response.risk.model_version || 'Unavailable'),
    record(doc, 'Illustrative policy version', response.eligibility.policy_version), record(doc, 'Input mode', a.isDemo ? 'Fictional demo applicant' : 'Manually entered fictional inputs · volatile'));
  header.append(recordList);
  if (snapshot.backend.status === 'UNAVAILABLE') header.append(element(doc, 'p', snapshot.backend.message || 'The local backend is unavailable. These are previously verified results from the recorded original assessment; no fresh prediction is claimed.', 'report-disclaimer'));
  host.append(header);
}
// Keep the original inputs, historical risk, illustrative eligibility and payment calculations visibly distinct.
function renderOriginal(doc, host, snapshot) {
  const a = snapshot.assessment, response = a.response, view = assessmentView(response);
  const explanation = explainAssessment(a);
  const requested = section(doc, 'inputs', '01 / Original submitted details');
  const fields = element(doc, 'dl', undefined, 'report-inputs');
  for (const field of [...MODEL_FEATURES, 'existing_monthly_debt_usd']) fields.append(record(doc, featureLabel(field), inputValue(field, a.request[field], response)));
  fields.append(record(doc, 'Loan term', String(a.request.term_months) + ' months')); requested.append(fields);
  requested.append(element(doc, 'p', 'These are the original submitted inputs. Unknown facts remain unknown; any backend-derived financial source is identified rather than guessed. Listed historical loan amounts may reflect lender adjustment.')); host.append(requested);
  const model = section(doc, 'risk', '02 / Historical charge-off risk');
  const metrics = element(doc, 'dl', undefined, 'report-metrics'); metrics.append(record(doc, 'Historical P(Charged Off)', risk(response)));
  model.append(metrics, element(doc, 'p', view.riskDescription), list(doc, view.reasons, response.risk.status === 'WITHHELD' ? 'No model probability is available for this assessment.' : 'Actual result from the recorded model version.'));
  host.append(model);
  const policy = section(doc, 'policy', '03 / Illustrative eligibility');
  policy.append(element(doc, 'span', response.eligibility.status, 'report-state-label'), list(doc, response.eligibility.checks.map(check => check.result + ' · ' + check.explanation), 'No policy checks were returned.'),
    element(doc, 'p', view.action[0] + ' — ' + view.action[1]), element(doc, 'p', 'PASS means the demonstration checks passed; REVIEW means further review is needed. Neither is actual lender approval.'));
  host.append(policy);
  const finance = section(doc, 'finance', '04 / Monthly affordability');
  const amounts = element(doc, 'dl', undefined, 'report-metrics');
  amounts.append(record(doc, 'Illustrative EMI · USD / month', money(response.affordability.emi_usd)),
    record(doc, 'Existing qualifying debt · USD / month', money(response.affordability.existing_monthly_debt_usd)), record(doc, 'Combined debt burden', percent(response.affordability.combined_burden_pct)));
  finance.append(amounts, list(doc, response.affordability.assumptions), element(doc, 'p', '36 months. Assumed 12% nominal annual APR, monthly reducing balance, fees excluded. This rate is not a lender quotation. Combined burden adds existing obligations and the proposed EMI; model DTI excludes the proposed EMI. The 40% burden guideline is illustrative.'));
  finance.append(element(doc, 'p', explanation.finance), element(doc, 'p', explanation.policy), element(doc, 'p', explanation.evidence));
  host.append(finance);
}
function renderEvidenceSection(doc, host, snapshot) {
  const node = section(doc, 'evidence', '05 / Evidence and unresolved findings'), a = snapshot.assessment.response;
  node.append(element(doc, 'h4', 'Evidence in the original assessment'), list(doc, a.evidence.missing_fields.map(featureLabel), 'No required input was missing in the original assessment.'),
    list(doc, [...a.evidence.warnings, ...a.support.warnings], 'No preprocessing or observed-support warning was returned. This does not establish present-day applicability.'));
  const entry = snapshot.sections.evidence;
  node.append(element(doc, 'h4', 'Evidence Priority review'));
  if (!unavailable(doc, node, entry, 'explore.html#evidence-content', 'Review Evidence Priority')) {
    const data = entry.data;
    node.append(element(doc, 'p', 'Required evidence present: ' + data.required_evidence_present + ' / ' + data.required_evidence_total + '. Presence is not authenticity, accuracy or support. Checked ' + utc(entry.createdAt) + '.'),
      element(doc, 'p', 'Rule-based decision impact · ' + data.evidence_policy_version + '. Evidence readiness is ' + (data.risk_evidence_status === 'READY' ? 'ready for model scoring; no new prediction was run.' : 'withheld; no probability is inferred.')));
    const findings = element(doc, 'ol', undefined, 'report-evidence-list');
    for (const item of data.items) {
      const finding = element(doc, 'li');
      finding.append(element(doc, 'h4', item.evidence_name + ' · ' + item.priority.toLowerCase()), element(doc, 'p', item.issue), element(doc, 'p', 'Reason: ' + item.reason),
        list(doc, item.affected_outputs.map(effect => outputLabels[effect.output] + ' · ' + effectLabels[effect.effect])),
        element(doc, 'p', 'Next action: ' + item.next_action), element(doc, 'p', 'Source: ' + sourceLabels[item.source])); findings.append(finding);
    }
    node.append(findings);
    if (!data.items.length) node.append(element(doc, 'p', 'No unresolved evidence or support finding was returned by the completed evidence review. This is not an approval recommendation.'));
  }
  host.append(node);
}
// Include a completed genuine sensitivity comparison only when its section passed source/expiry validation.
function renderStabilitySection(doc, host, snapshot) {
  const node = section(doc, 'stability', '06 / Decision Stability observations'), entry = snapshot.sections.stability;
  if (!unavailable(doc, node, entry, 'stability.html', 'Open Decision Stability')) {
    const data = entry.data, before = snapshot.assessment.response, after = data.response, comparison = data.comparison;
    node.append(element(doc, 'p', 'One genuine hypothetical model comparison, completed ' + utc(entry.createdAt) + '. These differences are model sensitivity, not causal effects, confidence intervals or guaranteed improvements.'));
    const table = element(doc, 'table', undefined, 'report-table');
    table.append(element(doc, 'caption', 'Original versus completed hypothetical result. Changes use unrounded response values. pp means percentage points.'));
    const head = element(doc, 'thead'), titles = element(doc, 'tr');
    for (const label of ['Measure', 'Original', 'Hypothetical', 'Change']) { const cell = element(doc, 'th', label); cell.setAttribute('scope', 'col'); titles.append(cell); }
    head.append(titles); table.append(head);
    const body = element(doc, 'tbody');
    const rows = [
      ['Historical charge-off probability', risk(before), risk(after), signedComparisonPp(comparison.riskDeltaPp)],
      ['Illustrative EMI · USD / month', money(before.affordability.emi_usd), money(after.affordability.emi_usd), signedComparisonMoney(comparison.emiDeltaUsd)],
      ['Combined debt burden', percent(before.affordability.combined_burden_pct), percent(after.affordability.combined_burden_pct), signedComparisonPp(comparison.burdenDeltaPp)],
      ['Existing debt · USD / month', money(before.affordability.existing_monthly_debt_usd), money(after.affordability.existing_monthly_debt_usd), signedComparisonMoney(comparison.debtDeltaUsd)],
      ['Illustrative eligibility', before.eligibility.status, after.eligibility.status, comparison.policyChanged ? 'Status changed' : 'Unchanged'],
    ];
    for (const [label, ...values] of rows) {
      const row = element(doc, 'tr'), heading = element(doc, 'th', label); heading.setAttribute('scope', 'row'); row.append(heading);
      for (const [index, value] of values.entries()) { const cell = element(doc, 'td', value); cell.setAttribute('data-label', ['Original', 'Hypothetical', 'Change'][index]); cell.setAttribute('aria-label', ['Original', 'Hypothetical', 'Change'][index] + ': ' + value); row.append(cell); }
      body.append(row);
    }
    table.append(body); node.append(table, element(doc, 'h4', 'Changed inputs'));
    const changes = comparison.changedFeatures.map(item => (item.label || featureLabel(item.field)) + ': ' + inputValue(item.field, item.baseline, before) + ' → ' + inputValue(item.field, item.scenario, after));
    node.append(list(doc, changes, 'No model inputs changed in this completed comparison.'), list(doc, comparison.assumptions),
      element(doc, 'p', 'The other model features remain as recorded in the original assessment. The term and illustrative interest-rate assumptions stay fixed.'));
  }
  host.append(node);
}
// Candidate historical risk stays not computed; these are genuine finance-only comparisons.
function renderAlternativesSection(doc, host, snapshot) {
  const node = section(doc, 'alternatives', '07 / Responsible financial comparisons'), entry = snapshot.sections.alternatives;
  if (!unavailable(doc, node, entry, 'explore.html#responsible-alternatives', 'Compare smaller loan amounts')) {
    const data = entry.data;
    node.append(element(doc, 'p', 'Declared minimum borrowing need: ' + money(data.minimum_financing_need_usd) + ' USD. Completed ' + utc(entry.createdAt) + '. Only supported smaller amounts at or above the stated need are compared.'),
      element(doc, 'p', 'Historical risk was not recalculated for these financial comparisons. They are not lender offers, recommendations of financial optimality or promises of approval.', 'report-section-note'));
    if (data.comparison_status === 'INCOMPLETE') node.append(element(doc, 'p', 'Financial evidence is incomplete. Available payment calculations do not imply that combined burden or an actual approval is known.', 'report-section-note'));
    if (data.reasons.length) node.append(list(doc, data.reasons));
    node.append(createAlternativesTable(doc, data, {className: 'report-table'}));
    for (const option of data.alternatives) node.append(element(doc, 'p', describeAlternative(data.baseline, option)));
    for (const option of [data.baseline, ...data.alternatives]) {
      node.append(element(doc, 'h4', option.label), list(doc, [...option.tradeoffs, ...option.support_warnings, ...option.eligibility.checks.map(check => check.result + ' · ' + check.explanation)]));
    }
    node.append(list(doc, data.assumptions));
  }
  host.append(node);
}

/** A report is a validated snapshot of actual results, never a fresh prediction. */
// Render a read-only snapshot and preserve historical limitations in the printable document.
// In plain English: Render only validated recorded report sections; missing or stale sections stay explicitly unavailable.
export function renderReport(doc, snapshot) {
  validateReportSnapshot(snapshot);
  const host = find(doc, 'report-document'); if (!host) return;
  host.replaceChildren(); renderHeader(doc, host, snapshot); renderOriginal(doc, host, snapshot);
  renderEvidenceSection(doc, host, snapshot); renderStabilitySection(doc, host, snapshot); renderAlternativesSection(doc, host, snapshot);
  const limits = section(doc, 'limits', '08 / Assumptions and research limitations');
  const availableLimits = ['evidence', 'alternatives'].flatMap(key => snapshot.sections[key].status === 'AVAILABLE' ? snapshot.sections[key].data.limitations : []);
  limits.append(list(doc, [...new Set([...snapshot.assessment.response.limitations, ...availableLimits])]),
    element(doc, 'p', 'The model concerns historical US funded, resolved 36-month loans issued in 2011–2014. Its observed associations are not causal effects and do not establish validity for present-day, rejected or Indian applicants. No new training, calibration, causal study or audit certification is implied by this report.'));
  host.append(limits, element(doc, 'p', 'REVIVE fictional educational demonstration. Not a credit approval letter, an authenticated bureau record or a lender quotation.', 'report-footer-note'));
  const announcement = find(doc, 'report-announcement');
  if (announcement) announcement.textContent = 'Decision report ready from the actual original assessment. Missing or stale analysis sections are labeled; this is not lender approval.';
}

export function clearReport(doc) {
  find(doc, 'report-document')?.replaceChildren(); const content = find(doc, 'report-content'); if (content) content.hidden = true;
  const announcement = find(doc, 'report-announcement'); if (announcement) announcement.textContent = '';
}
