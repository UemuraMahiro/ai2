const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('../unit/load-source.cjs');

class Element {
  constructor(tag, text = '') {
    this.tag = tag;
    this.textContent = text;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.classList = { add: () => {} };
  }
  append(...nodes) { this.children.push(...nodes); }
  insertBefore(node, before) {
    const index = this.children.indexOf(before);
    this.children.splice(index < 0 ? this.children.length : index, 0, node);
    node.parent = this;
  }
  replaceChildren(...nodes) {
    this.children = [...nodes];
    for (const node of nodes) node.parent = this;
  }
  querySelector(selector) {
    return all(this).slice(1).find(node => selector.startsWith('#')
      ? node.id === selector.slice(1) : node.tag === selector) ?? null;
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this);
  }
  showModal() { this.open = true; }
  close() { this.open = false; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  fire(name, event = {}) {
    for (const listener of this.listeners.get(name) ?? []) listener({ preventDefault() {}, ...event });
  }
}

function all(root) { return [root, ...root.children.flatMap(all)]; }
function fullText(root) { return all(root).map(node => node.textContent).join(' '); }
function find(root, predicate) {
  const result = all(root).find(predicate);
  assert.ok(result, 'Expected screen element missing');
  return result;
}
async function settle() { await new Promise(resolve => setTimeout(resolve, 0)); }
function assertRoute(actual, expected) {
  assert.ok(actual, 'Expected navigation route missing');
  assert.equal(actual.screen, expected.screen);
  assert.equal(actual.id, expected.id);
}

