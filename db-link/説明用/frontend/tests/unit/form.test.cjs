const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('./load-source.cjs');

// フォーム部品だけを駆動する。対象選択済みの状態を事前設定し、通信・実描画は扱わない。
class Element {
  constructor(tag) {
    this.tag = tag;
    this.textContent = '';
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.parent = null;
    this.hidden = false;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  querySelector(selector) {
    assert.match(selector, /^#[\w-]+$/, 'Only ID selectors are supported by this fixture');
    return all(this).slice(1).find(node => node.id === selector.slice(1)) ?? null;
  }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  fire(name) {
    assert.notEqual(this.disabled, true, 'Do not dispatch user events to disabled controls');
    const listeners = this.listeners.get(name) ?? [];
    assert.ok(listeners.length, `Missing ${name} listener on ${this.id ?? this.tag}`);
    for (const listener of listeners) listener({ preventDefault() {} });
  }
  remove() {
    assert.ok(this.parent, 'Cannot remove a detached element');
    this.parent.children = this.parent.children.filter(node => node !== this);
    this.parent = null;
  }
  focus() { this.focused = true; }
}

function all(root) { return [root, ...root.children.flatMap(all)]; }

const keys = ['name', 'location', 'detail'];
const labels = kind => ({
  name: kind === 'line' ? '回線名' : '機器名',
  location: '設置場所',
  detail: kind === 'line' ? 'プラン名' : '機種名',
});
const supplementary = String.fromCodePoint(0x1F600);

function setup(screen, kind) {
  let requests = 0;
  const main = new Element('main');
  const { FeatureScreens } = loadSource('feature-screens.ts', {
    document: {
      createElement: tag => new Element(tag),
      createTextNode: text => Object.assign(new Element('#text'), { textContent: text }),
    },
    localStorage: { getItem: () => null },
    fetch() { requests++; assert.fail('Form unit tests must not send requests'); },
  });
  const screens = new FeatureScreens(main,
    () => assert.fail('Unexpected navigation'), () => assert.fail('Unexpected order navigation'));
  const render = () => screens.render({ screen, id: null });
  const find = predicate => {
    const node = all(main).find(predicate);
    assert.ok(node, 'Expected form element missing');
    return node;
  };
  const byId = id => find(node => node.id === id);
  const input = key => byId(`${screen}-${key}`);
  const edit = (key, value) => {
    input(key).value = value;
    input(key).fire('input');
  };
  const submit = () => find(node => node.tag === 'form').fire('submit');
  const click = text => find(node => node.tag === 'button' && node.textContent === text).fire('click');
  function selectKind(next) {
    byId(`${screen}-resource-type-${next}`).fire('change');
  }
  function seedSelectedResource(next) {
    // 選択ダイアログは別の試験対象。検証済みフラグやエラーには触れない。
    screens.forms[screen].resource = {
      resource_id: `${next.toUpperCase()}-1`, resource_type: next,
      name: 'original', location: 'Tokyo',
      ...(next === 'line' ? { plan_name: 'plan' } : { model_name: 'model' }),
    };
    render();
  }
  render();
  if (screen === 'new') {
    assert.equal(byId('new-resource-type-line').checked, false);
    assert.equal(byId('new-resource-type-router').checked, false);
  }
  selectKind(kind);
  if (screen !== 'new') seedSelectedResource(kind);
  function expectField(key, invalid, length, fieldKind = kind) {
    const node = input(key);
    const error = byId(`${node.id}-error`);
    const count = byId(`${node.id}-count`);
    assert.equal(node.getAttribute('aria-invalid'), String(invalid), `${key}: aria-invalid`);
    assert.equal(error.hidden, !invalid, `${key}: error visibility`);
    assert.equal(error.textContent, invalid
      ? `${labels(fieldKind)[key]}を前後空白を除いて1〜100文字で入力してください。` : '');
    assert.equal(node.getAttribute('aria-describedby'),
      `${count.id}${invalid ? ` ${error.id}` : ''}`, `${key}: error association`);
    assert.equal(count.textContent, `${length}/100`);
    assert.equal(find(item => item.tag === 'label' && item.htmlFor === node.id).textContent,
      `${labels(fieldKind)[key]}（必須）`);
  }
  function invalidate() {
    for (const key of keys) edit(key, supplementary.repeat(101));
    submit();
    for (const key of keys) {
      expectField(key, true, 101);
      assert.equal(input(key).value, supplementary.repeat(101), `${key}: rejected value is retained`);
    }
    assert.equal(byId(`${screen}-name`).focused, true);
    assert.equal(byId('application-error').getAttribute('role'), 'alert');
  }
  return {
    main, render, input, edit, submit, click, selectKind, seedSelectedResource,
    expectField, invalidate, expectNoRequests: () => assert.equal(requests, 0),
  };
}

for (const screen of ['new', 'change']) {
  for (const kind of ['line', 'router']) {
    const prefix = `F3フォーム ${screen}/${kind}`;
    const caseBase = (screen === 'new' ? 0 : 8) + (kind === 'line' ? 0 : 4);

    test(`UT-FF-${String(caseBase + 1).padStart(3, '0')} ${prefix}：101→102文字の再編集・再描画でも全欄のエラーを維持する`, () => {
      const state = setup(screen, kind);
      state.invalidate();
      for (const key of keys) {
        state.edit(key, supplementary.repeat(102));
        state.expectField(key, true, 102);
        assert.equal(state.main.querySelector('#application-error'), null);
      }
      state.render();
      for (const key of keys) {
        state.expectField(key, true, 102);
        assert.equal(state.input(key).value, supplementary.repeat(102));
      }
      state.expectNoRequests();
    });

    test(`UT-FF-${String(caseBase + 2).padStart(3, '0')} ${prefix}：有効に直した欄だけ解除し、空白再入力は再び不正にする`, () => {
      const state = setup(screen, kind);
      state.invalidate();
      for (const [index, key] of keys.entries()) {
        state.edit(key, ' valid ');
        for (const [otherIndex, other] of keys.entries()) {
          state.expectField(other, otherIndex > index, otherIndex > index ? 101 : 5);
        }
        state.edit(key, ' \t ');
        state.expectField(key, true, 0);
        state.edit(key, ' valid ');
        state.expectField(key, false, 5);
      }
      state.expectNoRequests();
    });

    test(`UT-FF-${String(caseBase + 3).padStart(3, '0')} ${prefix}：検証前はエラーを出さず、100コードポイントで確認・戻りを許可する`, () => {
      const state = setup(screen, kind);
      for (const key of keys) {
        state.expectField(key, false, 0);
        state.edit(key, supplementary.repeat(101));
        state.expectField(key, false, 101);
      }
      state.submit();
      for (const key of keys) state.expectField(key, true, 101);
      for (const key of keys) {
        state.edit(key, `  ${supplementary.repeat(100)}  `);
        state.expectField(key, false, 100);
      }
      state.submit();
      assert.ok(all(state.main).some(node => node.tag === 'h2' && node.textContent === '申込内容の確認'));
      state.click('入力に戻る');
      for (const key of keys) {
        state.expectField(key, false, 100);
        assert.equal(state.input(key).value, `  ${supplementary.repeat(100)}  `);
      }
      state.expectNoRequests();
    });

    test(`UT-FF-${String(caseBase + 4).padStart(3, '0')} ${prefix}：種別変更で入力と検証表示を初期化する`, () => {
      const state = setup(screen, kind);
      state.invalidate();
      const next = kind === 'line' ? 'router' : 'line';
      state.selectKind(next);
      if (screen === 'change') {
        for (const key of keys) assert.equal(state.main.querySelector(`#${screen}-${key}`), null);
        state.seedSelectedResource(next);
      }
      assert.equal(state.main.querySelector('#application-error'), null);
      for (const key of keys) {
        assert.equal(state.input(key).value, '');
        state.expectField(key, false, 0, next);
      }
      state.submit();
      for (const key of keys) state.expectField(key, true, 0, next);
      state.expectNoRequests();
    });

    if (screen === 'change') {
      const noChangeCaseId = kind === 'line' ? 'UT-FF-017' : 'UT-FF-018';
      test(`${noChangeCaseId} ${prefix}：全属性が同一なら確認へ進まず変更を拒否する`, () => {
        const state = setup(screen, kind);
        const unchanged = {
          name: 'original',
          location: 'Tokyo',
          detail: kind === 'line' ? 'plan' : 'model',
        };
        for (const key of keys) state.edit(key, ` ${unchanged[key]} `);

        state.submit();

        assert.equal(
          all(state.main).find(node => node.tag === 'h2' && node.textContent === '申込内容の確認'),
          undefined,
        );
        assert.equal(
          state.main.querySelector('#application-error').textContent,
          '変更する項目がありません。少なくとも1項目を変更してください。',
        );
        assert.equal(state.input('name').focused, true);
        for (const key of keys) {
          state.expectField(key, false, unchanged[key].length);
          assert.equal(state.input(key).value, ` ${unchanged[key]} `);
        }
        state.expectNoRequests();
      });
    }

    const blankCaseId = `UT-FF-${String(19 + caseBase / 4).padStart(3, '0')}`;
    test(`${blankCaseId} ${prefix}：空欄・空白だけの属性は確認へ進めない`, () => {
      const state = setup(screen, kind);
      for (const key of keys) {
        for (const value of ['', ' \t ']) {
          for (const other of keys) state.edit(other, ' valid ');
          state.edit(key, value);

          state.submit();

          assert.equal(
            all(state.main).some(node => node.tag === 'h2' && node.textContent === '申込内容の確認'),
            false,
          );
          assert.equal(
            state.main.querySelector('#application-error').textContent,
            `${labels(kind)[key]}を前後空白を除いて1〜100文字で入力してください。`,
          );
          for (const other of keys) {
            const invalid = other === key;
            state.expectField(other, invalid, invalid ? 0 : 5);
            assert.equal(state.input(other).value, invalid ? value : ' valid ');
          }
          assert.equal(state.input(key).focused, true);
        }
      }

      state.expectNoRequests();
    });

    const minimumCaseId = `UT-FF-${String(23 + caseBase / 4).padStart(3, '0')}`;
    test(`${minimumCaseId} ${prefix}：前後空白除去後1コードポイントを確認へ進める`, () => {
      const state = setup(screen, kind);
      for (const key of keys) {
        for (const other of keys) state.edit(other, ' valid ');
        state.edit(key, ' x ');
        for (const other of keys) state.expectField(other, false, other === key ? 1 : 5);

        state.submit();

        assert.ok(all(state.main).some(node =>
          node.tag === 'h2' && node.textContent === '申込内容の確認'));
        assert.equal(state.main.querySelector('#application-error'), null);
        state.click('入力に戻る');
      }
      state.expectNoRequests();
    });
  }
}

for (const [screenIndex, screen] of ['new', 'change', 'delete'].entries()) {
  for (const [kindIndex, kind] of ['line', 'router'].entries()) {
    const caseId = `UT-FF-${String(27 + screenIndex * 2 + kindIndex).padStart(3, '0')}`;
    test(`${caseId} F3フォーム ${screen}/${kind}：確認画面に属性ラベルと値を正しく表示する`, () => {
      const state = setup(screen, kind);
      const expected = screen === 'delete'
        ? { name: 'original', location: 'Tokyo', detail: kind === 'line' ? 'plan' : 'model' }
        : {
          name: `${screen}-${kind}-name`,
          location: `${screen}-${kind}-location`,
          detail: `${screen}-${kind}-${kind === 'line' ? 'plan' : 'model'}`,
        };
      if (screen !== 'delete') {
        for (const key of keys) state.edit(key, expected[key]);
      }

      state.submit();

      const confirmation = all(state.main).find(node =>
        node.tag === 'section' && node.children.some(child =>
          child.tag === 'h2' && child.textContent === '申込内容の確認'));
      assert.ok(confirmation, 'Confirmation section should be displayed');
      const requestType = screen === 'new' ? '新規作成' : screen === 'change' ? '変更' : '廃止';
      assert.ok(all(confirmation).some(node =>
        node.tag === 'p' && node.textContent === `申込種別: ${requestType}`),
      'Request type should match the selected form');
      const resourceType = kind === 'line' ? '回線' : 'ルーター';
      assert.ok(all(confirmation).some(node =>
        node.tag === 'p' && node.textContent === `リソース種別: ${resourceType}`),
      'Resource type should match the selected form');
      const resourceId = screen === 'new' ? '未割当' : `${kind.toUpperCase()}-1`;
      assert.ok(all(confirmation).some(node =>
        node.tag === 'p' && node.textContent === `リソースID: ${resourceId}`),
      'Resource ID should match the selected form');
      if (screen === 'change') {
        const body = all(confirmation).find(node => node.tag === 'tbody');
        assert.ok(body, 'Change confirmation table should be displayed');
        // 本体セルだけでは列見出しの入替（変更前/変更後の取り違え）を検知できないため、見出しと表題も順序込みで照合する。
        const comparison = all(confirmation).find(node => node.tag === 'table');
        assert.ok(comparison, 'Change comparison table should be displayed');
        assert.deepEqual(
          comparison.children.filter(node => node.tag === 'caption').map(node => node.textContent),
          ['申込内容'],
        );
        const head = all(confirmation).find(node => node.tag === 'thead');
        assert.ok(head, 'Change confirmation table header should be displayed');
        assert.deepEqual(
          head.children.map(row => row.children.map(cell => [cell.tag, cell.textContent])),
          [[['th', '項目'], ['th', '変更前'], ['th', '変更後']]],
        );
        const before = {
          name: 'original',
          location: 'Tokyo',
          detail: kind === 'line' ? 'plan' : 'model',
        };
        assert.deepEqual(
          body.children.map(row => row.children.map(cell => cell.textContent)),
          keys.map(key => [labels(kind)[key], before[key], expected[key]]),
        );
      } else {
        const facts = all(confirmation).find(node => node.tag === 'dl');
        assert.ok(facts, 'Confirmation attributes should be displayed as labeled facts');
        // 表示順・余分な項目・dt/ddの取り違えを検知するため、全ペアを順序込みで照合する。
        const pairs = [];
        for (let index = 0; index < facts.children.length; index += 2) {
          pairs.push([
            facts.children[index].tag, facts.children[index].textContent,
            facts.children[index + 1]?.tag, facts.children[index + 1]?.textContent,
          ]);
        }
        const attributePairs = keys.map(key => [labels(kind)[key], expected[key]]);
        const expectedPairs = screen === 'delete'
          ? [['リソースID', `${kind.toUpperCase()}-1`], ['リソース種別', resourceType], ...attributePairs]
          : attributePairs;
        assert.deepEqual(pairs, expectedPairs.map(([label, value]) => ['dt', label, 'dd', value]));
      }
      state.expectNoRequests();
    });
  }
}
