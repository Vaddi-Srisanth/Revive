/**
 * Stability Lab controller: recover an unchanged original, collect hypothetical inputs and request a new API assessment.
 * Revision, expiry and request-identity checks protect against stale results while keeping the baseline read-only.
 */
import {assessApplication, validateAssessmentResponse} from './api-client.js';
import {createWorkspace} from './workspace.js';
import {WORKSPACE_TTL_MS} from './workspace-worker.js';
import {initNavigation} from './navigation.js';
import {baselineControls, buildScenario, compareAssessments} from './stability-model.js';
import {renderBaseline, renderComparison, clearComparison} from './stability-view.js';
import {formatMoney, formatAssessmentTime} from './results-view.js';
import {byId, text, show, metadataStatus, readReadiness, workspaceLabel, readableError} from './ui-components.js';

// The original workflow assessment is read-only here. Hypothetical profiles and
// responses enter only bounded volatile report memory, never browser storage or a navigation URL.
const workspace = await createWorkspace();
let pageActive = true, baseline = null, ready = false, revision = 0, loadEpoch = 0;
let controller = null, expiryTimer = null, fallbackExpiry = null;
window.addEventListener('pagehide', () => {
  pageActive = false; revision++; loadEpoch++; controller?.abort();
  clearTimeout(expiryTimer); workspace.close();
});
const form = byId('scenario-form'), button = byId('compare-scenario');
const fields = ['loan_amnt', 'annual_inc', 'dti'];
const label = [...button.childNodes].find((node) => node.nodeType === Node.TEXT_NODE);
const idleLabel = label?.textContent || 'Compare scenario ';
form.noValidate = true;

