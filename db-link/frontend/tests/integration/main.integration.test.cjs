const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { test } = require('node:test');
const { loadSource } = require('../unit/load-source.cjs');

let testDocument;

class Element {
  constructor(tag, text = '') {
    this.tag = tag;
    this.textContent = text;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.classList = { add: () => {}, remove: () => {} };
    this.className = '';
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  insertBefore(node, before) {
    const index = this.children.indexOf(before);
    node.parent = this;
    this.children.splice(index < 0 ? this.children.length : index, 0, node);
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  fire(name, event = {}) {
    for (const listener of this.listeners.get(name) ?? []) listener({ preventDefault() {}, ...event });
  }
  querySelector(selector) {
    return all(this).slice(1).find(node => selector.startsWith('#')
      ? node.id === selector.slice(1) : node.tag === selector) ?? null;
  }
  contains(target) { return target === this || this.children.some(child => child.contains(target)); }
  focus() { testDocument.activeElement = this; }
}

function all(root) { return [root, ...root.children.flatMap(all)]; }
function find(root, predicate) {
  const result = all(root).find(predicate);
  assert.ok(result, 'Expected application element missing');
  return result;
}
async function settle() { await new Promise(resolve => setTimeout(resolve, 0)); }

function setup(resourceType = 'line', relatedOrderTotal = 1) {
  const main = new Element('main');
  const menu = new Element('nav');
  const location = { hash: '' };
  const requests = [];
  const resourceID = resourceType === 'line' ? 'LINE-1' : 'ROUTER-1';
  const resourceName = resourceType === 'line' ? 'ledger-current-line' : 'ledger-current-router';
  const resourceDetail = resourceType === 'line'
    ? { plan_name: 'current-plan' }
    : { model_name: 'current-model' };
  const before = resourceType === 'line'
    ? { name: 'order-before-line', location: 'Tokyo', plan_name: 'old-plan' }
    : { name: 'order-before-router', location: 'Tokyo', model_name: 'old-model' };
  const after = resourceType === 'line'
    ? { name: 'order-after-line', location: 'Osaka', plan_name: 'new-plan' }
    : { name: 'order-after-router', location: 'Osaka', model_name: 'new-model' };
  testDocument = {
    activeElement: null,
    createElement: tag => new Element(tag),
    createTextNode: text => new Element('#text', text),
    querySelector: selector => ({
      '#main-content': main,
      '#menu': menu,
      '.skip-link': null,
    })[selector] ?? null,
    getElementById: id => findOptional(main, menu, node => node.id === id),
  };
  const localStorage = new Map([['db-link.page-size', '20']]);
  const storage = {
    getItem: key => localStorage.get(key) ?? null,
    setItem: (key, value) => localStorage.set(key, value),
  };
  const order = {
    order_id: 'ORDER-1', resource_id: resourceID, resource_type: resourceType, request_type: 'change',
    status: 'received', applied_at: '2026-10-26T01:00:00Z', updated_at: '2026-10-26T01:00:00Z',
    detail: {
      before,
      after,
      changed_fields: resourceType === 'line' ? ['name', 'location', 'plan_name'] : ['name', 'location', 'model_name'],
    },
    status_history: [{ status: 'received', occurred_at: '2026-10-26T01:00:00Z' }],
  };
  const fetch = async pathValue => {
    requests.push(pathValue);
    const url = new URL(pathValue, 'http://127.0.0.1:8765');
    if (url.pathname === '/api/dashboard') {
      return { ok: true, json: async () => ({ counts: { received: 1, processing: 0 }, items: [] }) };
    }
    if (url.pathname === '/api/resources') {
      return {
        ok: true,
        json: async () => ({
          items: [{
            resource_id: resourceID, resource_type: resourceType, name: resourceName, location: 'Sapporo',
            ...resourceDetail,
          }],
          total: 1,
          page: Number(url.searchParams.get('page') ?? 1),
          page_size: Number(url.searchParams.get('page_size') ?? 20),
        }),
      };
    }
    if (url.pathname === `/api/resources/${resourceID}`) {
      return {
        ok: true,
        json: async () => ({
          resource: {
            resource_id: resourceID, resource_type: resourceType, name: resourceName,
            location: 'Sapporo', ...resourceDetail,
          },
          orders: {
            items: [{
              order_id: order.order_id, resource_type: resourceType, request_type: 'change',
              status: 'received', applied_at: order.applied_at, updated_at: order.updated_at,
            }],
            total: relatedOrderTotal,
            page: Number(url.searchParams.get('page') ?? 1),
            page_size: Number(url.searchParams.get('page_size') ?? 20),
          },
        }),
      };
    }
    if (url.pathname === '/api/orders/ORDER-1') {
      return { ok: true, json: async () => ({ order }) };
    }
    if (url.pathname === '/api/orders') {
      const page = Number(url.searchParams.get('page'));
      const pageSize = Number(url.searchParams.get('page_size'));
      return {
        ok: true,
        json: async () => ({
          items: [{
            order_id: order.order_id, resource_type: order.resource_type, request_type: order.request_type,
            status: order.status, applied_at: order.applied_at, updated_at: order.updated_at,
          }],
          total: 21, page, page_size: pageSize,
        }),
      };
    }
    throw new Error(`Unexpected integration request: ${pathValue}`);
  };
  const windowListeners = new Map();
  const window = {
    addEventListener(name, listener) { windowListeners.set(name, listener); },
    fire(name) { windowListeners.get(name)?.(); },
  };
  const history = {
    pushState(_state, _title, hash) { location.hash = hash; },
    replaceState(_state, _title, hash) { location.hash = hash; },
  };
  const globals = {
    AbortController, URLSearchParams, clearTimeout, setTimeout,
    document: testDocument, fetch, history, location, localStorage: storage,
    window, HTMLElement: Element, HTMLButtonElement: Element,
  };
  const sourcePath = path.resolve(__dirname, '..', '..', 'src', 'main.ts');
  const source = fs.readFileSync(sourcePath, 'utf8').replace(/^import '\.\/style\.css';\r?\n/m, '');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: sourcePath,
    reportDiagnostics: true,
  });
  const errors = (output.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
  if (errors.length) throw new Error(errors.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
  const context = vm.createContext(globals);
  const wrapper = vm.runInContext(`(function(require, module, exports) {${output.outputText}\n})`, context);
  const module = { exports: {} };
  const requireSource = specifier => {
    if (specifier === './style.css') return {};
    if (!specifier.startsWith('.')) throw new Error(`Unexpected source dependency: ${specifier}`);
    return loadSource(`${specifier.slice(2)}.ts`, globals);
  };
  wrapper(requireSource, module, module.exports);
  return { main, menu, location, requests, storage, window };
}

function findOptional(first, second, predicate) {
  return [...all(first), ...all(second)].find(predicate) ?? null;
}

test('F1詳細から戻る際、F7変更を適用し検索条件を保って1ページ目を再取得する', async () => {
  const app = setup();
  await settle();
  find(app.menu, node => node.tag === 'button' && node.textContent === 'オーダー履歴').fire('click');
  await settle();

  const query = find(app.main, node => node.id === 'query');
  query.value = 'LINE-1';
  query.fire('input');
  find(app.main, node => node.tag === 'form').fire('submit');
  await settle();
  find(app.main, node => node.tag === 'button' && node.textContent === '次へ').fire('click');
  await settle();
  assert.match(app.requests.at(-1), /page=2/);

  find(app.main, node => node.tag === 'a' && node.textContent === 'ORDER-1').fire('click');
  await settle();
  assert.equal(app.location.hash, '#orders/ORDER-1');
  find(app.menu, node => node.tag === 'button' && node.className === 'menu-button' &&
    node.textContent === '設定').fire('click');
  find(app.main, node => node.tag === 'input' && node.value === '50').fire('change');
  find(app.main, node => node.tag === 'form').fire('submit');
  assert.equal(app.storage.getItem('db-link.page-size'), '50');

  app.location.hash = '#orders/ORDER-1';
  app.window.fire('hashchange');
  await settle();
  find(app.main, node => node.id === 'back-to-list').fire('click');
  await settle();

  const returned = new URL(app.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(returned.pathname, '/api/orders');
  assert.equal(returned.searchParams.get('q'), 'LINE-1');
  assert.equal(returned.searchParams.get('page'), '1');
  assert.equal(returned.searchParams.get('page_size'), '50');
});

test('F4関連オーダーからF1詳細へ移動中にF7を変更して戻ると、新件数・1ページ目で再取得する', async () => {
  const app = setup('line', 41);
  await settle();
  find(app.menu, node => node.tag === 'button' && node.textContent === '回線一覧').fire('click');
  await settle();

  find(app.main, node => node.tag === 'a' && node.textContent === 'LINE-1').fire('click');
  await settle();
  const firstResourceDetail = new URL(app.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(firstResourceDetail.pathname, '/api/resources/LINE-1');
  assert.equal(firstResourceDetail.searchParams.get('page'), '1');
  assert.equal(firstResourceDetail.searchParams.get('page_size'), '20');

  find(app.main, node => node.tag === 'button' && node.textContent === '次へ').fire('click');
  await settle();
  const secondResourceDetail = new URL(app.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(secondResourceDetail.searchParams.get('page'), '2');
  assert.equal(secondResourceDetail.searchParams.get('page_size'), '20');

  find(app.main, node => node.tag === 'a' && node.textContent === 'ORDER-1').fire('click');
  await settle();
  assert.equal(app.location.hash, '#orders/ORDER-1');

  find(app.menu, node => node.tag === 'button' && node.className === 'menu-button' &&
    node.textContent === '設定').fire('click');
  find(app.main, node => node.tag === 'input' && node.value === '50').fire('change');
  find(app.main, node => node.tag === 'form').fire('submit');
  assert.equal(app.storage.getItem('db-link.page-size'), '50');

  app.location.hash = '#orders/ORDER-1';
  app.window.fire('hashchange');
  await settle();
  find(app.main, node => node.id === 'back-to-list').fire('click');
  await settle();

  const returned = new URL(app.requests.at(-1), 'http://127.0.0.1:8765');
  assert.equal(returned.pathname, '/api/resources/LINE-1');
  assert.equal(returned.searchParams.get('page'), '1');
  assert.equal(returned.searchParams.get('page_size'), '50');
  assert.equal(app.location.hash, '#resource/LINE-1');
});

test('F4現在の台帳属性とF1申込当時の変更前後属性を回線・ルーター別に区別する', async () => {
  for (const [
    resourceType, screen, resourceID, currentName, currentSpecificAttribute,
    historicalBefore, historicalBeforeSpecific, historicalAfter, historicalAfterSpecific,
  ] of [
    ['line', '回線一覧', 'LINE-1', 'ledger-current-line', 'current-plan',
      'order-before-line', 'old-plan', 'order-after-line', 'new-plan'],
    ['router', 'ルーター一覧', 'ROUTER-1', 'ledger-current-router', 'current-model',
      'order-before-router', 'old-model', 'order-after-router', 'new-model'],
  ]) {
    const app = setup(resourceType);
    await settle();
    find(app.menu, node => node.tag === 'button' && node.textContent === screen).fire('click');
    await settle();

    find(app.main, node => node.tag === 'a' && node.textContent === resourceID).fire('click');
    await settle();
    assert.match(app.location.hash, new RegExp(`^#resource/${resourceID}$`));
    const resourceDetailText = all(app.main).map(node => node.textContent).join(' ');
    assert.match(resourceDetailText, new RegExp(currentName));
    assert.match(resourceDetailText, /Sapporo/);
    assert.match(resourceDetailText, new RegExp(currentSpecificAttribute));
    assert.match(resourceDetailText, /現在の管理情報/);

    find(app.main, node => node.tag === 'a' && node.textContent === 'ORDER-1').fire('click');
    await settle();
    const orderDetailText = all(app.main).map(node => node.textContent).join(' ');
    assert.match(app.location.hash, /^#orders\/ORDER-1$/);
    for (const [label, before, after] of [
      [resourceType === 'line' ? '回線名' : '機器名', historicalBefore, historicalAfter],
      ['設置場所', 'Tokyo', 'Osaka'],
      [resourceType === 'line' ? 'プラン名' : '機種名', historicalBeforeSpecific, historicalAfterSpecific],
    ]) {
      const row = all(app.main).find(node => node.tag === 'tr' && node.children[0]?.textContent === label);
      assert.ok(row, `Expected ${label} order detail row`);
      assert.equal(row.children[1]?.textContent, before, `${label} before value`);
      assert.equal(row.children[2]?.textContent, after, `${label} after value`);
    }
    assert.doesNotMatch(orderDetailText, new RegExp(currentName));
    assert.doesNotMatch(orderDetailText, /Sapporo/);

    find(app.main, node => node.id === 'back-to-list').fire('click');
    await settle();
    const returnedText = all(app.main).map(node => node.textContent).join(' ');
    assert.match(app.location.hash, new RegExp(`^#resource/${resourceID}$`));
    assert.match(returnedText, new RegExp(currentName));
    assert.match(returnedText, new RegExp(currentSpecificAttribute));
    assert.doesNotMatch(returnedText, new RegExp(historicalBefore));
    assert.doesNotMatch(returnedText, new RegExp(historicalAfter));
    assert.doesNotMatch(returnedText, new RegExp(historicalBeforeSpecific));
    assert.doesNotMatch(returnedText, new RegExp(historicalAfterSpecific));
  }
});
