/**
 * Overview page controller: read live backend metadata and open the fictional demonstration workflow.
 * Late asynchronous work is ignored after navigation or a newer user action.
 */
import {createWorkspace} from './workspace.js';
import {initNavigation} from './navigation.js';
import {byId, text, list, metadataStatus, readReadiness, demoDraft, workspaceLabel, readableError} from './ui-components.js';
const workspace = await createWorkspace();
let pageActive = true, refreshGeneration = 0, intentGeneration = 0;
window.addEventListener('pagehide', () => { pageActive = false; workspace.close(); });
workspaceLabel((await workspace.get()).isDemo);
initNavigation({onReset: async () => { intentGeneration++; await workspace.clear(); if (pageActive) workspaceLabel(false); }});
// Read the real backend status and research metadata; a failed request leaves an explicit unavailable state.
async function refresh() {
  const generation = ++refreshGeneration;
  byId('retry-metadata').disabled = true;
  try {
    const metadata = await readReadiness(workspace);
    if (!pageActive || generation !== refreshGeneration) return;
    text('meta-model', metadata.model_version || 'Model unavailable');
    text('meta-term', `${metadata.supported_term_months[0]} months`); text('meta-currency', metadata.currency);
    text('meta-apr', `${metadata.illustrative_apr * 100}% illustrative APR`);
    text('meta-burden', `${metadata.illustrative_max_burden_pct}% review guideline`);
    text('meta-cohort', metadata.cohort); list('meta-limitations', metadata.limitations);
  } catch (error) { if (pageActive && generation === refreshGeneration && error.code !== 'STALE_READINESS') metadataStatus(readableError(error), 'unavailable'); }
  finally { if (pageActive && generation === refreshGeneration) byId('retry-metadata').disabled = false; }
}
// Loading the fictional draft is separate from assessment: only the next API submission can produce a score.
byId('load-demo').addEventListener('click', async (event) => {
  const button = event.currentTarget, generation = ++intentGeneration;
  button.disabled = true;
  try { await workspace.saveDraft(demoDraft(), {isDemo: true}); if (pageActive && generation === intentGeneration) location.assign('assessment.html#fictional-demo'); }
  catch { if (pageActive && generation === intentGeneration) metadataStatus('The fictional workspace could not be opened. Start an empty assessment instead.', 'unavailable'); }
  finally { if (pageActive) button.disabled = false; }
});
byId('retry-metadata').addEventListener('click', refresh);
await refresh();
