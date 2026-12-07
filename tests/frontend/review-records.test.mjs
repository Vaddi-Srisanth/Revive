import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initNavigation} from '../../frontend/assets/js/navigation.js';
import {confirmReviewDelete, initReviewPage, recordPayload, reviewRequest} from '../../frontend/assets/js/review-records.js';

class Element {
  children = [];
  listeners = {};
  value = '';
  dataset = {};
  setAttribute() {}
  addEventListener(name, callback) { this.listeners[name] = callback; }
  append(...children) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  reset() {}
  querySelector() { return this.children.find(child => Object.hasOwn(child.dataset, 'notes')); }
  fire(event) { this.listeners[event]?.({preventDefault() {}}); }
}

test('validates available fields and builds bounded fictional payloads', () => {
  assert.deepEqual(recordPayload('  Scenario A ', ' test '), {
    applicant_label: 'Scenario A', review_notes: 'test',
  });
  assert.throws(() => recordPayload(' ', ''), /fictional label/);
  assert.throws(() => recordPayload('A', 'x'.repeat(1001)), /notes/);
  assert.throws(() => recordPayload('A', '', 'toString'), /workflow/);
});

test('sends bearer authorization, JSON and an explicit method; handles failures and 204', async () => {
  const payload = recordPayload('Scenario A', '', 'IN_REVIEW');
  await reviewRequest('demo', 'PATCH', '/id', payload, async (url, options) => {
    assert.equal(url, '/api/v1/review-records/id');
    assert.equal(options.method, 'PATCH');
    assert.equal(options.headers.Authorization, 'Bearer demo');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), payload);
    return {ok: true, status: 200, json: async () => payload};
  });
  assert.equal(await reviewRequest('demo', 'DELETE', '/id', undefined,
    async () => ({status: 204})), null);
  await assert.rejects(reviewRequest('demo', 'GET', '', undefined,
    async () => ({status: 503, ok: false, json: async () => ({detail: 'Database unavailable'})})),
  /Database unavailable/);
});

test('controller loads, creates, views, edits and confirms deletion with safe text rendering', async () => {
  const fields = new Map();
  const field = id => {
    if (!fields.has(id)) fields.set(id, new Element());
    return fields.get(id);
  };
  const fakeDocument = {getElementById: field, createElement: () => new Element()};
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const calls = [];
  let saved;
  let confirm = false;
  let broken = false;
  initReviewPage(fakeDocument, {
    confirmDelete: () => confirm,
    request: async (token, method, path, body) => {
      assert.equal(token, 'test token');
      calls.push(method);
      if (broken) throw new Error('Database unavailable');
      if (method === 'POST' || method === 'PATCH') {
        saved = {id: 'fictional-id', workflow_status: 'OPEN', ...body};
      }
      if (method === 'DELETE') saved = undefined;
      if (path.startsWith('?')) return saved ? [saved] : [];
      return saved;
    },
  });
  field('review-token').value = 'test token';
  field('review-access').fire('submit');
  assert.equal(field('review-status').textContent, 'Working...');
  assert.equal(field('review-fields').disabled, true);
  await settle();
  assert.match(field('review-empty').textContent, /No review records/);
  field('applicant-label').value = '<img src=x>';
  field('review-notes').value = '<script>fictional</script>';
  field('review-editor').fire('submit');
  await settle();
  assert.equal(field('review-status').textContent, 'Record saved.');
  const rendered = () => field('review-list').children[0];
  assert.equal(rendered().children[0].textContent, '<img src=x>');
  assert.equal(rendered().children[0].innerHTML, undefined);
  const button = index => rendered().children[2].children[index];
  button(0).fire('click');
  await settle();
  assert.equal(rendered().children[3].textContent, '<script>fictional</script>');
  button(1).fire('click');
  await settle();
  assert.equal(field('editor-heading').textContent, 'Edit record');
  field('workflow-status').value = 'IN_REVIEW';
  field('review-editor').fire('submit');
  await settle();
  assert.equal(rendered().children[1].textContent, 'In review');
  button(2).fire('click');
  assert.equal(calls.includes('DELETE'), false);
  confirm = true;
  button(2).fire('click');
  await settle();
  assert.match(field('review-empty').textContent, /No review records/);
  broken = true;
  field('review-editor').fire('submit');
  await settle();
  assert.equal(field('review-status').textContent, 'Database unavailable');
  assert.deepEqual(calls, ['GET', 'POST', 'GET', 'GET', 'GET', 'PATCH', 'GET', 'DELETE', 'GET', 'POST']);
});

