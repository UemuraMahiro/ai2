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
  removeAttribute(name) { this.attributes.delete(name); }
  focus() {}
  contains(node) { return all(this).includes(node); }
  querySelector(selector) {
    assert.match(selector, /^[a-z0-9]+$/, `unsupported selector in display test: ${selector}`);
    return all(this).slice(1).find(node => node.tag === selector) ?? null;
  }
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

function all(root) { return [root, ...(root.children ?? []).flatMap(all)]; }
function text(node) { return node.textContent || (node.children ?? []).map(text).join(''); }
function formattedDate(value) {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(value));
}

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve));
}

// main.tsは読込み時に画面を初期化するため、location.hashで対象画面を選び、ケースごとに新しいコンテキストで読み込む。
async function renderApp(hash, responses) {
  const main = new Element('main');
  const menu = new Element('nav');
  const requests = [];
  const pushed = [];
  const document = {
    activeElement: null,
    body: new Element('body'),
    createElement: tag => new Element(tag),
    createTextNode: value => { const node = new Element('#text'); node.textContent = value; return node; },
    querySelector: selector => ({ '#main-content': main, '#menu': menu })[selector] ?? null,
    getElementById: id => (id ? all(main).find(node => node.id === id) ?? null : null),
  };
  loadSource('main.ts', {
    document,
    window: { addEventListener() {} },
    location: { hash },
    history: { replaceState() {}, pushState: (_state, _title, url) => { pushed.push(url); } },
    localStorage: { getItem: () => null },
    HTMLElement: Element,
    HTMLButtonElement: class HTMLButtonElement extends Element {},
    fetch: async path => {
      requests.push(path);
      const body = Object.entries(responses).find(([prefix]) => path.startsWith(prefix))?.[1];
      assert.ok(body, `unexpected request in display test: ${path}`);
      return { ok: true, json: async () => body };
    },
  }, { './style.css': {} });
  await settle();
  return { main, requests, pushed };
}

function region(main, label) {
  return all(main).find(node => node.tag === 'div' && node.attributes.get('aria-label') === label);
}

function headers(wrapper) {
  return all(wrapper).filter(node => node.tag === 'th' && node.scope === 'col').map(node => node.textContent);
}

function bodyRows(wrapper) {
  const body = all(wrapper).find(node => node.tag === 'tbody');
  assert.ok(body, 'tbody is present');
  return body.children;
}

function paragraphs(main) {
  return all(main).filter(node => node.tag === 'p').map(node => node.textContent);
}

function section(main, title) {
  return all(main).find(node => node.tag === 'section' &&
    node.children.some(child => child.tag === 'h2' && child.textContent === title));
}

const listItems = [
  {
    order_id: 'ORDER-LIST-582', resource_type: 'router', request_type: 'change', status: 'processing',
    applied_at: '2026-06-01T01:02:03Z', updated_at: '2026-06-02T04:05:06Z',
  },
  {
    order_id: 'ORDER-LIST-317', resource_type: 'line', request_type: 'delete', status: 'withdrawn',
    applied_at: '2026-05-01T07:08:09Z', updated_at: '2026-05-03T10:11:12Z',
  },
];

test('UT-OV-001 F1オーダー一覧：各列ラベルと申請/更新日時・種別・状態の値を行ごとに対応づけ、ID選択で詳細へ遷移する', async () => {
  const { main, requests, pushed } = await renderApp('#orders', {
    '/api/orders?': { items: listItems, total: 2, page: 1, page_size: 20 },
    '/api/orders/ORDER-LIST-317': { order: {
      ...listItems[1], resource_id: 'LINE-LIST-904',
      detail: { before: { name: 'n', location: 'l', plan_name: 'p' }, after: null, changed_fields: [] },
      status_history: [{ status: 'received', occurred_at: '2026-05-01T07:08:09Z' }],
    } },
  });

  assert.equal(requests.length, 1);
  assert.match(requests[0], /^\/api\/orders\?/);
  assert.ok(all(main).some(node => node.tag === 'h2' && node.textContent === '検索結果: 2件'));
  assert.ok(paragraphs(main).includes('並び順: 更新日時の降順、同日時はオーダーIDの昇順。日時は日本時間です。'));
  const wrapper = region(main, 'オーダー履歴の検索結果');
  assert.ok(wrapper, 'orders table region is present');
  assert.deepEqual(headers(wrapper),
    ['オーダーID', 'リソース種別', 'リクエスト種別', '申請日時（日本時間）', '更新日時（日本時間）', 'オーダーステータス']);
  const rows = bodyRows(wrapper);
  assert.deepEqual(rows.map(row => row.children.map(text)), [
    ['ORDER-LIST-582', 'ルーター', '変更', formattedDate('2026-06-01T01:02:03Z'), formattedDate('2026-06-02T04:05:06Z'), '処理中'],
    ['ORDER-LIST-317', '回線', '廃止', formattedDate('2026-05-01T07:08:09Z'), formattedDate('2026-05-03T10:11:12Z'), '取り下げ'],
  ]);
  assert.deepEqual(rows.map(row => all(row.children[5]).find(node => node.tag === 'span')?.className),
    ['badge processing', 'badge withdrawn']);
  const links = rows.map(row => all(row.children[0]).find(node => node.tag === 'a'));
  assert.deepEqual(links.map(link => [link?.id, link?.href]),
    [['order-ORDER-LIST-582', '#orders/ORDER-LIST-582'], ['order-ORDER-LIST-317', '#orders/ORDER-LIST-317']]);
  assert.equal(paragraphs(main).includes('該当するデータはありません。'), false);

  links[1].fire('click');
  await settle();
  assert.deepEqual(pushed, ['#orders/ORDER-LIST-317']);
  assert.equal(requests[1], '/api/orders/ORDER-LIST-317');
  assert.ok(all(main).some(node => node.tag === 'h1' && node.textContent === 'オーダー詳細: ORDER-LIST-317'));
});