function signature(assessment) {
  return assessment ? JSON.stringify([assessment.response.assessment_id,
    assessment.response.risk.model_version, assessment.createdAt, assessment.request]) : null;
}
function state(name) {
  for (const item of ['loading', 'empty', 'error', 'content']) show('lab-' + item, item === name);
}
function feedback(message = '', kind = 'neutral', focus = false) {
  text('scenario-feedback', message); show('scenario-feedback', Boolean(message));
  byId('scenario-feedback').dataset.state = kind;
  if (focus && message) byId('scenario-feedback').focus();
}
function busy(value) {
  button.disabled = value || !baseline || !ready;
  if (label) label.textContent = value ? 'Comparing… ' : idleLabel;
  if (value) form.setAttribute('aria-busy', 'true'); else form.removeAttribute('aria-busy');
}
// Each edit advances a revision and aborts old work so a late response cannot overwrite new controls.
// In plain English: Mark pending work obsolete and clear the associated result so late responses cannot appear current.
function cancel(message = '') {
  workspace.clearSection?.('stability').catch(() => {});
  revision++; controller?.abort(); controller = null;
  clearComparison(document); show('comparison-content', false);
  text('comparison-announcement', ''); busy(false);
  if (message) feedback(message);
}
function clearErrors() {
  byId('scenario-errors').replaceChildren(); show('scenario-errors', false);
  byId('scenario-debt-mode').removeAttribute('aria-invalid');
  for (const field of fields) {
    byId('scenario-' + field).removeAttribute('aria-invalid');
    text('error-scenario-' + field, '');
  }
}
function showErrors(items) {
  clearErrors();
  const summary = byId('scenario-errors'), heading = document.createElement('p');
  heading.textContent = 'Check these hypothetical inputs:'; summary.append(heading);
  const list = document.createElement('ul'); summary.append(list);
  const names = {loan_amnt: 'Loan amount', annual_inc: 'Annual income', dti: 'Existing DTI', debtMode: 'Existing-obligation mode'};
  for (const [field, message] of Object.entries(items)) {
    const input = byId(field === 'debtMode' ? 'scenario-debt-mode' : 'scenario-' + field);
    const item = document.createElement('li');
    if (input) {
      input.setAttribute('aria-invalid', 'true'); text('error-scenario-' + field, message);
      const link = document.createElement('a');
      link.href = '#' + input.id; link.textContent = (names[field] || field) + ': ' + message;
      link.addEventListener('click', (event) => { event.preventDefault(); input.focus(); });
      item.append(link);
    } else item.textContent = message;
    list.append(item);
  }
  show('scenario-errors'); summary.focus();
}
function controls() {
  return {...Object.fromEntries(fields.map((field) => [field, byId('scenario-' + field).value])),
    debtMode: byId('scenario-debt-mode').value};
}
function mode() {
  const explicit = byId('scenario-debt-mode').value === 'explicit-dti';
  byId('scenario-dti').disabled = !explicit;
  show('scenario-dti-field', explicit);
  if (explicit) {
    text('scenario-fixed-debt-note', 'Entered DTI replaces the hypothetical existing-obligation assumption. FastAPI derives debt from this DTI and scenario income; it is not added to the original debt.');
  } else {
    const debt = baseline?.response.affordability.existing_monthly_debt_usd;
    text('scenario-fixed-debt-note', debt === null || debt === undefined
      ? 'The original assessment has no known monthly-debt anchor. Reassess the application or explicitly choose hypothetical DTI; unknown debt is never treated as zero.'
      : 'Existing payments stay at ' + formatMoney(debt) + ' USD/month when income changes. FastAPI recomputes DTI; the proposed loan payment stays separate.');
  }
}
function restoreControls() {
  if (!baseline) return;
  const initial = baselineControls(baseline);
  for (const field of fields) byId('scenario-' + field).value = initial[field];
  byId('scenario-debt-mode').value = initial.debtMode;
  mode();
}
function empty(message) {
  cancel(); clearTimeout(expiryTimer); baseline = null; fallbackExpiry = null; ready = false;
  byId('baseline-summary').replaceChildren();
  for (const field of fields) byId('scenario-' + field).value = '';
  byId('scenario-debt-mode').value = 'fixed-debt'; mode(); clearErrors(); feedback();
  show('baseline-warning', false); workspaceLabel(false); busy(false); state('empty');
  text('comparison-announcement', message || 'No original assessment is available. Start an assessment using fictional details.');
}
function sameBaseline(current) {
  return Boolean(baseline && current?.assessment && signature(current.assessment) === signature(baseline));
}
// Bound the original assessment lease, including the exact-fictional fallback deadline.
function scheduleExpiry(current) {
  clearTimeout(expiryTimer);
  if (!baseline || !Number.isFinite(current.updatedAt)) return;
  const deadline = Math.min(current.updatedAt + WORKSPACE_TTL_MS, fallbackExpiry ?? Infinity);
  const delay = Math.max(1, deadline - Date.now());
  expiryTimer = setTimeout(async () => {
    const epoch = loadEpoch, key = signature(baseline);
    if (fallbackExpiry !== null && Date.now() >= fallbackExpiry) {
      empty('The fictional baseline expired. Assess again before comparing.'); return;
    }
    try {
      const latest = await workspace.get();
      if (!pageActive || epoch !== loadEpoch || key !== signature(baseline)) return;
      if (!sameBaseline(latest)) empty('The original assessment expired or changed. Assess again before comparing.');
      else scheduleExpiry(latest);
    } catch (error) {
      if (pageActive && epoch === loadEpoch) { empty(); metadataStatus(readableError(error), 'unavailable'); }
    }
  }, delay);
}
async function checkBaseline() {
  if (fallbackExpiry !== null && Date.now() >= fallbackExpiry) {
    empty('The fictional baseline expired. Assess again before comparing.'); return false;
  }
  const epoch = loadEpoch, key = signature(baseline);
  const latest = await workspace.get();
  if (!pageActive || epoch !== loadEpoch || key !== signature(baseline)) return false;
  if (!sameBaseline(latest)) { empty('The original assessment expired or changed. Assess again before comparing.'); return false; }
  scheduleExpiry(latest); return true;
}
// Recover the original and verify current metadata before enabling hypothetical comparison.
async function loadBaseline({preserveInputs = false} = {}) {
  const epoch = ++loadEpoch, previousKey = signature(baseline);
  cancel(); ready = false; busy(false);
  if (!baseline) state('loading');
  const active = () => pageActive && epoch === loadEpoch;
  try {
    const saved = await workspace.get(); if (!active()) return;
    if (!saved.assessment) {
      empty();
      readReadiness(workspace).catch((error) => {
        if (active() && error.code !== 'STALE_READINESS') metadataStatus(readableError(error), 'unavailable');
      });
      return;
    }
    let metadata = null, offline = null;
    try { metadata = await readReadiness(workspace); }
    catch (error) {
      if (!active() || error.code === 'STALE_READINESS') return;
      offline = error; metadataStatus(readableError(error), 'unavailable');
    }
    if (!active()) return;
    const latest = await workspace.get(); if (!active()) return;
    if (!latest.assessment) { empty('The original assessment is no longer current. Reassess before comparing.'); return; }
    validateAssessmentResponse(latest.assessment.response);
    baseline = structuredClone(latest.assessment);
    // A recovered session fixture has an absolute TTL, unlike a volatile inactivity lease.
    fallbackExpiry = workspace.storageMode === 'fictional-session' && baseline.isDemo
      ? baseline.createdAt + WORKSPACE_TTL_MS : null;
    if (fallbackExpiry !== null && Date.now() >= fallbackExpiry) { empty(); return; }
    ready = Boolean(metadata?.model_loaded && metadata.model_version === baseline.response.risk.model_version);
    renderBaseline(document, baseline); workspaceLabel(baseline.isDemo);
    if (!preserveInputs || previousKey !== signature(baseline)) restoreControls();
    else mode();
    text('baseline-warning', offline
      ? 'Previously verified original assessment from ' + formatAssessmentTime(baseline.createdAt) + '. The local backend is unavailable; no new scenario has been calculated. Retry backend status before comparing.'
      : '');
    show('baseline-warning', Boolean(offline)); state('content'); busy(false);
    scheduleExpiry(latest);
    if (preserveInputs) feedback(offline ? 'Backend unavailable. Retry its status to compare.' : 'Backend status refreshed. Compare again to calculate the current hypothetical inputs.');
  } catch (error) {
    if (!active() || error.code === 'STALE_READINESS') return;
    baseline = null; ready = false; busy(false);
    text('lab-error-message', readableError(error)); state('error'); byId('lab-error').focus();
  }
}
initNavigation({onReset: async () => {
  loadEpoch++; empty('Workspace cleared. Start a new fictional assessment.');
  clearErrors(); feedback(); await workspace.clear();
}});
byId('retry-lab').addEventListener('click', () => loadBaseline({preserveInputs: true}));
byId('retry-metadata').addEventListener('click', () => loadBaseline({preserveInputs: true}));
form.addEventListener('input', (event) => {
  if (event.target.tagName === 'SELECT') return;
  cancel('Hypothetical inputs changed. Compare again for a current API result.'); clearErrors(); mode();
});
form.addEventListener('change', (event) => {
  if (event.target.tagName !== 'SELECT') return;
  cancel('The debt assumption changed. Compare again for a current API result.'); clearErrors(); mode();
});
// Reset restores baseline controls and clears the previous hypothetical result; it does not run new inference.
byId('reset-scenario').addEventListener('click', () => {
  cancel(); restoreControls(); clearErrors();
  feedback('Scenario reset to the original inputs. The original assessment is unchanged; compare to request a fresh zero-change result.');
  text('comparison-announcement', 'Scenario reset to baseline. Previous hypothetical results cleared.');
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !baseline) return;
  const epoch = loadEpoch, key = signature(baseline);
  checkBaseline().catch((error) => {
    if (pageActive && epoch === loadEpoch && key === signature(baseline)) { empty(); metadataStatus(readableError(error), 'unavailable'); }
  });
});
// Compare flow: validate controls, recheck the baseline, call FastAPI, then retain only the still-current response.
form.addEventListener('submit', async (event) => {
  event.preventDefault(); cancel(); clearErrors(); feedback();
  if (!baseline || !ready) { feedback('Open a current original assessment and retry backend status before comparing.', 'error', true); return; }
  const selected = controls();
  let built;
  try { built = buildScenario(baseline, selected, {requestId: crypto.randomUUID()}); }
  catch (error) {
    feedback(error.code ? readableError(error) : 'Secure request references are unavailable. Reload the local page and try again.', 'error', true);
    return;
  }
  for (const field of fields) {
    if (!byId('scenario-' + field).disabled && byId('scenario-' + field).validity.badInput) built.errors[field] = 'Enter a valid number in the displayed units.';
  }
  if (Object.keys(built.errors).length) { showErrors(built.errors); return; }
  const original = baseline, key = signature(original), epoch = loadEpoch;
  controller = new AbortController(); const job = controller, version = revision;
  const current = () => pageActive && epoch === loadEpoch && version === revision
    && controller === job && !job.signal.aborted && key === signature(baseline);
  busy(true); feedback('Comparing one hypothetical scenario with the local FastAPI model…', 'loading');
  try {
    if (!(await checkBaseline()) || !current()) return;
    const metadata = await readReadiness(workspace); if (!current()) return;
    if (!(await checkBaseline()) || !current()) return;
    if (!metadata.model_loaded || metadata.model_version !== original.response.risk.model_version) {
      empty('The backend model changed or is unavailable. Reassess the original application.'); return;
    }
    const response = await assessApplication(built.request, {signal: job.signal, expectedModelVersion: metadata.model_version});
    if (!current()) return;
    if (!(await checkBaseline()) || !current()) return;
    const scenario = {request: built.request, response, createdAt: Date.now(), isDemo: false};
    const comparison = compareAssessments(original, scenario, {debtMode: selected.debtMode});
    if (!current()) return;
    await workspace.saveSection?.('stability', {scenario: built.request, response, comparison, debtMode: selected.debtMode}, original);
    if (!current() || !(await checkBaseline()) || !current()) return;
    renderComparison(document, original, scenario, comparison);
    show('comparison-content'); show('baseline-warning', false);
    feedback('Actual API comparison ready. Only the stated hypothetical financial inputs changed.');
    text('comparison-announcement', response.risk.status === 'WITHHELD'
      ? 'Comparison ready. Scenario risk is withheld; available affordability and policy results are shown.'
      : 'Comparison ready. Historical risk, illustrative payment, debt burden and eligibility are shown separately.');
    byId('comparison-content').scrollIntoView({block: 'start'});
    byId('comparison-content').focus({preventScroll: true});
  } catch (error) {
    if (!current() || error.code === 'STALE_READINESS') return;
    if (['MODEL_VERSION_CHANGED', 'POLICY_VERSION_CHANGED'].includes(error.code)) { empty('The model or policy version changed. Reassess the original application.'); return; }
    feedback(error.code === 'TIMEOUT' ? 'The backend took too long. Retry the scenario comparison.' : readableError(error), 'error', true);
    if (error.fieldErrors && Object.keys(error.fieldErrors).length) {
      const mapped = {};
      for (const [field, message] of Object.entries(error.fieldErrors)) {
        mapped[fields.includes(field) ? field : '_form'] = fields.includes(field) ? message
          : 'The original evidence or scenario debt assumptions need review. Return to Assessment if the issue is in a field held constant.';
      }
      showErrors(mapped);
    }
  } finally {
    if (controller === job && version === revision) { controller = null; if (pageActive) busy(false); }
  }
});
busy(false);
await loadBaseline();
