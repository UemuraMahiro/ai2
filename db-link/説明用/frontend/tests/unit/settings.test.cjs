const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSource } = require('./load-source.cjs');

// 設定コンポーネントのイベントだけを駆動する。ブラウザー描画・画面間連携は別工程。
class Element {
  constructor(tag, text = '') {
    this.tag = tag;
    this.textContent = text;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  addEventListener(name, listener) {
    const listeners = this.listeners.get(name) ?? [];
    listeners.push(listener);
    this.listeners.set(name, listeners);
  }
  fire(name) {
    for (const listener of this.listeners.get(name) ?? []) listener({ preventDefault() {} });
  }
}

function all(root) { return [root, ...root.children.flatMap(all)]; }
function text(root) { return all(root).map(node => node.textContent).join(' '); }

function setup(value, options = {}) {
  const writes = [];
  const storage = { value };
  const main = new Element('main');
  const document = {
    createElement: tag => new Element(tag),
    createTextNode: value => new Element('#text', value),
  };
  const localStorage = {
    getItem(key) {
      assert.equal(key, 'db-link.page-size');
      if (options.readFailure) throw new Error('storage unavailable');
      return storage.value;
    },
    setItem(key, next) {
      assert.equal(key, 'db-link.page-size');
      writes.push(next);
      if (options.writeFailure) throw new Error('storage full');
      storage.value = next;
    },
  };
  const { FeatureScreens } = loadSource('feature-screens.ts', {
    document, localStorage,
    fetch() { throw new Error('Settings unit tests must not send requests'); },
  });
  const screens = new FeatureScreens(main,
    () => assert.fail('Unexpected navigation'), () => assert.fail('Unexpected order navigation'));
  screens.render({ screen: 'settings', id: null });
  function find(predicate) {
    const found = all(main).find(predicate);
    assert.ok(found, 'Expected settings element missing');
    return found;
  }
  function select(size) {
    find(node => node.tag === 'input' && node.value === String(size)).fire('change');
  }
  function submit() { find(node => node.tag === 'form').fire('submit'); }
  return { screens, main, writes, storage, find, select, submit };
}

test('F7：未設定は20、正しい保存値20/50/100を復元する', () => {
  for (const [saved, expected] of [[null, 20], ['20', 20], ['50', 50], ['100', 100]]) {
    const state = setup(saved);
    assert.equal(state.screens.preferredPageSize(), expected);
    assert.equal(state.writes.length, 0);
    assert.equal(state.find(node => node.tag === 'input' && node.checked).value, String(expected));
    assert.equal(text(state.main).includes('保存しました'), false);
  }
});

test('F7：不正値は一時20件で通知し、読み込みだけで上書きしない', () => {
  for (const invalid of ['', '0', '21', '020', '50.0', ' 50 ', '"50"', 'null']) {
    const state = setup(invalid);
    assert.equal(state.screens.preferredPageSize(), 20);
    assert.match(text(state.main), /不正.*20件.*一時/);
    assert.equal(state.storage.value, invalid);
    assert.equal(state.writes.length, 0);
  }
});

test('F7：読込例外は一時20件を通知し、保存されたと誤表示しない', () => {
  const state = setup('50', { readFailure: true });
  assert.equal(state.screens.preferredPageSize(), 20);
  assert.match(text(state.main), /読み込めません.*20件.*一時/);
  assert.equal(state.writes.length, 0);
  assert.equal(text(state.main).includes('保存しました'), false);
});

test('F7：選択だけでは反映せず、保存後のみ適用し次回生成で復元する', () => {
  for (const size of [20, 50, 100]) {
    const state = setup('50');
    state.select(size);
    assert.equal(state.screens.preferredPageSize(), 50);
    assert.equal(state.storage.value, '50');
    assert.equal(state.writes.length, 0);
    state.submit();
    assert.equal(state.screens.preferredPageSize(), size);
    assert.equal(state.storage.value, String(size));
    assert.deepEqual(state.writes, [String(size)]);
    assert.match(text(state.main), /保存しました/);
    assert.equal(setup(state.storage.value).screens.preferredPageSize(), size);
  }
});

test('F7：キャンセルは未保存の選択を破棄し、有効値と保存値を維持する', () => {
  const state = setup('50');
  state.select(100);
  state.find(node => node.tag === 'button' && node.textContent === 'キャンセル').fire('click');
  assert.equal(state.screens.preferredPageSize(), 50);
  assert.equal(state.storage.value, '50');
  assert.equal(state.find(node => node.tag === 'input' && node.checked).value, '50');
  assert.equal(state.writes.length, 0);
});

test('F7：保存例外では前回有効値と保存値を保持し、成功通知を出さない', () => {
  const state = setup('50', { writeFailure: true });
  state.select(100);
  state.submit();
  assert.equal(state.screens.preferredPageSize(), 50);
  assert.equal(state.storage.value, '50');
  assert.match(text(state.main), /保存できませんでした.*前回の設定を維持/);
  assert.equal(text(state.main).includes('保存しました'), false);
  assert.equal(state.find(node => node.tag === 'input' && node.checked).value, '50');
});
