import test from 'node:test';
import assert from 'node:assert/strict';
import axiosApi from '../src/features/auth/interceptor.js';
import { useEntryStore } from '../src/store/entries.js';

// Replace the HTTP adapter: no network, we only check URLs, payloads and store updates.
const calls = [];
let handler = () => ({ status: 200, data: { success: true, data: {} } });
axiosApi.defaults.adapter = async (config) => {
  calls.push({ method: config.method, url: config.url, params: config.params, data: config.data ? JSON.parse(config.data) : undefined });
  const r = handler(config);
  const res = { data: r.data, status: r.status, statusText: '', headers: {}, config };
  if (r.status >= 400) { const e = new Error('http ' + r.status); e.response = res; e.config = config; e.isAxiosError = true; throw e; }
  return res;
};
const E = (o) => ({ _id: 'e1', key: 'meno', headword: 'meno', homograph: 1, senses: [], ...o });

test('fetchEntries stores page info and appends', async () => {
  handler = () => ({ status: 200, data: { success: true, total: 3, page: 1, pages: 2, data: [E({ _id: 'a' }), E({ _id: 'b' })] } });
  const r = await useEntryStore.getState().fetchEntries({ q: 'meno', page: 1, limit: 2 });
  assert.equal(r.success, true);
  assert.equal(calls.at(-1).url, '/api/entries');
  assert.deepEqual(calls.at(-1).params, { q: 'meno', page: 1, limit: 2 });
  assert.equal(useEntryStore.getState().entries.length, 2);
  handler = () => ({ status: 200, data: { success: true, total: 3, page: 2, pages: 2, data: [E({ _id: 'c' })] } });
  await useEntryStore.getState().fetchEntries({ q: 'meno', page: 2, limit: 2, append: true });
  assert.equal(useEntryStore.getState().entries.length, 3);
});

test('addEntry: 409 gives conflict + existing entries, newHomograph is sent on request', async () => {
  const existing = [E({ _id: 'x1', senses: [{ _id: 's1', meaning: 'dents', language: ['H131'] }] })];
  handler = () => ({ status: 409, data: { success: false, message: 'exists', data: existing } });
  const payload = { headword: 'meno', senses: [{ meaning: 'age', language: ['H131'] }] };
  const r = await useEntryStore.getState().addEntry(payload);
  assert.equal(r.success, false);
  assert.equal(r.conflict, true);
  assert.equal(r.existing[0]._id, 'x1');
  assert.equal(calls.at(-1).data.newHomograph, undefined);
  handler = () => ({ status: 201, data: { success: true, data: E({ _id: 'x2', homograph: 2 }) } });
  const r2 = await useEntryStore.getState().addEntry(payload, { newHomograph: true });
  assert.equal(r2.success, true);
  assert.equal(calls.at(-1).data.newHomograph, true);
});

test('addSense / updateSense / deleteSense hit the right URLs and refresh the list', async () => {
  useEntryStore.setState({ entries: [E({ _id: 'e1' })], selectedEntry: E({ _id: 'e1' }) });
  handler = () => ({ status: 201, data: { success: true, data: E({ _id: 'e1', senses: [{ _id: 's1', meaning: 'dents', language: ['H131'] }] }) } });
  await useEntryStore.getState().addSense('e1', { meaning: 'dents', language: ['H131'] });
  assert.equal(calls.at(-1).method, 'post');
  assert.equal(calls.at(-1).url, '/api/entries/e1/senses');
  assert.equal(useEntryStore.getState().selectedEntry.senses.length, 1);
  await useEntryStore.getState().updateSense('e1', 's1', { meaning: 'dent' });
  assert.equal(calls.at(-1).url, '/api/entries/e1/senses/s1');
  assert.equal(calls.at(-1).method, 'put');
  handler = () => ({ status: 400, data: { success: false, message: 'Cannot remove the last sense of an entry' } });
  const r = await useEntryStore.getState().deleteSense('e1', 's1');
  assert.equal(calls.at(-1).method, 'delete');
  assert.equal(r.success, false);
  assert.match(r.message, /last sense/);
});

test('findByHeadwords returns only exact-key hits and fails loudly on a network error', async () => {
  handler = (c) => ({ status: 200, data: { success: true, data: [E({ _id: 'p', key: c.params.q + 'ta', headword: c.params.q + 'ta' }), E({ _id: 'q', key: c.params.q, headword: c.params.q })] } });
  const m = await useEntryStore.getState().findByHeadwords(['Meno', 'meno', 'kutu'], (s) => s.toLowerCase());
  assert.deepEqual([...m.keys()].sort(), ['kutu', 'meno']);
  assert.equal(m.get('meno')[0]._id, 'q');
  handler = () => ({ status: 500, data: { success: false, message: 'boom' } });
  await assert.rejects(() => useEntryStore.getState().findByHeadwords(['meno'], (s) => s));
});
