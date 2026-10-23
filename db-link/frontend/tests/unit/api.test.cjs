const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('./load-source.cjs');

test('共通：新しい読込開始で前要求を中止し、古い完了処理は新要求を消さない', () => {
  const { RequestSlot } = loadSource('api.ts');
  const slot = new RequestSlot();
  const first = slot.begin();
  const second = slot.begin();
  assert.equal(first.controller.signal.aborted, true);
  assert.equal(slot.current(first), false);
  assert.equal(slot.current(second), true);
  slot.finish(first);
  assert.equal(slot.current(second), true);
  slot.finish(second);
  assert.equal(slot.current(second), false);
  const third = slot.begin();
  slot.cancel();
  assert.equal(third.controller.signal.aborted, true);
  assert.equal(slot.current(third), false);
});

test('F1/F3：通信例外は結果未確認とし、同一要求を自動再送しない', async () => {
  let calls = 0;
  const api = loadSource('api.ts', {
    document: { querySelector: () => ({ content: 'test-token' }) },
    fetch: async () => { calls++; throw new Error('offline'); },
  });
  await assert.rejects(api.request(new api.RequestSlot().begin(), '/api/orders', { method: 'POST' }),
    error => error.code === 'UNCONFIRMED');
  assert.equal(calls, 1);
});

test('共通：10秒で打切り、成否未確認を通知し要求を中止する', async () => {
  let callback;
  let delay;
  let cleared = false;
  const api = loadSource('api.ts', {
    document: { querySelector: () => null },
    fetch: () => new Promise(() => {}),
    setTimeout(fn, ms) { callback = fn; delay = ms; return 1; },
    clearTimeout(id) { assert.equal(id, 1); cleared = true; },
  });
  const ticket = new api.RequestSlot().begin();
  const result = api.request(ticket, '/api/orders');
  assert.equal(delay, 10_000);
  callback();
  await assert.rejects(result, error => error.code === 'UNCONFIRMED');
  assert.equal(ticket.controller.signal.aborted, true);
  assert.equal(cleared, true);
});

test('共通：応答JSON不正とサーバーエラーを成功値に置き換えない', async () => {
  for (const [response, code] of [
    [{ ok: true, json: async () => { throw new Error('invalid JSON'); } }, 'INVALID_RESPONSE'],
    [{ ok: false, json: async () => ({ error: { code: 'DATA_WRITE_FAILED' } }) }, 'DATA_WRITE_FAILED'],
    [{ ok: false, json: async () => ({ unexpected: true }) }, 'INVALID_RESPONSE'],
  ]) {
    const api = loadSource('api.ts', {
      document: { querySelector: () => null }, fetch: async () => response,
    });
    await assert.rejects(api.request(new api.RequestSlot().begin(), '/api/orders'), error => error.code === code);
  }
});

test('F3：POSTのCSRF・冪等キー・本文とキャッシュ禁止を保持する', async () => {
  const payload = { resource_type: 'line', request_type: 'create', resource_id: null };
  let call;
  const api = loadSource('api.ts', {
    document: { querySelector: () => ({ content: 'test-token' }) },
    fetch: async (path, options) => { call = { path, options }; return { ok: true, json: async () => ({ order: {} }) }; },
  });
  const ticket = new api.RequestSlot().begin();
  await api.request(ticket, '/api/orders', {
    method: 'POST', body: payload, headers: { 'Idempotency-Key': 'test-key' },
  });
  assert.equal(call.path, '/api/orders');
  assert.equal(call.options.cache, 'no-store');
  assert.equal(call.options.credentials, 'same-origin');
  assert.equal(call.options.redirect, 'error');
  assert.equal(call.options.signal, ticket.controller.signal);
  assert.equal(call.options.headers['X-CSRF-Token'], 'test-token');
  assert.equal(call.options.headers['Idempotency-Key'], 'test-key');
  assert.equal(call.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(call.options.body), payload);
});
