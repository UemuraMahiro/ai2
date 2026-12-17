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
function text(node) { return node.textContent || node.children.map(text).join(''); }
function formattedDate(value) {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(value));
}

const cases = [
  {
    id: 'UT-RV-001',
    kind: 'line',
    resource: {
      resource_id: 'LINE-CURRENT-314', resource_type: 'line',
      name: 'LINE-CURRENT-NAME-271', location: 'LINE-CURRENT-LOCATION-618',
      plan_name: 'LINE-CURRENT-PLAN-945',
    },
    facts: [
      ['リソースID', 'LINE-CURRENT-314'], ['種別', '回線'],
      ['回線名', 'LINE-CURRENT-NAME-271'], ['設置場所', 'LINE-CURRENT-LOCATION-618'],
      ['プラン名', 'LINE-CURRENT-PLAN-945'],
    ],
  },
  {
    id: 'UT-RV-002',
    kind: 'router',
    resource: {
      resource_id: 'ROUTER-CURRENT-527', resource_type: 'router',
      name: 'ROUTER-CURRENT-NAME-183', location: 'ROUTER-CURRENT-LOCATION-764',
      model_name: 'ROUTER-CURRENT-MODEL-392',
    },
    facts: [
      ['リソースID', 'ROUTER-CURRENT-527'], ['種別', 'ルーター'],
      ['機器名', 'ROUTER-CURRENT-NAME-183'], ['設置場所', 'ROUTER-CURRENT-LOCATION-764'],
      ['機種名', 'ROUTER-CURRENT-MODEL-392'],
    ],
  },
];

const order = {
  order_id: 'ORDER-HISTORY-826',
  request_type: 'change',
  status: 'processing',
  applied_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T04:05:06Z',
};

function createDetailScreen(item, orders) {
  const main = new Element('main');
  let requestPath = '';
  let navigatedOrder;
  let returnRoute;
  const { FeatureScreens } = loadSource('feature-screens.ts', {
    document: { createElement: tag => new Element(tag), querySelector: () => null },
    localStorage: { getItem: () => null },
    fetch: async path => {
      requestPath = path;
      return {
        ok: true,
        json: async () => ({
          resource: item.resource,
          orders: { items: orders, total: orders.length, page: 1, page_size: 20 },
        }),
      };
    },
  });
  const screens = new FeatureScreens(
    main,
    () => assert.fail('Unexpected feature navigation'),
    (id, route) => { navigatedOrder = id; returnRoute = route; },
  );
  return {
    main,
    render: async () => {
      screens.render({ screen: 'resource-detail', id: item.resource.resource_id });
      await new Promise(resolve => setImmediate(resolve));
    },
    requestPath: () => requestPath,
    navigatedOrder: () => navigatedOrder,
    returnRoute: () => returnRoute,
  };
}

for (const item of cases) {
  test(`${item.id} F4 ${item.kind}詳細：現在属性の各ラベルと値を関連オーダーと区別して表示する`, async () => {
    const relatedOrder = { ...order, order_id: `ORDER-${item.kind.toUpperCase()}-826`, resource_type: item.kind };
    const screen = createDetailScreen(item, [relatedOrder]);
    await screen.render();

    assert.equal(
      screen.requestPath(),
      `/api/resources/${encodeURIComponent(item.resource.resource_id)}?page=1&page_size=20`,
    );
    const sections = all(screen.main).filter(node => node.tag === 'section');
    const current = sections.find(section =>
      all(section).some(node => node.tag === 'h2' && text(node) === '現在の管理情報'));
    assert.ok(current, 'current inventory section is present');
    const facts = all(current).find(node => node.tag === 'dl');
    assert.ok(facts);
    assert.deepEqual(
      facts.children.reduce((pairs, node, index, children) => {
        if (index % 2 === 0) pairs.push([text(node), text(children[index + 1])]);
        return pairs;
      }, []),
      item.facts,
    );

    const related = sections.find(section =>
      all(section).some(node => node.tag === 'h2' && text(node) === '関連オーダー'));
    assert.ok(related, 'related orders are a separate section');
    assert.ok(all(related).some(node =>
      node.tag === 'p' && text(node) === '申込当時の情報はオーダー詳細で確認できます。'));
    const table = all(related).find(node => node.tag === 'table');
    assert.ok(table);
    assert.deepEqual(all(table).filter(node => node.tag === 'th').map(text),
      ['オーダーID', '申込種別', '状態', '申請日時', '更新日時']);
    const body = all(table).find(node => node.tag === 'tbody');
    assert.ok(body);
    assert.equal(body.children.length, 1);
    const cells = body.children[0].children;
    const idLink = all(cells[0]).find(node => node.tag === 'a');
    assert.ok(idLink);
    assert.equal(idLink.textContent, relatedOrder.order_id);
    assert.equal(idLink.href, `#orders/${encodeURIComponent(relatedOrder.order_id)}`);
    assert.deepEqual(cells.slice(1).map(text), [
      '変更', '処理中', formattedDate(relatedOrder.applied_at), formattedDate(relatedOrder.updated_at),
    ]);

    idLink.fire('click');
    assert.equal(screen.navigatedOrder(), relatedOrder.order_id);
    assert.equal(screen.returnRoute().screen, 'resource-detail');
    assert.equal(screen.returnRoute().id, item.resource.resource_id);
  });
}

test('UT-RV-003 F4詳細：関連オーダー0件を正常表示し、現在台帳属性を維持する', async () => {
  const screen = createDetailScreen(cases[0], []);
  await screen.render();

  assert.ok(all(screen.main).some(node =>
    node.tag === 'p' && text(node) === '関連するオーダーはありません。'));
  const related = all(screen.main).find(node =>
    node.tag === 'section' && all(node).some(child => child.tag === 'h2' && text(child) === '関連オーダー'));
  assert.ok(related);
  assert.equal(all(related).some(node => node.tag === 'table'), false);
  const current = all(screen.main).find(node =>
    node.tag === 'section' && all(node).some(child => child.tag === 'h2' && text(child) === '現在の管理情報'));
  assert.ok(current);
  const facts = all(current).find(node => node.tag === 'dl');
  assert.deepEqual(
    facts.children.reduce((pairs, node, index, children) => {
      if (index % 2 === 0) pairs.push([text(node), text(children[index + 1])]);
      return pairs;
    }, []),
    cases[0].facts,
  );
});
