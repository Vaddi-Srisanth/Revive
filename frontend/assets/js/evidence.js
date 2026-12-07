/**
 * Explore page controller for Evidence Priority, sharing its workspace with Responsible Alternatives.
 * It reads the current original or draft, calls the evidence API and rejects changed or expired input contexts.
 */
import {initAlternatives} from './alternatives.js';
import {buildEvidenceRequest, evidenceSignature, evidenceSource, getEvidencePriority} from './evidence-api.js';
import {renderEvidence, clearEvidence} from './evidence-view.js';
import {featureLabel} from './loan-contract.js';
import {createWorkspace} from './workspace.js';
import {WORKSPACE_TTL_MS} from './workspace-worker.js';
import {initNavigation} from './navigation.js';
import {byId, text, show, metadataStatus, readReadiness, workspaceLabel, readableError} from './ui-components.js';

// Original inputs stay unchanged; verified sections may enter bounded volatile report memory.
const workspace = await createWorkspace();
const alternatives = initAlternatives(workspace);
let pageActive = true, epoch = 0, controller = null, leaseTimer = null;
let source = null, sourceState = null, fallbackDeadline = null;
const correctionFields = new Set(['loan_amnt', 'annual_inc', 'dti', 'existing_monthly_debt_usd',
  'emp_length', 'home_ownership', 'purpose', 'fico_range_low', 'delinq_2yrs', 'revol_util', 'inq_last_6mths', 'open_acc', 'debt-mode']);