test('UT-OV-002 F1オーダー一覧：0件では0件見出しと空状態文言を表示し、表を出さない', async () => {
  const { main } = await renderApp('#orders', { '/api/orders?': { items: [], total: 0, page: 1, page_size: 20 } });

  assert.ok(all(main).some(node => node.tag === 'h2' && node.textContent === '検索結果: 0件'));
  assert.ok(paragraphs(main).includes('該当するデータはありません。'));
  assert.equal(region(main, 'オーダー履歴の検索結果'), undefined);
});

const detailCases = [
  {
    id: 'UT-OV-003',
    title: '変更・ルーター・処理中：変更前後と変更有無、取り下げ可能',
    order: {
      order_id: 'ORDER-DETAIL-641', resource_id: 'ROUTER-DETAIL-275', resource_type: 'router', request_type: 'change',
      status: 'processing', applied_at: '2026-07-01T00:11:22Z', updated_at: '2026-07-02T03:44:55Z',
      detail: {
        before: { name: 'ROUTER-BEFORE-NAME-18', location: 'ROUTER-LOCATION-52', model_name: 'ROUTER-BEFORE-MODEL-33' },
        after: { name: 'ROUTER-AFTER-NAME-71', location: 'ROUTER-LOCATION-52', model_name: 'ROUTER-AFTER-MODEL-96' },
        changed_fields: ['name', 'model_name'],
      },
      status_history: [
        { status: 'received', occurred_at: '2026-07-01T00:11:22Z' },
        { status: 'processing', occurred_at: '2026-07-02T03:44:55Z' },
      ],
    },
    facts: [
      ['オーダーID', 'ORDER-DETAIL-641'], ['リソース種別', 'ルーター'], ['リクエスト種別', '変更'],
      ['関連リソースID', 'ROUTER-DETAIL-275'],
      ['申請日時（日本時間）', formattedDate('2026-07-01T00:11:22Z')],
      ['更新日時（日本時間）', formattedDate('2026-07-02T03:44:55Z')],
    ],
    badge: ['処理中', 'badge processing'],
    applicationHeaders: ['項目', '変更前', '変更後', '変更項目'],
    application: [
      ['機器名', 'ROUTER-BEFORE-NAME-18', 'ROUTER-AFTER-NAME-71', '変更あり'],
      ['設置場所', 'ROUTER-LOCATION-52', 'ROUTER-LOCATION-52', '変更なし'],
      ['機種名', 'ROUTER-BEFORE-MODEL-33', 'ROUTER-AFTER-MODEL-96', '変更あり'],
    ],
    history: [
      ['受付中', ` ${formattedDate('2026-07-01T00:11:22Z')}`],
      ['処理中', ` ${formattedDate('2026-07-02T03:44:55Z')}`],
    ],
    withdrawDisabled: false,
    withdrawHint: '取り下げは申込内容や管理対象の台帳を変更しません。',
  },
  {
    id: 'UT-OV-004',
    title: '新規作成・回線・完了・未割当：申込後の値と未割当表示、取り下げ不可',
    order: {
      order_id: 'ORDER-DETAIL-358', resource_id: null, resource_type: 'line', request_type: 'create',
      status: 'completed', applied_at: '2026-08-03T05:06:07Z', updated_at: '2026-08-04T08:09:10Z',
      detail: {
        before: null,
        after: { name: 'LINE-AFTER-NAME-27', location: 'LINE-AFTER-LOCATION-64', plan_name: 'LINE-AFTER-PLAN-85' },
        changed_fields: [],
      },
      status_history: [
        { status: 'received', occurred_at: '2026-08-03T05:06:07Z' },
        { status: 'processing', occurred_at: '2026-08-03T09:00:00Z' },
        { status: 'completed', occurred_at: '2026-08-04T08:09:10Z' },
      ],
    },
    facts: [
      ['オーダーID', 'ORDER-DETAIL-358'], ['リソース種別', '回線'], ['リクエスト種別', '新規作成'],
      ['関連リソースID', '未割当'],
      ['申請日時（日本時間）', formattedDate('2026-08-03T05:06:07Z')],
      ['更新日時（日本時間）', formattedDate('2026-08-04T08:09:10Z')],
    ],
    badge: ['完了', 'badge completed'],
    applicationHeaders: ['項目', '申込後の値'],
    application: [
      ['回線名', 'LINE-AFTER-NAME-27'], ['設置場所', 'LINE-AFTER-LOCATION-64'], ['プラン名', 'LINE-AFTER-PLAN-85'],
    ],
    history: [
      ['受付中', ` ${formattedDate('2026-08-03T05:06:07Z')}`],
      ['処理中', ` ${formattedDate('2026-08-03T09:00:00Z')}`],
      ['完了', ` ${formattedDate('2026-08-04T08:09:10Z')}`],
    ],
    withdrawDisabled: true,
    withdrawHint: '完了したオーダーは取り下げできません。',
  },
  {
    id: 'UT-OV-005',
    title: '廃止・回線・取り下げ：廃止対象の値、取り下げ済み表示',
    order: {
      order_id: 'ORDER-DETAIL-829', resource_id: 'LINE-DETAIL-463', resource_type: 'line', request_type: 'delete',
      status: 'withdrawn', applied_at: '2026-09-05T11:12:13Z', updated_at: '2026-09-06T14:15:16Z',
      detail: {
        before: { name: 'LINE-BEFORE-NAME-39', location: 'LINE-BEFORE-LOCATION-12', plan_name: 'LINE-BEFORE-PLAN-58' },
        after: null,
        changed_fields: [],
      },
      status_history: [
        { status: 'received', occurred_at: '2026-09-05T11:12:13Z' },
        { status: 'withdrawn', occurred_at: '2026-09-06T14:15:16Z' },
      ],
    },
    facts: [
      ['オーダーID', 'ORDER-DETAIL-829'], ['リソース種別', '回線'], ['リクエスト種別', '廃止'],
      ['関連リソースID', 'LINE-DETAIL-463'],
      ['申請日時（日本時間）', formattedDate('2026-09-05T11:12:13Z')],
      ['更新日時（日本時間）', formattedDate('2026-09-06T14:15:16Z')],
    ],
    badge: ['取り下げ', 'badge withdrawn'],
    applicationHeaders: ['項目', '廃止対象の値'],
    application: [
      ['回線名', 'LINE-BEFORE-NAME-39'], ['設置場所', 'LINE-BEFORE-LOCATION-12'], ['プラン名', 'LINE-BEFORE-PLAN-58'],
    ],
    history: [
      ['受付中', ` ${formattedDate('2026-09-05T11:12:13Z')}`],
      ['取り下げ', ` ${formattedDate('2026-09-06T14:15:16Z')}`],
    ],
    withdrawDisabled: true,
    withdrawHint: 'このオーダーは取り下げ済みです。',
  },
];