function setup() {
  const main = new Element('main');
  const storage = new Map([['db-link.page-size', '20']]);
  const requests = [];
  const postRequests = [];
  const featureNavigations = [];
  const orderNavigations = [];
  const document = {
    createElement: tag => new Element(tag),
    createTextNode: text => new Element('#text', text),
    querySelector: selector => selector === 'meta[name="csrf-token"]' ? null : null,
  };
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  const fetch = async (path, options = {}) => {
    requests.push(path);
    const url = new URL(path, 'http://127.0.0.1:8765');
    const pageSize = Number(url.searchParams.get('page_size') ?? 20);
    const page = Number(url.searchParams.get('page') ?? 1);
    let body;
    if (url.pathname === '/api/orders' && options.method === 'POST') {
      const payload = JSON.parse(options.body);
      postRequests.push({ method: options.method, payload, headers: options.headers });
      const after = payload.resource_type === 'line'
        ? { name: 'new-line', location: 'Tokyo', plan_name: 'standard' }
        : { name: 'new-router', location: 'Tokyo', model_name: 'standard' };
      body = {
        order: {
          order_id: `ORDER-CREATED-${payload.resource_type.toUpperCase()}`,
          resource_id: payload.resource_id,
          resource_type: payload.resource_type,
          request_type: payload.request_type,
          status: 'received',
          applied_at: '2026-10-26T01:00:00Z',
          updated_at: '2026-10-26T01:00:00Z',
          detail: {
            before: null,
            after,
            changed_fields: [],
          },
          status_history: [{ status: 'received', occurred_at: '2026-10-26T01:00:00Z' }],
        },
      };
    } else if (url.pathname === '/api/resources') {
      const items = url.searchParams.get('resource_type') === 'router'
        ? [
            {
              resource_id: 'ROUTER-1', resource_type: 'router', name: 'router-name',
              location: 'Tokyo', model_name: 'standard',
            },
            {
              resource_id: 'ROUTER-2', resource_type: 'router', name: 'router-two',
              location: 'Osaka', model_name: 'premium',
            },
          ]
        : [
            {
              resource_id: 'LINE-1', resource_type: 'line', name: 'line-name',
              location: 'Tokyo', plan_name: 'standard',
            },
            {
              resource_id: 'LINE-2', resource_type: 'line', name: 'line-two',
              location: 'Osaka', plan_name: 'premium',
            },
          ];
      body = {
        items,
        total: 51, page, page_size: pageSize,
      };
    } else if (url.pathname === '/api/resources/LINE-1') {
      body = {
        resource: {
          resource_id: 'LINE-1', resource_type: 'line', name: 'line-name',
          location: 'Tokyo', plan_name: 'standard',
        },
        orders: {
          items: [{
            order_id: 'ORDER-1', resource_type: 'line', request_type: 'change',
            status: 'received', applied_at: '2026-10-26T01:00:00Z',
            updated_at: '2026-10-26T01:00:00Z',
          }],
          total: 1, page: 1, page_size: pageSize,
        },
      };
    } else if (url.pathname === '/api/resources/ROUTER-1') {
      body = {
        resource: {
          resource_id: 'ROUTER-1', resource_type: 'router', name: 'router-name',
          location: 'Tokyo', model_name: 'standard',
        },
        orders: {
          items: [{
            order_id: 'ORDER-ROUTER-1', resource_type: 'router', request_type: 'change',
            status: 'received', applied_at: '2026-10-26T01:00:00Z',
            updated_at: '2026-10-26T01:00:00Z',
          }],
          total: 1, page: 1, page_size: pageSize,
        },
      };
    } else if (url.pathname === '/api/activity') {
      body = {
        items: [{
          order_id: 'ORDER-1', status: 'received', resource_id: 'LINE-1',
          resource_type: 'line', request_type: 'change',
          occurred_at: '2026-10-26T01:00:00Z', event_index: 0,
        }],
        total: 1, page: 1, page_size: pageSize,
      };
    } else if (url.pathname === '/api/dashboard') {
      body = {
        counts: { received: 3, processing: 2 },
        items: [1, 2, 3, 4, 5].map(index => ({
          order_id: `ORDER-DEMO-${String(index).padStart(4, '0')}`,
          resource_id: `LINE-${index}`,
          resource_type: 'line',
          request_type: 'create',
          status: index % 2 === 0 ? 'processing' : 'received',
          updated_at: `2026-10-26T01:0${index}:00Z`,
        })),
      };
    } else {
      throw new Error(`Unexpected integration request: ${path}`);
    }
    return { ok: true, json: async () => body };
  };
  const { FeatureScreens } = loadSource('feature-screens.ts', {
    document, localStorage, fetch, crypto: { randomUUID: () => '00000000-0000-4000-8000-000000000099' },
  });
  const screens = new FeatureScreens(main,
    route => featureNavigations.push(route),
    (id, returnTo) => orderNavigations.push({ id, returnTo }));
  return { main, screens, requests, postRequests, featureNavigations, storage, orderNavigations };
}

