const ROOT = '/api/v1/review-records';
const PAGE_SIZE = 25;
const WORKFLOW = {OPEN: 'Open', IN_REVIEW: 'In review', CLOSED: 'Closed'};

export function recordPayload(label, notes, workflow) {
  const applicant_label = label.trim();
  const review_notes = notes.trim();
  if (!applicant_label || applicant_label.length > 64 || review_notes.length > 1000) {
    throw new Error('Enter a fictional label of 1-64 characters and notes up to 1,000 characters.');
  }
  if (workflow !== undefined && !Object.hasOwn(WORKFLOW, workflow)) {
    throw new Error('Choose a valid workflow status.');
  }
  return workflow === undefined ? {applicant_label, review_notes} :
    {applicant_label, review_notes, workflow_status: workflow};
}

export async function reviewRequest(token, method, path = '', data, fetcher = fetch) {
  const headers = {Authorization: `Bearer ${token}`};
  const options = {
    method, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
  };
  if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetcher(ROOT + path, options);
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) {
    throw new Error(typeof result.detail === 'string' ? result.detail : 'Check the request fields.');
  }
  return result;
}

export function renderRecords(container, records, actions, doc = document) {
  container.replaceChildren();
  for (const record of records) {
    const item = doc.createElement('li');
    const label = doc.createElement('strong');
    label.textContent = record.applicant_label;
    const status = doc.createElement('p');
    status.textContent = WORKFLOW[record.workflow_status];
    const controls = doc.createElement('div');
    controls.className = 'button-row';
    for (const [name, handler] of Object.entries(actions)) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'button button-secondary button-small';
      button.textContent = name;
      button.setAttribute('aria-label', `${name} ${record.applicant_label}`);
      button.addEventListener('click', () => handler(record.id, record.applicant_label, item));
      controls.append(button);
    }
    item.append(label, status, controls);
    container.append(item);
  }
}

export function confirmReviewDelete(doc, name) {
  const dialog = doc.getElementById('review-delete-dialog');
  doc.getElementById('review-delete-label').textContent = name;
  dialog.returnValue = '';
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'delete'), {once: true});
    dialog.showModal();
  });
}

export function initReviewPage(doc = document, {
  request = reviewRequest,
  confirmDelete = name => confirmReviewDelete(doc, name),
} = {}) {
  const byId = id => doc.getElementById(id);
  const access = byId('review-access');
  if (!access) return;
  const fieldset = byId('review-fields');
  const editor = byId('review-editor');
  const save = byId('review-save');
  const saveHelp = byId('review-save-help');
  const list = byId('review-list');
  const empty = byId('review-empty');
  const announce = byId('review-status');
  const prev = byId('review-previous');
  const next = byId('review-next');
  const cancel = byId('review-cancel');
  const label = byId('applicant-label');
  const notes = byId('review-notes');
  const workflow = byId('workflow-status');
  let token = '';
  let selected = null;
  let offset = 0;
  let hasNext = false;
  let unlocked = false;
  let busy = false;

  function resetEditor() {
    selected = null;
    editor.reset();
    byId('editor-heading').textContent = 'Create a record';
    byId('workflow-field').hidden = true;
    cancel.hidden = true;
  }

  async function perform(operation) {
    if (busy) return;
    busy = true;
    fieldset.disabled = prev.disabled = next.disabled = true;
    list.inert = true;
    announce.textContent = 'Working...';
    try {
      announce.textContent = await operation();
    } catch (error) {
      announce.textContent = error.message || 'Could not reach the local Review Records service.';
    } finally {
      busy = false;
      list.inert = false;
      fieldset.disabled = false;
      save.disabled = !unlocked;
      saveHelp.hidden = unlocked;
      prev.disabled = !unlocked || offset === 0;
      next.disabled = !unlocked || !hasNext || offset >= 10000;
    }
  }

  const call = (method, path, body) => request(token, method, path, body);
  const actions = {
    View: (id, _, item) => perform(async () => {
      const record = await call('GET', `/${id}`);
      let detail = item.querySelector('p[data-notes]');
      if (!detail) {
        detail = doc.createElement('p');
        detail.dataset.notes = '';
        item.append(detail);
      }
      detail.textContent = record.review_notes || 'No review notes.';
      return 'Record loaded.';
    }),
    Edit: id => perform(async () => {
      const record = await call('GET', `/${id}`);
      selected = record.id;
      label.value = record.applicant_label;
      notes.value = record.review_notes;
      workflow.value = record.workflow_status;
      byId('editor-heading').textContent = 'Edit record';
      byId('workflow-field').hidden = false;
      cancel.hidden = false;
      return 'Record loaded for editing.';
    }),
    Delete: async (id, name) => {
      if (!busy && await confirmDelete(name)) {
        return perform(async () => {
          await call('DELETE', `/${id}`);
          if (selected === id) resetEditor();
          await load(offset);
          return 'Record deleted.';
        });
      }
    },
  };

  async function load(start) {
    let rows = await call('GET', `?limit=${PAGE_SIZE + 1}&offset=${start}`);
    while (!rows.length && start > 0) {
      start -= PAGE_SIZE;
      rows = await call('GET', `?limit=${PAGE_SIZE + 1}&offset=${start}`);
    }
    offset = start;
    hasNext = rows.length > PAGE_SIZE;
    renderRecords(list, rows.slice(0, PAGE_SIZE), actions, doc);
    empty.textContent = rows.length ? '' : 'No review records yet.';
  }

  access.addEventListener('submit', event => {
    event.preventDefault();
    perform(async () => {
      token = byId('review-token').value.trim();
      byId('review-token').value = '';
      unlocked = false;
      if (selected !== null) resetEditor();
      list.replaceChildren();
      empty.textContent = 'Enter the local access token to load records.';
      await load(0);
      unlocked = true;
      return 'Review records loaded.';
    });
  });
  editor.addEventListener('submit', event => {
    event.preventDefault();
    if (!unlocked) return;
    perform(async () => {
      const editing = selected !== null;
      const payload = recordPayload(label.value, notes.value, editing ? workflow.value : undefined);
      await call(editing ? 'PATCH' : 'POST', editing ? `/${selected}` : '', payload);
      resetEditor();
      try {
        await load(editing ? offset : 0);
      } catch {
        return 'Record saved. Reload records to refresh the list.';
      }
      return 'Record saved.';
    });
  });
  cancel.addEventListener('click', resetEditor);
  prev.addEventListener('click', () => perform(async () => {
    await load(Math.max(0, offset - PAGE_SIZE));
    return 'Previous page loaded.';
  }));
  next.addEventListener('click', () => perform(async () => {
    await load(offset + PAGE_SIZE);
    return 'Next page loaded.';
  }));
}

if (typeof document !== 'undefined') initReviewPage();