for (const item of detailCases) {
  test(`${item.id} F1オーダー詳細（${item.title}）：基本情報・申込内容・ステータス履歴の各ラベルと値を順序どおり表示する`, async () => {
    const { main, requests } = await renderApp(`#orders/${item.order.order_id}`, {
      [`/api/orders/${item.order.order_id}`]: { order: item.order },
    });

    assert.deepEqual(requests, [`/api/orders/${item.order.order_id}`]);
    assert.ok(all(main).some(node => node.tag === 'h1' && node.textContent === `オーダー詳細: ${item.order.order_id}`));

    const basics = section(main, '基本情報');
    assert.ok(basics, 'basic information section is present');
    const titleBadge = all(basics.children.find(child => child.tag === 'h2')).find(node => node.tag === 'span');
    assert.deepEqual([titleBadge?.textContent, titleBadge?.className], item.badge);
    const dl = all(basics).find(node => node.tag === 'dl');
    assert.ok(dl);
    const pairs = [];
    for (let i = 0; i < dl.children.length; i += 2) {
      pairs.push([dl.children[i].tag, dl.children[i].textContent, dl.children[i + 1]?.tag, dl.children[i + 1]?.textContent]);
    }
    assert.deepEqual(pairs, item.facts.map(([label, value]) => ['dt', label, 'dd', value]));

    const application = region(main, '申込内容');
    assert.ok(application, 'application table region is present');
    assert.deepEqual(headers(application), item.applicationHeaders);
    assert.deepEqual(bodyRows(application).map(row => row.children.map(cell => [cell.tag, cell.textContent])),
      item.application.map(([label, ...values]) => [['th', label], ...values.map(value => ['td', value])]));

    const timeline = all(section(main, 'ステータス履歴')).find(node => node.tag === 'ol');
    assert.ok(timeline, 'status history list is present');
    assert.deepEqual(timeline.children.map(li => [li.children[0].textContent, li.children[1].textContent]), item.history);
    assert.deepEqual(timeline.children.map(li => li.children[0].className),
      item.order.status_history.map(entry => `badge ${entry.status}`));

    const withdraw = all(main).find(node => node.id === 'withdraw-order');
    assert.ok(withdraw, 'withdraw button is present');
    assert.equal(withdraw.disabled, item.withdrawDisabled);
    assert.ok(paragraphs(section(main, 'オーダーの操作')).includes(item.withdrawHint));
  });
}