test('unauthenticated users can draft but cannot save, and loading records preserves the draft', async () => {
  const elements = new Map();
  const field = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  field('review-fields').disabled = false;
  field('review-save').disabled = true;
  field('review-editor').reset = () => {
    field('applicant-label').value = '';
    field('review-notes').value = '';
  };
  const calls = [];
  const settle = () => new Promise(resolve => setImmediate(resolve));
  initReviewPage({getElementById: field}, {
    request: async (token, method) => {
      calls.push(method);
      if (token !== 'test token') throw new Error('Unauthorized');
      return [];
    },
  });
  field('applicant-label').value = 'Fictional draft';
  field('review-notes').value = 'Synthetic note';
  field('review-editor').fire('submit');
  assert.deepEqual(calls, []);
  for (const token of ['incorrect', 'test token']) {
    field('review-token').value = token;
    field('review-access').fire('submit');
    await settle();
    assert.equal(field('review-fields').disabled, false);
    assert.equal(field('review-save').disabled, token !== 'test token');
    assert.equal(field('review-save-help').hidden, token === 'test token');
    assert.equal(field('applicant-label').value, 'Fictional draft');
    assert.equal(field('review-notes').value, 'Synthetic note');
  }
  assert.deepEqual(calls, ['GET', 'GET']);
});

test('confirmation dialog uses safe text and defaults to cancel', async () => {
  let close;
  const dialog = {
    returnValue: 'delete',
    addEventListener(event, callback, options) {
      assert.equal(event, 'close');
      assert.equal(options.once, true);
      close = callback;
    },
    showModal() { assert.equal(this.returnValue, ''); },
  };
  const label = {};
  const doc = {getElementById: id => id === 'review-delete-dialog' ? dialog : label};
  const cancelled = confirmReviewDelete(doc, '<img src=x>');
  assert.equal(label.textContent, '<img src=x>');
  close();
  assert.equal(await cancelled, false);
  const confirmed = confirmReviewDelete(doc, 'Fictional scenario A');
  dialog.returnValue = 'delete';
  close();
  assert.equal(await confirmed, true);
});

test('Review Records navigation uses the public overview outside loopback', () => {
  const snapshots = Object.fromEntries(['document', 'location', 'window'].map(
    key => [key, Object.getOwnPropertyDescriptor(globalThis, key)],
  ));
  try {
    const added = [];
    const rail = {};
    const nav = {
      querySelector: selector => selector === '.rail-workspace' ? rail : null,
      insertBefore: (link, before) => added.push({link, before}),
    };
    const values = {
      document: {
        querySelector: selector => selector === '[data-workspace-navigation]' ? nav : null,
        querySelectorAll: () => [],
        getElementById: () => null,
        addEventListener() {},
        createElement: () => new Element(),
      },
      window: {addEventListener() {}},
    };
    for (const [key, value] of Object.entries(values)) {
      Object.defineProperty(globalThis, key, {configurable: true, value});
    }
    for (const hostname of ['example.ngrok-free.dev', 'localhost.example', '127.0.0.1', 'localhost']) {
      Object.defineProperty(globalThis, 'location', {configurable: true, value: {hostname}});
      initNavigation();
    }
    assert.deepEqual(added.map(({link}) => [link.href, link.textContent]), [
      ['/index.html#review-records', 'Review Records overview'],
      ['/index.html#review-records', 'Review Records overview'],
      ['http://127.0.0.1:8001/review-records.html', 'Review Records'],
      ['http://127.0.0.1:8001/review-records.html', 'Review Records'],
    ]);
    assert.ok(added.every(({before}) => before === rail));
  } finally {
    for (const [key, descriptor] of Object.entries(snapshots)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
