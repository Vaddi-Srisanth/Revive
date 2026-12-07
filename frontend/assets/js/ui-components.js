/**
 * Small shared DOM and backend-status helpers used by the page controllers.
 * Text is written as textContent, and readiness generations stop an older status check replacing a newer one.
 */
import {ApiError, getHealth, getMetadata} from './api-client.js';
import {FICTIONAL_APPLICANT} from './loan-contract.js';
export const byId = (id) => document.getElementById(id);
export function text(id, value) { const node = byId(id); if (node) node.textContent = value; }
export function show(id, visible = true) { const node = byId(id); if (node) node.hidden = !visible; }
// Create list items as inert text rather than interpreting API-returned strings as HTML.
export function list(id, items) {
  const node = byId(id); if (!node) return;
  node.replaceChildren(...items.map((item) => { const li = document.createElement('li'); li.textContent = item; return li; }));
}
export function metadataStatus(message, state = 'loading') {
  text('metadata-status', message);
  if (byId('metadata-status')) byId('metadata-status').dataset.state = state;
}
export function workspaceLabel(isDemo) { text('workspace-mode', isDemo ? 'Fictional demo applicant' : 'Fictional inputs only · volatile workspace'); }
const readinessGenerations = new WeakMap();
// Pair health with metadata and retain only the newest check for this workspace.
export async function readReadiness(workspace) {
  const generation = (readinessGenerations.get(workspace) ?? 0) + 1;
  readinessGenerations.set(workspace, generation);
  const checkCurrent = () => {
    if (readinessGenerations.get(workspace) !== generation) throw new ApiError('A newer backend status request replaced this one.', {code: 'STALE_READINESS'});
  };
  metadataStatus('Checking local backend…');
  try {
    const [health, metadata] = await Promise.all([getHealth(), getMetadata()]);
    checkCurrent();
    if (health.model_version !== metadata.model_version || health.model_loaded !== metadata.model_loaded) throw new Error('Backend versions changed during loading. Retry to refresh metadata.');
    await workspace.setModelVersion(metadata.model_version);
    checkCurrent();
    metadataStatus(metadata.model_loaded ? 'Local model ready' : 'Model unavailable', metadata.model_loaded ? 'ready' : 'unavailable');
    return metadata;
  } catch (error) {
    checkCurrent();
    throw error;
  }
}
// Convert the approved fictional sample to form strings without running or approximating inference.
export function demoDraft() {
  return {values: Object.fromEntries(Object.entries(FICTIONAL_APPLICANT).map(([key, value]) => [key, String(value)])), debtMode: 'both'};
}
export function readableError(error) { return error?.message || 'The local service is unavailable. Run python local_execution/run_app.py, then retry.'; }
