const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('./load-source.cjs');

class Element {
  constructor(tag) {
    this.tag = tag;
    this.textContent = '';
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.classList = { add() {} };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  insertBefore(node, reference) {
    const index = this.children.indexOf(reference);
    assert.notEqual(index, -1);
    this.children.splice(index, 0, node);
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  fire(name) {
    for (const listener of this.listeners.get(name) ?? []) {
      listener({ preventDefault() {}, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false });
    }
  }
}

function all(root) { return [root, ...root.children.flatMap(all)]; }

const cases = [
  {
    id: 'UT-LD-001',
    screen: 'lines',
    type: 'line',
    resource: {
      resource_id: 'LINE-ID-731',
      resource_type: 'line',
      name: 'LINE-NAME-418',
      location: 'LINE-LOCATION-926',
      plan_name: 'LINE-PLAN-537',
    },
    headers: ['リソースID', '名称', '設置場所', 'プラン名'],
    displayed: ['LINE-ID-731', 'LINE-NAME-418', 'LINE-LOCATION-926', 'LINE-PLAN-537'],
  },
  {
    id: 'UT-LD-002',
    screen: 'routers',
    type: 'router',
    resource: {
      resource_id: 'ROUTER-ID-284',
      resource_type: 'router',
      name: 'ROUTER-NAME-619',
      location: 'ROUTER-LOCATION-853',
      model_name: 'ROUTER-MODEL-742',
    },
    headers: ['リソースID', '名称', '設置場所', '機種名'],
    displayed: ['ROUTER-ID-284', 'ROUTER-NAME-619', 'ROUTER-LOCATION-853', 'ROUTER-MODEL-742'],
  },
];

for (const item of cases) {
  test(`${item.id} F4 ${item.type}一覧：各列ラベルと識別値を対応づけ、ID選択で詳細へ遷移する`, async () => {
    const main = new Element('main');
    let requestPath = '';
    let navigated;
    const { FeatureScreens } = loadSource('feature-screens.ts', {
      document: { createElement: tag => new Element(tag), querySelector: () => null },
      localStorage: { getItem: () => null },
      fetch: async path => {
        requestPath = path;
        return {
          ok: true,
          json: async () => ({ items: [item.resource], total: 1, page: 1, page_size: 20 }),
        };
      },
    });
    const screens = new FeatureScreens(main, route => { navigated = route; }, () => {});

    screens.render({ screen: item.screen, id: null });
    await new Promise(resolve => setImmediate(resolve));

    const requestUrl = new URL(requestPath, 'http://localhost');
    assert.deepEqual(requestUrl.searchParams.getAll('resource_type'), [item.type]);
    const wrapper = all(main).find(node => node.tag === 'div' &&
      node.attributes.get('aria-label') === `${item.type === 'line' ? '回線' : 'ルーター'}一覧`);
    assert.ok(wrapper, 'expected table region is present');
    const table = all(wrapper).find(node => node.tag === 'table');
    assert.ok(table);
    const headers = all(table).filter(node => node.tag === 'th').map(node => node.textContent);
    assert.deepEqual(headers, item.headers);

    const body = all(table).find(node => node.tag === 'tbody');
    assert.ok(body);
    assert.equal(body.children.length, 1);
    const cells = body.children[0].children;
    assert.deepEqual(cells.slice(1).map(cell => cell.textContent), item.displayed.slice(1));
    const idLink = all(cells[0]).find(node => node.tag === 'a');
    assert.ok(idLink);
    assert.equal(idLink.textContent, item.displayed[0]);
    assert.equal(idLink.href, `#resource/${encodeURIComponent(item.resource.resource_id)}`);
    idLink.fire('click');
    assert.equal(navigated?.screen, 'resource-detail');
    assert.equal(navigated?.id, item.resource.resource_id);
  });
}
