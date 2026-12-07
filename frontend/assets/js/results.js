/**
 * Assessment Results controller: open the current verified response from the volatile workspace.
 * A backend outage may display a clearly labelled earlier response, but never creates a fallback prediction.
 */
import {createWorkspace} from './workspace.js';
import {initNavigation} from './navigation.js';
import {renderAssessment, renderResultsState, formatAssessmentTime} from './results-view.js';
import {byId, text, metadataStatus, readReadiness, workspaceLabel, readableError} from './ui-components.js';

const workspace = await createWorkspace();
let displayEpoch = 0, disposed = false;
// Release the volatile workspace even if metadata is still pending when navigation occurs.
window.addEventListener('pagehide', () => { disposed = true; displayEpoch++; workspace.close(); }, {once: true});
const state = (name, options) => renderResultsState(document, name, options);
initNavigation({onReset: async () => {
  displayEpoch++; workspaceLabel(false); state('empty', {focus: true}); await workspace.clear();
}});
// First recover the recorded assessment, then check model context before choosing content or a recovery state.
async function display() {
  const epoch = ++displayEpoch;
  const active = () => !disposed && epoch === displayEpoch;
  state('loading');
  try {
    const saved = await workspace.get(); if (!active()) return;
    workspaceLabel(saved.isDemo);
    if (!saved.assessment) {
      state('empty');
      readReadiness(workspace).catch((error) => { if (active() && error.code !== 'STALE_READINESS') metadataStatus(readableError(error), 'unavailable'); });
      return;
    }
    // A recorded response can remain readable during an outage only with an explicit earlier-result notice.
    let offline = null;
    try { await readReadiness(workspace); }
    catch (error) {
      if (!active() || error.code === 'STALE_READINESS') return;
      offline = error; metadataStatus(readableError(error), 'unavailable');
    }
    if (!active()) return;
    const current = await workspace.get(); if (!active()) return;
    if (!current.assessment) { state('empty'); return; }
    renderAssessment(document, current.assessment);
    const notice = offline ? `This is the earlier verified API response from ${formatAssessmentTime(current.assessment.createdAt)}. The local backend is unavailable, so this result has not been refreshed. Reassess when the backend returns.` : '';
    state('content', {notice});
  } catch (error) {
    if (!active() || error.code === 'STALE_READINESS') return;
    text('results-error-message', readableError(error)); state('error', {focus: true});
  }
}
byId('retry-results').addEventListener('click', display);
byId('retry-saved-status').addEventListener('click', display);
await display();
