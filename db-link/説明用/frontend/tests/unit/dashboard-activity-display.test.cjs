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

async function renderScreen(screen, body) {
  const main = new Element('main');
  const requests = [];
  const orderNavigations = [];
  const { FeatureScreens } = loadSource('feature-screens.ts', {
    document: { createElement: tag => new Element(tag), querySelector: () => null },
    localStorage: { getItem: () => null },
    fetch: async path => {
      requests.push(path);
      return { ok: true, json: async () => body };
    },
  });
  const screens = new FeatureScreens(main, () => {}, (id, returnTo) => {
    orderNavigations.push({ id, screen: returnTo.screen });
  });
  screens.render({ screen, id: null });
  await new Promise(resolve => setImmediate(resolve));
  return { main, requests, orderNavigations };
}

function region(main, label) {
  return all(main).find(node => node.tag === 'div' && node.attributes.get('aria-label') === label);
}

function headers(wrapper) {
  return all(wrapper).filter(node => node.tag === 'th').map(node => node.textContent);
}

function rows(wrapper) {
  const body = all(wrapper).find(node => node.tag === 'tbody');
  assert.ok(body, 'tbody is present');
  return body.children;
}

function paragraphs(main) {
  return all(main).filter(node => node.tag === 'p').map(node => node.textContent);
}

test('UT-DV-001 F5ダッシュボード：件数ラベルと値を対応づけ、各行の列値・状態・ID遷移を表示する', async () => {
  const { main, requests, orderNavigations } = await renderScreen('dashboard', {
    counts: { received: 7, processing: 3 },
    items: [
      {
        order_id: 'DASH-ORDER-481', resource_id: 'ROUTER-DASH-207', resource_type: 'router',
        request_type: 'change', status: 'processing', updated_at: '2026-03-04T05:06:07Z',
      },
      {
        order_id: 'DASH-ORDER-159', resource_id: '', resource_type: 'line',
        request_type: 'create', status: 'received', updated_at: '2026-02-03T04:05:06Z',
      },
    ],
  });

  assert.deepEqual(requests, ['/api/dashboard']);
  const cards = all(main).filter(node => node.tag === 'article' && node.className === 'panel count-card');
  assert.deepEqual(cards.map(card => [card.children[0].tag, card.children[0].textContent]),
    [['h2', '受付中'], ['h2', '処理中']]);
  assert.deepEqual(cards.map(card => [card.children[1].textContent, card.children[1].className]),
    [['7件', 'count-value received'], ['3件', 'count-value processing']]);

  const wrapper = region(main, '確認が必要なオーダー');
  assert.ok(wrapper, 'dashboard table region is present');
  assert.deepEqual(headers(wrapper), ['オーダーID', '対象', '申込種別', '更新日時', '状態']);
  const body = rows(wrapper);
  assert.equal(body.length, 2);
  assert.deepEqual(body.map(row => row.children.map(text)), [
    ['DASH-ORDER-481', 'ルーター', '変更', formattedDate('2026-03-04T05:06:07Z'), '処理中'],
    ['DASH-ORDER-159', '回線', '新規作成', formattedDate('2026-02-03T04:05:06Z'), '受付中'],
  ]);
  assert.deepEqual(body.map(row => all(row.children[4]).find(node => node.tag === 'span')?.className),
    ['badge processing', 'badge received']);
  const links = body.map(row => all(row.children[0]).find(node => node.tag === 'a'));
  assert.deepEqual(links.map(link => link?.href), ['#orders/DASH-ORDER-481', '#orders/DASH-ORDER-159']);
  links[1].fire('click');
  assert.deepEqual(orderNavigations, [{ id: 'DASH-ORDER-159', screen: 'dashboard' }]);
  assert.equal(paragraphs(main).includes('確認が必要なオーダーはありません。'), false);
});

test('UT-DV-002 F5ダッシュボード：対象0件では空状態文言と0件の件数を表示し、表を出さない', async () => {
  const { main } = await renderScreen('dashboard', { counts: { received: 0, processing: 0 }, items: [] });

  const cards = all(main).filter(node => node.tag === 'article' && node.className === 'panel count-card');
  assert.deepEqual(cards.map(card => [card.children[0].textContent, card.children[1].textContent]),
    [['受付中', '0件'], ['処理中', '0件']]);
  assert.ok(paragraphs(main).includes('確認が必要なオーダーはありません。'));
  assert.equal(region(main, '確認が必要なオーダー'), undefined);
});

test('UT-AV-001 F6通知・操作履歴：件数見出しと各行の発生日時・状態・対象・申込種別・リソースID（未割当含む）を表示する', async () => {
  const { main, requests, orderNavigations } = await renderScreen('activity', {
    items: [
      {
        order_id: 'ACT-ORDER-614', status: 'withdrawn', resource_id: 'LINE-ACT-382', resource_type: 'line',
        request_type: 'delete', occurred_at: '2026-05-06T07:08:09Z', event_index: 1,
      },
      {
        order_id: 'ACT-ORDER-227', status: 'received', resource_id: '', resource_type: 'router',
        request_type: 'create', occurred_at: '2026-04-05T06:07:08Z', event_index: 0,
      },
    ],
    total: 2, page: 1, page_size: 20,
  });

  assert.deepEqual(requests, ['/api/activity?page=1&page_size=20']);
  assert.ok(all(main).some(node => node.tag === 'h2' && node.textContent === '履歴: 2件'));
  const wrapper = region(main, '通知・操作履歴');
  assert.ok(wrapper, 'activity table region is present');
  assert.deepEqual(headers(wrapper), ['発生日時', 'オーダーID', '状態', '対象', '申込種別', 'リソースID']);
  const body = rows(wrapper);
  assert.equal(body.length, 2);
  assert.deepEqual(body.map(row => row.children.map(text)), [
    [formattedDate('2026-05-06T07:08:09Z'), 'ACT-ORDER-614', '取り下げ', '回線', '廃止', 'LINE-ACT-382'],
    [formattedDate('2026-04-05T06:07:08Z'), 'ACT-ORDER-227', '受付中', 'ルーター', '新規作成', '未割当'],
  ]);
  assert.deepEqual(body.map(row => all(row.children[2]).find(node => node.tag === 'span')?.className),
    ['badge withdrawn', 'badge received']);
  const links = body.map(row => all(row.children[1]).find(node => node.tag === 'a'));
  assert.deepEqual(links.map(link => link?.href), ['#orders/ACT-ORDER-614', '#orders/ACT-ORDER-227']);
  links[0].fire('click');
  assert.deepEqual(orderNavigations, [{ id: 'ACT-ORDER-614', screen: 'activity' }]);
  assert.equal(paragraphs(main).includes('履歴はありません。'), false);
});

test('UT-AV-002 F6通知・操作履歴：履歴0件では0件見出しと空状態文言を表示し、表を出さない', async () => {
  const { main } = await renderScreen('activity', { items: [], total: 0, page: 1, page_size: 20 });

  assert.ok(all(main).some(node => node.tag === 'h2' && node.textContent === '履歴: 0件'));
  assert.ok(paragraphs(main).includes('履歴はありません。'));
  assert.equal(region(main, '通知・操作履歴'), undefined);
});