test('F7設定を保存後に開いたF2/F4/F6一覧へ適用し、F5の固定件数には適用しない', async () => {
  const state = setup();
  state.screens.render({ screen: 'lines', id: null });
  await settle();
  assert.match(state.requests.at(-1), /page_size=20/);

  const query = find(state.main, node => node.id === 'lines-query');
  query.value = 'LINE-1';
  query.fire('input');
  find(state.main, node => node.tag === 'form').fire('submit');
  await settle();
  assert.match(state.requests.at(-1), /q=LINE-1/);
  find(state.main, node => node.tag === 'button' && node.textContent === '次へ').fire('click');
  await settle();
  assert.match(state.requests.at(-1), /page=2/);

  state.screens.render({ screen: 'settings', id: null });
  find(state.main, node => node.tag === 'input' && node.value === '50').fire('change');
  find(state.main, node => node.tag === 'form').fire('submit');
  assert.equal(state.storage.get('db-link.page-size'), '50');
  assert.equal(state.screens.preferredPageSize(), 50);

  state.screens.routeChanged();
  state.screens.render({ screen: 'lines', id: null });
  await settle();
  const lineListRequest = new URL(state.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(lineListRequest.pathname, '/api/resources');
  assert.equal(lineListRequest.searchParams.get('q'), 'LINE-1');
  assert.equal(lineListRequest.searchParams.get('page'), '1');
  assert.equal(lineListRequest.searchParams.get('page_size'), '50');

  state.screens.routeChanged();
  state.screens.render({ screen: 'resource-detail', id: 'LINE-1' });
  await settle();
  assert.match(state.requests.at(-1), /^\/api\/resources\/LINE-1\?page=1&page_size=50$/);
  find(state.main, node => node.tag === 'a' && node.textContent === 'ORDER-1').fire('click');
  assert.deepEqual(state.orderNavigations.at(-1), {
    id: 'ORDER-1', returnTo: { screen: 'resource-detail', id: 'LINE-1' },
  });

  state.screens.routeChanged();
  state.screens.render({ screen: 'activity', id: null });
  await settle();
  assert.match(state.requests.at(-1), /\/api\/activity\?page=1&page_size=50$/);
  find(state.main, node => node.tag === 'a' && node.textContent === 'ORDER-1').fire('click');
  assert.deepEqual(state.orderNavigations.at(-1), {
    id: 'ORDER-1', returnTo: { screen: 'activity', id: null },
  });

  state.screens.routeChanged();
  state.screens.render({ screen: 'dashboard', id: null });
  await settle();
  assert.equal(state.requests.at(-1), '/api/dashboard');
});

test('F7の100件設定をルーター一覧・F4・F6へ適用し、F5の固定件数には追加しない', async () => {
  const state = setup();
  state.screens.render({ screen: 'settings', id: null });
  find(state.main, node => node.tag === 'input' && node.value === '100').fire('change');
  find(state.main, node => node.tag === 'form').fire('submit');
  assert.equal(state.storage.get('db-link.page-size'), '100');
  assert.equal(state.screens.preferredPageSize(), 100);

  state.screens.routeChanged();
  state.screens.render({ screen: 'routers', id: null });
  await settle();
  const routerListRequest = new URL(state.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(routerListRequest.pathname, '/api/resources');
  assert.equal(routerListRequest.searchParams.get('resource_type'), 'router');
  assert.equal(routerListRequest.searchParams.get('page_size'), '100');

  state.screens.routeChanged();
  state.screens.render({ screen: 'resource-detail', id: 'ROUTER-1' });
  await settle();
  assert.match(state.requests.at(-1), /^\/api\/resources\/ROUTER-1\?page=1&page_size=100$/);

  state.screens.routeChanged();
  state.screens.render({ screen: 'activity', id: null });
  await settle();
  assert.match(state.requests.at(-1), /\/api\/activity\?page=1&page_size=100$/);

  state.screens.routeChanged();
  state.screens.render({ screen: 'dashboard', id: null });
  await settle();
  assert.equal(state.requests.at(-1), '/api/dashboard');
});

test('F2選択ダイアログからF3へ戻ると、入力内容を保持して対象リソースを確定できる', async () => {
  for (const [kind, firstID, secondID] of [
    ['line', 'LINE-1', 'LINE-2'],
    ['router', 'ROUTER-1', 'ROUTER-2'],
  ]) {
    const state = setup();
    state.screens.render({ screen: 'change', id: null });
    find(state.main, node => node.id === `change-resource-type-${kind}`).fire('change');
    find(state.main, node => node.id === 'select-resource').fire('click');
    await settle();
    const firstPickerRequest = new URL(state.requests.at(-1), 'http://127.0.0.1:8765');
    assert.equal(firstPickerRequest.pathname, '/api/resources');
    assert.equal(firstPickerRequest.searchParams.get('resource_type'), kind);

    function chooseResource(id) {
      const row = all(state.main).find(node => node.tag === 'tr' && fullText(node).includes(id));
      assert.ok(row, `Resource ${id} missing from F2 picker`);
      find(row, node => node.tag === 'button' && node.textContent === '選択').fire('click');
    }

    chooseResource(firstID);
    for (const [field, value] of [
      ['name', 'user-entered-name'],
      ['location', 'user-entered-location'],
      ['detail', 'user-entered-detail'],
    ]) {
      const input = find(state.main, node => node.id === `change-${field}`);
      input.value = value;
      input.fire('input');
    }
    find(state.main, node => node.tag === 'button' && node.textContent === '対象を変更').fire('click');
    await settle();
    const secondPickerRequest = new URL(state.requests.at(-1), 'http://127.0.0.1:8765');
    assert.equal(secondPickerRequest.searchParams.get('resource_type'), kind);
    chooseResource(secondID);

    for (const [field, value] of [
      ['name', 'user-entered-name'],
      ['location', 'user-entered-location'],
      ['detail', 'user-entered-detail'],
    ]) {
      assert.equal(find(state.main, node => node.id === `change-${field}`).value, value);
    }
    find(state.main, node => node.tag === 'form').fire('submit');
    const confirmation = all(state.main);
    assert.ok(confirmation.some(node =>
      node.tag === 'p' && node.textContent === `リソースID: ${secondID}`));
    for (const [label, value] of [
      [kind === 'line' ? '回線名' : '機器名', 'user-entered-name'],
      ['設置場所', 'user-entered-location'],
      [kind === 'line' ? 'プラン名' : '機種名', 'user-entered-detail'],
    ]) {
      const row = confirmation.find(node =>
        node.tag === 'tr' && node.children[0]?.textContent === label);
      assert.ok(row, `Expected confirmation row for ${label}`);
      assert.equal(row.children[2]?.textContent, value, `${label} confirmation value`);
    }
    assert.equal(state.postRequests.length, 0);
  }
});

test('F5は受付中・処理中の5件を表示し、選択をF1詳細へ渡す', async () => {
  const state = setup();
  state.screens.render({ screen: 'dashboard', id: null });
  await settle();
  assert.equal(state.requests.at(-1), '/api/dashboard');
  const links = all(state.main).filter(node => node.tag === 'a' && node.textContent.startsWith('ORDER-DEMO-'));
  const expectedOrderIDs = [
    'ORDER-DEMO-0001',
    'ORDER-DEMO-0002',
    'ORDER-DEMO-0003',
    'ORDER-DEMO-0004',
    'ORDER-DEMO-0005',
  ];
  assert.deepEqual(links.map(link => link.textContent), expectedOrderIDs);
  assert.match(fullText(state.main), /3件/);
  assert.match(fullText(state.main), /2件/);
  for (const [index, link] of links.entries()) {
    link.fire('click');
    assert.deepEqual(state.orderNavigations.at(-1), {
      id: expectedOrderIDs[index],
      returnTo: { screen: 'dashboard', id: null },
    });
  }
});

test('F2一覧からF4詳細へ進み、関連オーダーをF1詳細へ渡して一覧へ戻れる', async () => {
  for (const [screen, resourceID, resourceName, orderID] of [
    ['lines', 'LINE-1', 'line-name', 'ORDER-1'],
    ['routers', 'ROUTER-1', 'router-name', 'ORDER-ROUTER-1'],
  ]) {
    const state = setup();
    state.screens.render({ screen, id: null });
    await settle();

    find(state.main, node => node.tag === 'a' && node.textContent === resourceID).fire('click');
    const detailRoute = { screen: 'resource-detail', id: resourceID };
    assertRoute(state.featureNavigations.at(-1), detailRoute);

    state.screens.routeChanged();
    state.screens.render(detailRoute);
    await settle();
    assert.match(state.requests.at(-1), new RegExp(`^/api/resources/${resourceID}\\?`));
    assert.match(fullText(state.main), new RegExp(resourceName));

    find(state.main, node => node.tag === 'a' && node.textContent === orderID).fire('click');
    assert.deepEqual(state.orderNavigations.at(-1), {
      id: orderID,
      returnTo: detailRoute,
    });

    find(state.main, node => node.tag === 'button' && node.textContent === '一覧へ戻る').fire('click');
    assertRoute(state.featureNavigations.at(-1), { screen, id: null });
  }
});

test('F2の回線・ルーター一覧からF3へ進み、種別未選択を保ってキャンセル時に戻れる', async () => {
  for (const origin of ['lines', 'routers']) {
    const state = setup();
    const originRoute = { screen: origin, id: null };
    state.screens.setFormReturnRoute(originRoute);
    state.screens.render(originRoute);
    await settle();

    find(state.main, node => node.tag === 'button' && node.textContent === '新規申込').fire('click');
    const newOrderRoute = { screen: 'new', id: null };
    assertRoute(state.featureNavigations.at(-1), newOrderRoute);

    state.screens.routeChanged();
    state.screens.render(newOrderRoute);
    assert.equal(find(state.main, node => node.id === 'new-resource-type-line').checked, false);
    assert.equal(find(state.main, node => node.id === 'new-resource-type-router').checked, false);

    find(state.main, node => node.tag === 'button' && node.textContent === 'キャンセル').fire('click');
    assertRoute(state.featureNavigations.at(-1), originRoute);
    assert.equal(state.postRequests.length, 0);
  }
});

test('F3申込成功の結果から対応するF1オーダー詳細へ移動できる', async () => {
  for (const [kind, detailValue, expectedAttributes] of [
    ['line', 'standard', { name: 'new-line', location: 'Tokyo', plan_name: 'standard' }],
    ['router', 'standard', { name: 'new-router', location: 'Tokyo', model_name: 'standard' }],
  ]) {
    const state = setup();
    state.screens.render({ screen: 'new', id: null });
    find(state.main, node => node.id === `new-resource-type-${kind}`).fire('change');
    for (const [field, value] of [
      ['name', expectedAttributes.name],
      ['location', 'Tokyo'],
      ['detail', detailValue],
    ]) {
      const input = find(state.main, node => node.id === `new-${field}`);
      input.value = value;
      input.fire('input');
    }
    find(state.main, node => node.tag === 'form').fire('submit');

    find(state.main, node => node.tag === 'button' && node.textContent === '申込を確定').fire('click');
    await settle();
    assert.equal(state.postRequests.length, 1);
    assert.deepEqual(state.postRequests[0].payload, {
      resource_type: kind,
      request_type: 'create',
      resource_id: null,
      attributes: expectedAttributes,
    });

    find(state.main, node => node.tag === 'a' && node.textContent === 'オーダー詳細を確認').fire('click');
    assert.deepEqual(state.orderNavigations.at(-1), {
      id: `ORDER-CREATED-${kind.toUpperCase()}`,
      returnTo: { screen: 'new', id: null },
    });
  }
});

test('F2からF3廃止申込へ対象を選ぶと、回線・ルーターの現在属性を確認できる', async () => {
  for (const [kind, resourceID, resourceName, resourceDetail] of [
    ['line', 'LINE-1', 'line-name', 'standard'],
    ['router', 'ROUTER-1', 'router-name', 'standard'],
  ]) {
    const state = setup();
    state.screens.render({ screen: 'delete', id: null });
    find(state.main, node => node.id === `delete-resource-type-${kind}`).fire('change');
    find(state.main, node => node.id === 'select-resource').fire('click');
    await settle();

    const pickerRequest = new URL(state.requests.at(-1), 'http://127.0.0.1:8765');
    assert.equal(pickerRequest.pathname, '/api/resources');
    assert.equal(pickerRequest.searchParams.get('resource_type'), kind);
    const resourceRow = all(state.main).find(node =>
      node.tag === 'tr' && fullText(node).includes(resourceID));
    assert.ok(resourceRow, `Resource ${resourceID} missing from F2 picker`);
    find(resourceRow, node => node.tag === 'button' && node.textContent === '選択').fire('click');

    assert.match(fullText(state.main), new RegExp(resourceName));
    find(state.main, node => node.tag === 'form').fire('submit');
    const confirmation = fullText(state.main);
    assert.match(confirmation, new RegExp(resourceID));
    assert.match(confirmation, new RegExp(resourceName));
    assert.match(confirmation, new RegExp(resourceDetail));
    assert.equal(state.postRequests.length, 0);
  }
});
