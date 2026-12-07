/**
 * Responsible Alternatives controller embedded in Explore, using the existing shared workspace connection.
 * A stated minimum need is required before requesting genuine server calculations; edits invalidate old comparisons.
 */
/** S7 component shares Explore's single volatile workspace connection. */
import {getMetadata} from './api-client.js';
import {buildAlternativesRequest, getAlternatives} from './alternatives-api.js';
import {renderAlternatives, renderAlternativesBaseline, clearAlternatives} from './alternatives-view.js';
import {assessmentKey} from './report-state.js';
import {WORKSPACE_TTL_MS} from './workspace-worker.js';
import {byId, text, show, readableError} from './ui-components.js';

export function initAlternatives(workspace) {
  const form = byId('alternatives-form'), minimum = byId('minimum-financing-need');
  const button = byId('compare-alternatives');
  let original = null, metadata = null, controller = null, epoch = 0, active = true, timer = null;
  form.noValidate = true;
  function state(name) { for (const item of ['loading', 'empty', 'error', 'content']) show('alternatives-' + item, name === item); }
  function feedback(message = '') { text('alternatives-feedback', message); show('alternatives-feedback', Boolean(message)); }
  function errors(message = '') {
    text('error-minimum-financing-need', message); text('alternatives-errors', message);
    show('alternatives-errors', Boolean(message));
    if (message) minimum.setAttribute('aria-invalid', 'true'); else minimum.removeAttribute('aria-invalid');
  }
  function cancel() { epoch++; controller?.abort(); controller = null; button.disabled = !original || !metadata; form.removeAttribute('aria-busy'); }
  function clearResult() { clearAlternatives(document); if (original) renderAlternativesBaseline(document, original); }
  function empty(message = 'No original assessment is available. Assess fictional inputs first.') {
    cancel(); clearTimeout(timer); original = null; metadata = null; clearAlternatives(document); button.disabled = true; state('empty'); feedback(message);
    text('alternatives-announcement', message);
  }
  // Source identity and expiry must still match after every await before a comparison can be displayed.
  async function current(key) {
    const saved = await workspace.get();
    const expired = !Number.isFinite(saved.updatedAt) || Date.now() - saved.updatedAt >= WORKSPACE_TTL_MS
      || (workspace.storageMode === 'fictional-session' && original?.isDemo && Date.now() - original.createdAt >= WORKSPACE_TTL_MS);
    if (!active || key !== assessmentKey(original)) return false;
    if (expired || saved.pending || key !== assessmentKey(saved.assessment)) { empty('The original assessment expired or changed. Assess again before comparing.'); return false; }
    return true;
  }
  function schedule(saved) {
    clearTimeout(timer);
    const end = Math.min(saved.updatedAt + WORKSPACE_TTL_MS,
      workspace.storageMode === 'fictional-session' && original?.isDemo ? original.createdAt + WORKSPACE_TTL_MS : Infinity);
    timer = setTimeout(async () => {
      try { const key = assessmentKey(original); if (key && await current(key)) schedule(await workspace.get()); }
      catch { if (active) empty('The volatile assessment is unavailable. Assess again.'); }
    }, Math.max(1, end - Date.now()));
  }
  // Recover the genuine original and current supported-amount metadata before enabling the form.
  async function load() {
    cancel(); clearResult(); errors(); feedback(); state('loading'); metadata = null; button.disabled = true;
    const generation = epoch; controller = new AbortController(); const job = controller;
    try {
      const saved = await workspace.get();
      if (!active || generation !== epoch) return;
      original = saved.assessment;
      if (!original || saved.pending) { empty(); return; }
      const key = assessmentKey(original);
      renderAlternativesBaseline(document, original);
      const loaded = await getMetadata({signal: job.signal});
      if (!active || generation !== epoch || !(await current(key)) || generation !== epoch) return;
      if (!loaded.model_loaded || loaded.model_version !== original.response.risk.model_version
          || loaded.policy_version !== original.response.eligibility.policy_version) {
        empty('The backend model or policy context changed. Reassess the original application.'); return;
      }
      metadata = loaded; state('content'); button.disabled = false; schedule(saved);
      feedback('Enter the minimum amount needed. Only smaller supported loan amounts meeting that need will be compared.');
    } catch (error) {
      if (!active || generation !== epoch) return;
      text('alternatives-error-message', readableError(error)); state('error');
    } finally { if (controller === job) controller = null; }
  }
  // A changed minimum need makes the old result invalid immediately.
  minimum.addEventListener('input', () => {
    cancel(); clearResult(); errors(); workspace.clearSection?.('alternatives').catch(() => {});
    feedback('Minimum borrowing need changed. Compare again for current server calculations.');
  });
  // Collect the stated need, call FastAPI and accept only the response belonging to this unchanged original.
  form.addEventListener('submit', async event => {
    event.preventDefault(); cancel(); clearResult(); errors(); feedback();
    const generation = epoch;
    await workspace.clearSection?.('alternatives');
    if (!active || generation !== epoch) return;
    if (!original || !metadata) { feedback('Retry the backend status or assess original inputs first.'); return; }
    const raw = minimum.value.trim(), need = Number(raw);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(need) || need <= 0 || minimum.validity?.badInput
        || (original.request.loan_amnt !== null && need > original.request.loan_amnt)) {
      errors('Enter a positive minimum need no greater than the original requested amount.'); minimum.focus(); return;
    }
    const source = structuredClone(original), key = assessmentKey(source);
    controller = new AbortController(); const job = controller;
    const live = () => active && generation === epoch && controller === job && !job.signal.aborted;
    button.disabled = true; form.setAttribute('aria-busy', 'true'); feedback('Calculating bounded smaller-amount comparisons on FastAPI…');
    try {
      if (!(await current(key)) || !live()) return;
      const request = buildAlternativesRequest(source, metadata, need, crypto.randomUUID());
      const response = await getAlternatives(request, {signal: job.signal, assessment: source});
      if (!live() || !(await current(key)) || !live()) return;
      const retained = await workspace.saveSection?.('alternatives', response, source);
      if (!live() || !(await current(key)) || !live()) return;
      renderAlternatives(document, response, {assessment: source, checkedAt: Date.now()}); state('content');
      feedback(retained ? 'Genuine server comparison ready. It is available to the report while this volatile workspace survives.'
        : 'Genuine server comparison ready. This browser cannot transfer this section across full navigation; the report will label it missing.');
      text('alternatives-announcement', response.alternatives.length + ' smaller-amount comparisons ready. Alternative historical risk was not computed; policy findings are illustrative.');
      byId('alternatives-results').focus({preventScroll: true});
    } catch (error) {
      if (!live()) return;
      feedback(error.code === 'TIMEOUT' ? 'The comparison timed out. Retry; no new result was created.' : readableError(error));
      text('alternatives-announcement', 'The comparison was not completed. No fallback result was generated.');
      if (error.status === 409) { metadata = null; button.disabled = true; text('alternatives-error-message', 'The model or policy context changed. Reassess the original application.'); state('error'); }
      else byId('alternatives-feedback').focus();
    } finally {
      if (controller === job) { controller = null; button.disabled = !original || !metadata; form.removeAttribute('aria-busy'); }
    }
  });
  byId('retry-alternatives').addEventListener('click', load);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && original) current(assessmentKey(original)).catch(() => empty()); });
  const api = {reset() { empty('Workspace cleared. Assess new fictional inputs first.'); minimum.value = ''; errors(); },
    close() { active = false; cancel(); clearTimeout(timer); original = null; metadata = null; clearAlternatives(document); }, ready: null};
  api.ready = load(); return api;
}