const profileSignature = state => JSON.stringify([state.revision, state.pending, state.assessment, state.draft]);
function state(name) {
  for (const item of ['loading', 'empty', 'error', 'content']) show('evidence-' + item, item === name);
}
function clearDetails() { byId('evidence-validation-details')?.remove(); }
// In plain English: Mark pending work obsolete and clear the associated result so late responses cannot appear current.
function cancel() { controller?.abort(); controller = null; clearTimeout(leaseTimer); }
function empty(message = 'No original assessment or draft is available. Start with fictional inputs on Assessment.') {
  cancel(); source = null; sourceState = null; fallbackDeadline = null; clearEvidence(document); clearDetails();
  workspaceLabel(false); state('empty'); text('evidence-announcement', message);
}
function correctionError(message, errors = {}) {
  clearEvidence(document); clearDetails(); text('evidence-error-message', message);
  const entries = Object.entries(errors);
  if (entries.length) {
    const host = document.createElement('div'); host.id = 'evidence-validation-details';
    const list = document.createElement('ul'); list.className = 'text-list';
    for (const [field, explanation] of entries) {
      const item = document.createElement('li');
      if (correctionFields.has(field)) {
        const link = document.createElement('a'); link.href = 'assessment.html#' + field;
        link.textContent = (field === 'debt-mode' ? 'Existing-obligation source' : featureLabel(field)) + ': ' + explanation;
        item.append(link);
      } else item.textContent = explanation;
      list.append(item);
    }
    host.append(list); byId('evidence-error').append(host);
  }
  state('error'); byId('evidence-error').focus();
}
function expiryReached() { return fallbackDeadline !== null && Date.now() >= fallbackDeadline; }
// Expire displayed findings when their original input lease ends, including fictional recovery.
function scheduleLease(saved, generation) {
  clearTimeout(leaseTimer);
  if (!source || !Number.isFinite(saved.updatedAt)) return;
  const deadline = Math.min(saved.updatedAt + WORKSPACE_TTL_MS, fallbackDeadline ?? Infinity);
  leaseTimer = setTimeout(async () => {
    try {
      if (await stillCurrent(generation)) scheduleLease(sourceState, generation);
    } catch (error) {
      if (pageActive && generation === epoch) { empty(); metadataStatus(readableError(error), 'unavailable'); }
    }
  }, Math.max(1, deadline - Date.now()));
}
// Re-read the source after asynchronous work; a changed profile must not accept an old ranking.
async function stillCurrent(generation) {
  if (!pageActive || generation !== epoch || !source) return false;
  if (expiryReached()) { empty('The fictional original expired. Assess again before reviewing evidence.'); return false; }
  const key = source.signature;
  const saved = await workspace.get();
  if (!pageActive || generation !== epoch || key !== source?.signature) return false;
  if (evidenceSignature(saved) !== key) {
    empty('The original inputs expired or changed. Refresh evidence or return to Assessment.'); return false;
  }
  sourceState = saved; return true;
}
// Recover typed inputs, obtain current metadata and ask FastAPI to apply its documented evidence policy.
async function displayEvidence() {
  const generation = ++epoch;
  await workspace.clearSection?.('evidence');
  if (!pageActive || generation !== epoch) return;
  cancel(); clearEvidence(document); clearDetails(); source = null; sourceState = null; fallbackDeadline = null;
  state('loading'); text('evidence-announcement', 'Checking the original inputs and current evidence policy.');
  byId('refresh-evidence').disabled = false;
  controller = new AbortController(); const job = controller;
  const active = () => pageActive && generation === epoch && controller === job && !job.signal.aborted;
  try {
    const saved = await workspace.get(); if (!active()) return;
    const original = evidenceSource(saved);
    if (!original) {
      empty();
      readReadiness(workspace).catch(error => { if (pageActive && generation === epoch && error.code !== 'STALE_READINESS') metadataStatus(readableError(error), 'unavailable'); });
      return;
    }
    if (Object.keys(original.errors).length) {
      workspaceLabel(original.isDemo); metadataStatus('Input corrections needed', 'unavailable');
      correctionError('These original inputs need correction. No evidence ranking or model prediction has been requested.', original.errors); return;
    }
    const metadata = await readReadiness(workspace); if (!active()) return;
    const current = await workspace.get(); if (!active()) return;
    if (profileSignature(current) !== profileSignature(saved)) {
      empty('The original inputs or model changed while loading. Reassess or refresh evidence.'); return;
    }
    source = evidenceSource(current); sourceState = current;
    if (!source) { empty(); return; }
    workspaceLabel(source.isDemo);
    fallbackDeadline = workspace.storageMode === 'fictional-session' && source.isDemo && source.assessment
      ? source.assessment.createdAt + WORKSPACE_TTL_MS : null;
    if (expiryReached()) { empty('The fictional original expired. Assess again before reviewing evidence.'); return; }
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : null;
    const request = buildEvidenceRequest(source, metadata, id);
    scheduleLease(current, generation);
    if (!(await stillCurrent(generation)) || !active()) return;
    const response = await getEvidencePriority(request, {signal: job.signal});
    if (!active() || !(await stillCurrent(generation)) || !active()) return;
    if (source.assessment) {
      await workspace.saveSection?.('evidence', response, source.assessment);
      if (!active() || !(await stillCurrent(generation)) || !active()) return;
    }
    renderEvidence(document, response, {assessment: source.assessment, draft: source.draft, checkedAt: Date.now()});
    state('content');
    text('evidence-announcement', response.items.length
      ? 'Evidence priority ready. ' + response.items.length + ' actionable finding' + (response.items.length === 1 ? '' : 's') + '. Read their affected outputs and limitations.'
      : 'Evidence review complete. No missing or unsupported evidence findings were returned; this is not lender approval.');
  } catch (error) {
    if (!active() || error.code === 'STALE_READINESS') return;
    const message = error.code === 'TIMEOUT' ? 'The backend took too long. Retry the evidence review.'
      : error.status === 422 ? 'The API rejected these inputs. Correct the original assessment; no successful ranking or prediction was created.'
      : readableError(error);
    correctionError(message, error.fieldErrors);
    metadataStatus('Evidence check not completed', 'unavailable');
    if (error.code === 'MODEL_UNAVAILABLE' || error.code === 'NETWORK_ERROR') metadataStatus(message, 'unavailable');
  } finally {
    if (controller === job) controller = null;
  }
}
initNavigation({onReset: async () => {
  epoch++; alternatives.reset(); empty('Workspace cleared. Start a new fictional assessment.'); await workspace.clear();
}});
byId('retry-evidence').addEventListener('click', displayEvidence);
byId('refresh-evidence').addEventListener('click', displayEvidence);
// Release shared state and cancel pending work before full-page navigation.
window.addEventListener('pagehide', () => {
  pageActive = false; epoch++; alternatives.close(); cancel(); clearEvidence(document); source = null; sourceState = null; workspace.close();
}, {once: true});
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !source) return;
  const generation = epoch;
  stillCurrent(generation).catch(error => {
    if (pageActive && generation === epoch) { empty(); metadataStatus(readableError(error), 'unavailable'); }
  });
});
await displayEvidence();
