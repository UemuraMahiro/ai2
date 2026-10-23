const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('./load-source.cjs');

const model = loadSource('model.ts');
const plain = value => JSON.parse(JSON.stringify(value));
const at = '2026-01-01T00:00:00.123456789Z';
const summary = () => ({
  order_id: 'ORDER-1', resource_type: 'line', request_type: 'create',
  status: 'received', applied_at: at, updated_at: at,
});
const page = items => ({ items, total: items.length, page: 1, page_size: 20 });
const resource = () => ({
  resource_id: 'LINE-1', resource_type: 'line', name: 'current', location: 'Tokyo', plan_name: 'plan',
});

test('F1/F2：検索上限はコードポイント、語数は重複除去前、全体長は空白除去前', () => {
  for (const [input, orders, valid] of [
    ['', true, true], ['😀'.repeat(64), true, true], ['😀'.repeat(65), true, false],
    [' '.repeat(999) + 'a', true, true], [' '.repeat(1000) + 'a', true, false],
    [Array(20).fill('a').join(','), true, true], [Array(21).fill('a').join(','), true, false],
    [' ,'.repeat(30), true, true], ['😀'.repeat(100), false, true],
    ['😀'.repeat(101), false, false], [' '.repeat(100) + 'a', false, false],
  ]) {
    assert.equal(model.validateQuery(input, orders) === '', valid, `orders=${orders}, length=${[...input].length}`);
  }
  for (const character of ['a', '日', '😀']) {
    const input = (character.repeat(49) + ',').repeat(19) + character.repeat(50);
    assert.equal([...input].length, 1000);
    assert.equal(model.validateQuery(input, true), '');
    assert.notEqual(model.validateQuery(input + character, true), '');
  }
});

test('F3：属性の必須・前後空白・1/100/101コードポイント境界', () => {
  for (const [input, valid] of [
    ['', false], [' \t ', false], [' a ', true], ['😀'.repeat(100), true],
    ['😀'.repeat(101), false], ['  ' + '😀'.repeat(100) + '  ', true],
  ]) {
    assert.equal(model.validateFormText(input) === '', valid);
  }
});

test('F1/F2：検索URLは単一項目を1回、選択項目だけを繰り返し指定する', () => {
  const filters = {
    q: ' A,B %_😀 ', resource_type: ['line', 'router'],
    request_type: ['create', 'delete'], status: ['received', 'processing'],
  };
  const params = new URLSearchParams(model.queryString(filters, 3, 50, true));
  assert.deepEqual(params.getAll('q'), [filters.q]);
  assert.deepEqual(params.getAll('page'), ['3']);
  assert.deepEqual(params.getAll('page_size'), ['50']);
  assert.deepEqual(params.getAll('resource_type'), ['line', 'router']);
  assert.deepEqual(params.getAll('request_type'), ['create', 'delete']);
  assert.deepEqual(params.getAll('status'), ['received', 'processing']);
  const inventory = new URLSearchParams(model.queryString(filters, 1, 100, false));
  assert.equal(inventory.has('status'), false);
  assert.equal(inventory.has('request_type'), false);
  const copied = model.copyFilters(filters);
  copied.resource_type.push('line');
  copied.status.length = 0;
  assert.equal(filters.resource_type.length, 2);
  assert.equal(filters.status.length, 2);
});

test('F1/F2/F4/F6：ページ応答の不正値を空の成功結果として扱わない', () => {
  const parsers = [model.parseOrders, model.parseResources, model.parseActivity];
  const invalid = [
    { total: -1 }, { total: 0.5 }, { total: '0' }, { total: Number.MAX_SAFE_INTEGER + 1 },
    { page: 0 }, { page: 1.5 }, { page: '1' }, { page_size: 10 }, { page_size: '20' },
    { items: null }, { items: {} },
  ];
  for (const parse of parsers) {
    assert.deepEqual(plain(parse(page([]))), page([]));
    for (const patch of invalid) {
      assert.throws(() => parse({ ...page([]), ...patch }), /INVALID_RESPONSE/);
    }
  }
  assert.throws(() => model.parseResourceDetail({ resource: resource(), orders: { ...page([]), page: 0 } }), /INVALID_RESPONSE/);
});

test('F1/F3：申込詳細・状態履歴・未割当ID・日本時間の秒単位表示', () => {
  const order = {
    ...summary(), resource_id: null,
    detail: { before: null, after: { name: 'new', location: 'Tokyo', plan_name: 'plan' }, changed_fields: [] },
    status_history: [{ status: 'received', occurred_at: at }],
  };
  assert.deepEqual(plain(model.parseOrder({ order })), order);
  assert.throws(() => model.parseOrder({ order: { ...order, status: 'unknown' } }), /INVALID_RESPONSE/);
  assert.throws(() => model.parseOrder({ order: { ...order, updated_at: 'invalid' } }), /INVALID_RESPONSE/);
  assert.throws(() => model.parseOrder({ order: { ...order, detail: null } }), /INVALID_RESPONSE/);
  assert.throws(() => model.parseOrder({ order: { ...order, status_history: [{ status: 'unknown', occurred_at: at }] } }), /INVALID_RESPONSE/);
  const displayed = model.formatDate('2026-01-01T15:04:05.987654321Z');
  assert.match(displayed, /2026.01.02/);
  assert.match(displayed, /00:04:05$/);
  assert.equal(displayed.includes('987'), false);
});

test('F4：現在の台帳属性と申込当時の属性を別々に解釈する', () => {
  const detail = { resource: resource(), orders: page([summary()]) };
  assert.deepEqual(plain(model.parseResourceDetail(detail)), detail);
  const router = { resource_id: 'R-1', resource_type: 'router', name: 'router', location: 'Osaka', model_name: 'model' };
  assert.deepEqual(plain(model.parseResources(page([router]))), page([router]));
  assert.throws(() => model.parseResources(page([{ ...router, model_name: null }])), /INVALID_RESPONSE/);
  assert.throws(() => model.parseResources(page([{ ...resource(), resource_type: 'unknown' }])), /INVALID_RESPONSE/);
});

test('F5/F6：件数・状態・イベント位置を読み取り、不正応答を通知対象にする', () => {
  const item = { ...summary(), resource_id: '' };
  delete item.applied_at;
  const dashboard = { counts: { received: 7, processing: 2 }, items: [item] };
  assert.deepEqual(plain(model.parseDashboard(dashboard)), dashboard);
  assert.throws(() => model.parseDashboard({ ...dashboard, counts: { received: '7', processing: 2 } }), /INVALID_RESPONSE/);
  assert.throws(() => model.parseDashboard({ ...dashboard, items: null }), /INVALID_RESPONSE/);
  const event = {
    order_id: 'O-1', resource_id: '', resource_type: 'line', request_type: 'create',
    status: 'received', occurred_at: at, event_index: 0,
  };
  assert.deepEqual(plain(model.parseActivity(page([event]))), page([event]));
  for (const event_index of [-1, 0.5, '0', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => model.parseActivity(page([{ ...event, event_index }])), /INVALID_RESPONSE/);
  }
});
