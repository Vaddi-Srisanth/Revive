/**
 * Loan Assessment controller: collect form values, validate them, call FastAPI and display its genuine result.
 * Editing cancels the old request. Manual financial details are kept only in volatile browser memory.
 */
import {assessApplication} from './api-client.js';
import {MODEL_FEATURES, featureLabel, serializeApplication} from './loan-contract.js';
import {createWorkspace} from './workspace.js';
import {initNavigation} from './navigation.js';
import {renderInlineAssessment} from './results-view.js';
import {byId, text, show, metadataStatus, readReadiness, demoDraft, workspaceLabel, readableError} from './ui-components.js';
let controller = null, pageActive = true;
const demoIntent = location.hash === '#fictional-demo';
if (demoIntent) history.replaceState(null, '', location.pathname + location.search);
const workspace = await createWorkspace();
window.addEventListener('pagehide', () => { pageActive = false; controller?.abort(); workspace.close(); });
const form = byId('assessment-form');
const fields = [...MODEL_FEATURES, 'existing_monthly_debt_usd', 'term_months'];
let isDemo = false, formRevision = 0, expectedModelVersion = null, metadataGeneration = 0;
const submitButton = byId('submit-assessment');
const submitLabel = [...submitButton.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
const idleLabel = submitLabel?.textContent || 'Run assessment ';
form.noValidate = true;
function submitting(busy) {
  submitButton.disabled = busy;
  if (submitLabel) submitLabel.textContent = busy ? 'Assessing… ' : idleLabel;
  if (busy) form.setAttribute('aria-busy', 'true'); else form.removeAttribute('aria-busy');
}
function values() { return Object.fromEntries(fields.map((field) => [field, form.elements.namedItem(field)?.value ?? ''])); }
function feedback(message = '', state = 'error') {
  text('form-feedback', message); show('form-feedback', Boolean(message));
  byId('form-feedback').dataset.state = state;
}
function clearErrors() {
  byId('form-errors').replaceChildren(); show('form-errors', false);
  for (const field of fields) { byId(field)?.removeAttribute('aria-invalid'); text(`error-${field}`, ''); }
}
// Link each field error to its control and focus the summary so keyboard and screen-reader users can recover.
function errors(items) {
  clearErrors();
  const summary = byId('form-errors'); const title = document.createElement('p');
  title.textContent = 'Check the following inputs:'; summary.append(title);
  const ul = document.createElement('ul'); summary.append(ul);
  for (const [field, message] of Object.entries(items)) {
    const li = document.createElement('li'); const input = byId(field);
    if (input) {
      input.setAttribute('aria-invalid', 'true'); text(`error-${field}`, message);
      const a = document.createElement('a'); a.href = `#${field}`; a.textContent = `${featureLabel(field)}: ${message}`;
      a.addEventListener('click', (event) => { event.preventDefault(); input.focus(); }); li.append(a);
    } else li.textContent = message;
    ul.append(li);
  }
  show('form-errors'); summary.tabIndex = -1; summary.focus();
}
// Enable the selected existing-obligation source and ignore hidden stale values during serialization.
// In plain English: Choose the evidence source. Automatic mode previews existing DTI from annual income and monthly debt while backend derivation stays authoritative.
function debtMode() {
  const mode = byId('debt-mode').value;
  show('debt-field', mode !== 'dti'); show('dti-field');
  byId('existing_monthly_debt_usd').disabled = mode === 'dti';
  const dti = byId('dti');
  dti.disabled = false; dti.readOnly = mode === 'debt';
  if (mode === 'debt') {
    // Display only: submit monthly debt and let FastAPI derive the full-precision model DTI.
    const incomeText = byId('annual_inc').value.trim();
    const debtText = byId('existing_monthly_debt_usd').value.trim();
    const income = Number(incomeText), debt = Number(debtText);
    const ratio = (debt / income) * 1200;
    dti.value = incomeText && debtText && income > 0 && debt >= 0 && Number.isFinite(income) && Number.isFinite(debt) && Number.isFinite(ratio)
      ? String(Number(ratio.toFixed(4))) : '';
  }
  text('help-dti', mode === 'debt'
    ? 'Existing qualifying debt payments as a share of monthly income. Calculated automatically: monthly debt ÷ (annual income ÷ 12) × 100. Excludes mortgage and the proposed loan payment.'
    : 'The share of monthly income already used for qualifying existing debt payments. Enter a known percentage: 20 means 20%. Excludes mortgage and the proposed loan payment.');
  return mode;
}
function writeDraft(draft) {
  if (!draft) return;
  for (const field of fields) {
    const input = form.elements.namedItem(field); const value = draft.values?.[field] ?? '';
    if (!input) continue;
    if (input.tagName === 'SELECT' && value !== '' && ![...input.options].some((option) => option.value === String(value))) {
      const option = document.createElement('option'); option.value = value; option.textContent = String(value).replaceAll('_', ' '); input.append(option);
    }
    input.value = value;
  }
  byId('debt-mode').value = isDemo ? 'debt' : draft.debtMode || 'debt'; debtMode();
}
// Changing inputs invalidates both the active network request and any displayed inline result.
// In plain English: Mark pending work obsolete and clear the associated result so late responses cannot appear current.
function cancel() { formRevision++; controller?.abort(); controller = null; submitting(false); show('inline-results', false); text('inline-results-announcement', ''); }
// In plain English: Invalidate the old result when a form value changes; abort pending work and save only allowed volatile draft state.
async function changed() {
  debtMode();
  cancel(); isDemo = false; workspaceLabel(false); clearErrors(); feedback('Inputs changed. Assess again to obtain a current API result.', 'neutral');
  const revision = formRevision;
  try { await workspace.saveDraft({values: values(), debtMode: debtMode()}, {isDemo: false}); }
  catch (error) { if (pageActive && revision === formRevision) feedback(readableError(error)); }
}
async function reset() {
  cancel(); form.reset(); byId('debt-mode').value = 'debt'; debtMode(); isDemo = false; workspaceLabel(false); clearErrors(); feedback('Workspace cleared. Use fictional information only.', 'neutral');
  const revision = formRevision;
  try { await workspace.clear(); } catch (error) { if (pageActive && revision === formRevision) feedback(readableError(error)); }
}
initNavigation({onReset: reset});
form.addEventListener('input', (event) => { if (event.target.tagName !== 'SELECT') changed(); });
form.addEventListener('change', (event) => { if (event.target.tagName === 'SELECT') changed(); });
// In plain English: Load only the clearly labeled fictional applicant; a genuine API request is still required for a prediction.
async function loadDemo() {
  cancel(); isDemo = true; writeDraft(demoDraft()); workspaceLabel(true); clearErrors();
  const revision = formRevision;
  try {
    await workspace.saveDraft(demoDraft(), {isDemo: true});
    if (pageActive && revision === formRevision) feedback('Fictional Applicant A loaded. Assess to request a genuine model result.', 'neutral');
  } catch (error) { if (pageActive && revision === formRevision) feedback(readableError(error)); }
}
byId('load-demo').addEventListener('click', loadDemo);
// Supported categories come from the actual model metadata; unknown values are never silently substituted.
// In plain English: Read actual model availability, support and finance assumptions from FastAPI before interpreting results.
async function refreshMetadata() {
  const generation = ++metadataGeneration;
  try {
    const metadata = await readReadiness(workspace);
    if (!pageActive || generation !== metadataGeneration) return;
    if (expectedModelVersion !== metadata.model_version && (controller || !byId('inline-results').hidden)) {
      cancel();
      feedback('The backend model availability or version changed. Assess again to obtain a current API result.', 'neutral');
    }
    expectedModelVersion = metadata.model_version;
    // Show the actual API finance assumption; this is not an additional model input.
    if (byId('interest-rate')) byId('interest-rate').value = String(metadata.illustrative_apr * 100);
    for (const field of ['emp_length', 'home_ownership', 'purpose']) {
      const input = byId(field), previous = input.value;
      const categories = metadata.support?.categories?.[field];
      if (!categories) continue;
      const first = document.createElement('option'); first.value = ''; first.textContent = 'Unknown / not provided';
      input.replaceChildren(first);
      for (const value of Object.keys(categories)) { const option = document.createElement('option'); option.value = value; option.textContent = value.replaceAll('_', ' '); input.append(option); }
      if (previous && ![...input.options].some((option) => option.value === previous)) { const option = document.createElement('option'); option.value = previous; option.textContent = `${previous} (outside current vocabulary)`; input.append(option); }
      input.value = previous;
    }
    text('support-note', 'Category choices come from the local model metadata. Observed numeric ranges are support warnings, not automatic rejection limits. The API validates and computes DTI, EMI and affordability.');
  } catch (error) {
    if (!pageActive || generation !== metadataGeneration || error.code === 'STALE_READINESS') return;
    if (byId('interest-rate')) { byId('interest-rate').value = ''; byId('interest-rate').placeholder = 'Backend unavailable'; }
    metadataStatus(readableError(error), 'unavailable'); text('support-note', 'Live model vocabulary is unavailable. Retry the local backend. Unknown evidence can be left blank; no values will be invented.');
  }
}
byId('retry-metadata')?.addEventListener('click', refreshMetadata);
// Submission flow: collect and validate inputs, claim the newest request, then accept only its genuine API response.
form.addEventListener('submit', async (event) => {
  event.preventDefault(); clearErrors(); feedback();
  const mode = debtMode();
  // Preserve the exact labelled fictional request used by the existing private demo fallback.
  const serialized = serializeApplication(values(), isDemo && mode === 'debt' ? 'both' : mode);
  for (const field of fields) if (byId(field)?.validity.badInput) serialized.errors[field] = 'Enter a valid number or leave this field unknown.';
  if (Object.keys(serialized.errors).length) { errors(serialized.errors); return; }
  controller?.abort(); controller = new AbortController(); const activeController = controller;
  const revision = formRevision; const request = {...serialized.request, request_id: crypto.randomUUID()};
  const current = () => pageActive && revision === formRevision && controller === activeController && !activeController.signal.aborted;
  submitting(true); feedback('Assessing with the local FastAPI backend…', 'loading');
  try {
    const job = await workspace.beginRequest(request.request_id);
    if (!current()) return;
    const response = await assessApplication(request, {signal: activeController.signal, expectedModelVersion});
    if (!current()) return;
    const saved = await workspace.saveAssessment(request, response, {isDemo, ...job});
    if (!current()) return;
    if (!saved) { feedback('The inputs changed while assessing. Please assess again.', 'neutral'); return; }
    // Some browsers cannot transfer manual data across pages; keep that result here instead of persisting it.
    if (!workspace.available && !isDemo) {
      const assessment = (await workspace.get()).assessment;
      if (!current()) return;
      if (!assessment) { feedback('The volatile result is no longer available. Please assess again.', 'neutral'); return; }
      renderInlineAssessment(byId('inline-results-body'), assessment); show('inline-results');
      feedback('Cross-page volatile storage is unavailable in this browser. This genuine result stays on this page and clears when inputs change.', 'neutral');
      byId('inline-results').scrollIntoView({block: 'start'});
      byId('inline-results').focus({preventScroll: true});
    } else location.assign('results.html');
  } catch (error) {
    if (!current()) return;
    feedback(readableError(error));
    if (error.fieldErrors && Object.keys(error.fieldErrors).length) errors(error.fieldErrors);
    else { byId('form-feedback').tabIndex = -1; byId('form-feedback').focus(); }
  } finally {
    if (revision === formRevision && controller === activeController) { controller = null; if (pageActive) submitting(false); }
  }
});
submitting(false);
// Metadata cannot delay input listeners, cancellation or workspace release.
const metadataReady = refreshMetadata();
if (demoIntent) await loadDemo();
else {
  const revision = formRevision;
  try {
    const restored = await workspace.get();
    if (pageActive && revision === formRevision) { isDemo = restored.isDemo; writeDraft(restored.draft); debtMode(); workspaceLabel(isDemo); }
  } catch (error) { if (pageActive && revision === formRevision) feedback(readableError(error)); }
}
if (location.hash) { const target = byId(location.hash.slice(1)); if (target && form.contains(target)) target.focus(); }
await metadataReady;
