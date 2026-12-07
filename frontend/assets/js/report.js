/**
 * Decision Report controller: load current verified sections and invoke the browser print dialog.
 * It rechecks source identity and expiry before printing; no PDF service or report database receives applicant data.
 */
/** Read-only, local printable report. No applicant/report persistence or transmission. */
import {createWorkspace} from './workspace.js';
import {assessmentKey, buildReportSnapshot} from './report-state.js';
import {WORKSPACE_TTL_MS} from './workspace-worker.js';
import {renderReport, clearReport} from './report-view.js';
import {initNavigation} from './navigation.js';
import {byId, text, show, readReadiness, readableError, workspaceLabel, metadataStatus} from './ui-components.js';

const workspace = await createWorkspace();
let active = true, epoch = 0, snapshot = null, timer = null;
function state(name) { for (const part of ['loading', 'empty', 'error', 'content']) show('report-' + part, part === name); }
function empty(message = 'No current original assessment is available. Start on Assessment.') {
  snapshot = null; clearTimeout(timer); clearReport(document); byId('print-report').disabled = true;
  state('empty'); workspaceLabel(false); text('report-announcement', message);
}
// The earliest original/section expiry invalidates the report, including while the page sits idle.
function schedule(saved) {
  clearTimeout(timer);
  const sectionDeadlines = Object.values(snapshot?.sections ?? {}).filter(section => section.status === 'AVAILABLE')
    .map(section => section.createdAt + WORKSPACE_TTL_MS);
  const deadline = Math.min(saved.updatedAt + WORKSPACE_TTL_MS,
    saved.assessment?.isDemo ? saved.assessment.createdAt + WORKSPACE_TTL_MS : Infinity, ...sectionDeadlines);
  timer = setTimeout(() => verify().catch(() => empty()), Math.max(1, deadline - Date.now()));
}
// Recheck source identity before printing or returning to a previously open report.
async function verify() {
  const generation = epoch, key = assessmentKey(snapshot?.assessment), saved = await workspace.get();
  if (!active || !snapshot || generation !== epoch) return false;
  const latest = buildReportSnapshot(saved, {backend: snapshot.backend});
  if (key !== assessmentKey(saved.assessment) || !latest) {
    empty('This assessment expired or changed. Generate a current original assessment before printing.'); return false;
  }
  snapshot = latest; renderReport(document, snapshot); schedule(saved); return true;
}
// Recover the original and its valid optional sections; an outage must be labelled as previously verified data.
async function load() {
  const generation = ++epoch; clearTimeout(timer); snapshot = null; clearReport(document); state('loading'); byId('print-report').disabled = true;
  try {
    const before = await workspace.get(); if (!active || generation !== epoch) return;
    if (!before.assessment || before.pending) { empty(); return; }
    let backend = {status: 'CURRENT', message: 'Current local backend model and policy versions verified.'};
    let metadata;
    try { metadata = await readReadiness(workspace); }
    catch (error) {
      if (!active || generation !== epoch || error.code === 'STALE_READINESS') return;
      backend = {status: 'UNAVAILABLE', message: 'Local backend unavailable. This report shows previously verified results with calculation times; no new inference was run.'};
      metadataStatus(readableError(error), 'unavailable');
    }
    const saved = await workspace.get(); if (!active || generation !== epoch) return;
    if (assessmentKey(before.assessment) !== assessmentKey(saved.assessment)) { empty('The original assessment changed while loading. Reassess before printing.'); return; }
    if (metadata && (!metadata.model_loaded || metadata.model_version !== saved.assessment?.response.risk.model_version
        || metadata.policy_version !== saved.assessment?.response.eligibility.policy_version)) {
      empty('The model or policy context changed. Reassess before generating a report.'); return;
    }
    snapshot = buildReportSnapshot(saved, {backend});
    if (!snapshot) { empty(); return; }
    renderReport(document, snapshot); workspaceLabel(snapshot.assessment.isDemo); state('content'); byId('print-report').disabled = false; schedule(saved);
    text('report-announcement', 'Report ready. Missing sections are explicitly labeled. Print or save as PDF using your browser.');
  } catch (error) {
    if (!active || generation !== epoch) return;
    snapshot = null; clearReport(document); text('report-error-message', readableError(error)); state('error'); byId('report-error').focus();
  }
}
initNavigation({onReset: async () => { epoch++; empty('Workspace cleared. No assessment is retained in this report.'); await workspace.clear(); }});
byId('refresh-report').addEventListener('click', load);
byId('retry-report').addEventListener('click', load);
// Printing is an explicit browser action after verification; no external PDF service receives the profile.
byId('print-report').addEventListener('click', async () => {
  try { if (await verify()) window.print(); }
  catch { empty('The original assessment could not be verified. Reassess before printing.'); }
});
window.addEventListener('pagehide', () => { active = false; epoch++; empty(); workspace.close(); }, {once: true});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && snapshot) verify().catch(() => empty()); });
await load();

