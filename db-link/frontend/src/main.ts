import './style.css';
import {
  copyFilters, emptyFilters, formatDate, parseOrder, parseOrders, parseResources,
  queryString, requestLabels, resourceLabels, statusLabels, validateQuery,
} from './model';
import type { Attributes, Filters, Order, OrderSummary, Page, PageSize, Resource, Status } from './model';
import { ApiError, errorMessage, RequestSlot, request } from './api';
import { button, el, heading, notice, table } from './dom';
import { FeatureScreens } from './feature-screens';

type LegacyScreen = 'orders' | 'resources';
type Screen = LegacyScreen | 'new' | 'change' | 'delete' | 'lines' | 'routers' |
  'resource-detail' | 'dashboard' | 'activity' | 'settings';
type Route = { screen: Screen; id: string | null };
interface ListState {
  applied: Filters;
  draft: Filters;
  size: PageSize;
  settingSize: PageSize;
  page: number;
  result: Page<OrderSummary | Resource> | null;
  resultFilters: Filters | null;
  loading: boolean;
  error: string;
  validation: string;
}
interface DetailState {
  order: Order | null;
  loading: boolean;
  error: string;
  info: string;
  uncertain: boolean;
  forbiddenState: boolean;
}
function initialList(): ListState {
  return {
    applied: emptyFilters(), draft: emptyFilters(), size: 20, settingSize: 20, page: 1,
    result: null, resultFilters: null, loading: false, error: '', validation: '',
  };
}
const root = document.querySelector<HTMLElement>('#main-content');
const menu = document.querySelector<HTMLElement>('#menu');
if (!root || !menu) throw new Error('画面の初期化に失敗しました。');
const main: HTMLElement = root;
const nav: HTMLElement = menu;
const lists: Record<LegacyScreen, ListState> = { orders: initialList(), resources: initialList() };
const details = new Map<string, DetailState>();
const slot = new RequestSlot();
let route: Route = readRoute();
let withdrawing = false;
let modal: HTMLDialogElement | null = null;
let resultRegion: HTMLElement | null = null;
let conditionRegion: HTMLElement | null = null;
let input: HTMLInputElement | null = null;
let focusOrder: string | null = null;
let orderDetailReturn: Route = { screen: 'orders', id: null };
const labels: Record<LegacyScreen, string> = { orders: 'オーダー履歴', resources: '回線・ルーター一覧' };
const navButtons = new Map<Screen, HTMLButtonElement>();
const navSections: { toggle: HTMLButtonElement; items: HTMLElement; screens: Screen[] }[] = [];
const navGroups: [string, [Screen, string][]][] = [
  ['申込', [['new', '新規申込'], ['change', '変更申込'], ['delete', '廃止申込']]],
  ['台帳', [['lines', '回線一覧'], ['routers', 'ルーター一覧']]],
  ['状況確認', [['dashboard', 'ダッシュボード'], ['orders', 'オーダー履歴'], ['activity', '通知・操作履歴']]],
  ['設定', [['settings', '設定']]],
];
for (const [groupTitle, items] of navGroups) {
  const group = el('section', undefined, 'nav-group');
  const itemsContainer = el('div', undefined, 'nav-items');
  itemsContainer.id = `nav-group-${navSections.length}`;
  const toggle = button(groupTitle, () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    itemsContainer.hidden = expanded;
  }, 'nav-toggle');
  toggle.setAttribute('aria-expanded', 'true');
  toggle.setAttribute('aria-controls', itemsContainer.id);
  const title = el('h2');
  title.append(toggle);
  group.append(title, itemsContainer);
  navSections.push({ toggle, items: itemsContainer, screens: items.map(([screen]) => screen) });
  for (const [screen, label] of items) {
    const node = button(label, () => navigate({ screen, id: null }), 'menu-button');
    navButtons.set(screen, node);
    itemsContainer.append(node);
  }
  nav.append(group);
}
document.querySelector<HTMLAnchorElement>('.skip-link')?.addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
function isLegacyScreen(screen: Screen): screen is LegacyScreen {
  return screen === 'orders' || screen === 'resources';
}
function isFormScreen(screen: Screen): boolean {
  return screen === 'new' || screen === 'change' || screen === 'delete';
}
function readRoute(): Route {
  const hash = location.hash;
  if (hash === '#orders') return { screen: 'orders', id: null };
  if (hash === '#resources' || hash === '#lines') return { screen: 'lines', id: null };
  if (hash === '#routers' || hash === '#new' || hash === '#change' || hash === '#delete' ||
      hash === '#dashboard' || hash === '#activity' || hash === '#settings') {
    return { screen: hash.slice(1) as Screen, id: null };
  }
  const resourceMatch = /^#resource\/([A-Za-z0-9_-]{1,64})$/.exec(hash);
  if (resourceMatch?.[1]) return { screen: 'resource-detail', id: resourceMatch[1] };
  const orderMatch = /^#orders\/([A-Za-z0-9_-]{1,64})$/.exec(hash);
  if (orderMatch?.[1]) return { screen: 'orders', id: orderMatch[1] };
  return { screen: 'dashboard', id: null };
}
function routeHash(value: Route): string {
  if (value.screen === 'resource-detail' && value.id) return `#resource/${encodeURIComponent(value.id)}`;
  return value.id ? `#orders/${encodeURIComponent(value.id)}` : `#${value.screen}`;
}
function updateMenu(): void {
  const selectedRoute = route.screen === 'orders' && route.id ? orderDetailReturn : route;
  const activeScreen = selectedRoute.screen === 'resource-detail'
    ? features.navigationScreen(true) : selectedRoute.screen;
  for (const section of navSections) {
    section.toggle.disabled = withdrawing;
    if (section.screens.includes(activeScreen)) {
      section.toggle.setAttribute('aria-expanded', 'true');
      section.items.hidden = false;
    }
  }
  for (const [screen, node] of navButtons) {
    node.disabled = withdrawing;
    if (screen === activeScreen) node.setAttribute('aria-current', 'page');
    else node.removeAttribute('aria-current');
  }
}
function navigate(next: Route, fromHistory = false): void {
  if (withdrawing) {
    history.replaceState(null, '', routeHash(route));
    return;
  }
  if (isFormScreen(next.screen) && !isFormScreen(route.screen)) {
    features.setFormReturnRoute(route);
  }
  closeModal();
  slot.cancel();
  if (isLegacyScreen(route.screen)) lists[route.screen].loading = false;
  if (route.screen === 'orders' && route.id) detailState(route.id).loading = false;
  features.routeChanged();
  route = next;
  if (!fromHistory) history.pushState(null, '', routeHash(next));
  else history.replaceState(null, '', routeHash(next));
  showScreen(true);
}
const features = new FeatureScreens(main, next => navigate(next), (id, returnTo) => {
  orderDetailReturn = returnTo;
  navigate({ screen: 'orders', id });
});
window.addEventListener('hashchange', () => navigate(readRoute(), true));
function detailState(id: string): DetailState {
  let state = details.get(id);
  if (!state) {
    state = { order: null, loading: false, error: '', info: '', uncertain: false, forbiddenState: false };
    details.set(id, state);
  }
  return state;
}
function showScreen(focus: boolean): void {
  updateMenu();
  if (route.screen === 'orders' && route.id) {
    const id = route.id;
    renderDetail(id);
    if (focus) main.querySelector('h1')?.focus();
    void loadDetail(id);
  } else if (isLegacyScreen(route.screen)) {
    const screen = route.screen;
    const state = lists[screen];
    const preferredSize = features.preferredPageSize();
    if (state.settingSize !== preferredSize) {
      state.settingSize = preferredSize;
      state.size = preferredSize;
      state.page = 1;
    }
    state.draft = copyFilters(state.applied);
    state.validation = '';
    renderList(screen);
    if (focus) main.querySelector('h1')?.focus();
    void loadList(screen);
  } else {
    features.render({ screen: route.screen, id: route.id });
    if (focus) main.querySelector('h1')?.focus();
  }
}
function badge(status: Status): HTMLElement {
  return el('span', statusLabels[status], `badge ${status}`);
}
function sameFilters(a: Filters, b: Filters): boolean {
  return a.q === b.q && a.resource_type.join() === b.resource_type.join() &&
    a.request_type.join() === b.request_type.join() && a.status.join() === b.status.join();
}
function describeFilters(f: Filters, orders: boolean): string {
  const parts: string[] = [];
  if (f.q !== '') parts.push(`${orders ? 'ID' : 'キーワード'}: ${f.q}`);
  if (f.resource_type.length) parts.push(`種別: ${f.resource_type.map(v => resourceLabels[v]).join('・')}`);
  if (orders && f.request_type.length) parts.push(`操作: ${f.request_type.map(v => requestLabels[v]).join('・')}`);
  if (orders && f.status.length) parts.push(`状態: ${f.status.map(v => statusLabels[v]).join('・')}`);
  return parts.length ? parts.join(' / ') : '絞り込みなし';
}
function updateConditions(): void {
  if (!conditionRegion || route.id || !isLegacyScreen(route.screen)) return;
  const state = lists[route.screen];
  conditionRegion.replaceChildren();
  if (state.validation) conditionRegion.append(notice(state.validation, true));
  const dirty = !sameFilters(state.draft, state.applied);
  if (dirty || state.validation) {
    conditionRegion.append(notice('入力条件は未適用です。表示中の結果には反映されていません。'));
  } else conditionRegion.append(el('p', '入力条件は適用済みです。', 'muted'));
  input?.setAttribute('aria-invalid', state.validation ? 'true' : 'false');
}
function checkboxGroup<T extends string>(
  title: string, options: Record<T, string>, selected: T[], change: (values: T[]) => void,
): HTMLFieldSetElement {
  const group = el('fieldset');
  group.append(el('legend', title));
  for (const key of Object.keys(options) as T[]) {
    const label = el('label', undefined, 'check-label');
    const box = el('input');
    box.type = 'checkbox';
    box.value = key;
    box.checked = selected.includes(key);
    box.addEventListener('change', () => {
      const checked = [...group.querySelectorAll<HTMLInputElement>('input:checked')].map(node => node.value);
      change((Object.keys(options) as T[]).filter(value => checked.includes(value)));
      if (isLegacyScreen(route.screen)) lists[route.screen].validation = '';
      updateConditions();
    });
    label.append(box, document.createTextNode(options[key]));
    group.append(label);
  }
  return group;
}
function renderList(screen: LegacyScreen): void {
  const orders = screen === 'orders';
  const state = lists[screen];
  main.setAttribute('aria-busy', 'false');
  main.replaceChildren(heading(labels[screen]));
  main.append(el('p', orders
    ? '申込・変更・廃止の履歴を検索し、オーダーIDから詳細を確認できます。'
    : '現在の管理対象を参照できます。履歴の取り下げでこの台帳は変わりません。', 'lead'));
  const form = el('form', undefined, 'panel search-panel');
  const queryLabel = el('label', orders ? 'ID検索' : 'キーワード', 'query-label');
  queryLabel.htmlFor = 'query';
  input = el('input');
  input.id = 'query';
  input.name = 'q';
  input.type = 'text';
  input.value = state.draft.q;
  input.autocomplete = 'off';
  input.setAttribute('aria-describedby', 'query-help condition-state');
  input.addEventListener('input', () => {
    if (input) state.draft.q = input.value;
    state.validation = '';
    updateConditions();
  });
  const help = el('p', orders
    ? 'オーダーID・リソースIDを部分一致で検索。半角カンマで20語まで、各語64文字、入力全体1,000文字まで（Unicodeコードポイント）。'
    : 'ID・名称・設置場所を部分一致で検索。入力全体100文字まで（Unicodeコードポイント）。カンマも検索文字として扱います。', 'hint');
  help.id = 'query-help';
  form.append(queryLabel, input, help,
    checkboxGroup('リソース種別', resourceLabels, state.draft.resource_type, values => { state.draft.resource_type = values; }));
  if (orders) {
    form.append(
      checkboxGroup('リクエスト種別', requestLabels, state.draft.request_type, values => { state.draft.request_type = values; }),
      checkboxGroup('オーダーステータス', statusLabels, state.draft.status, values => { state.draft.status = values; }),
    );
  }
  const actions = el('div', undefined, 'actions');
  const submit = el('button', '検索', 'button primary');
  submit.type = 'submit';
  const clear = button('クリア', () => {
    state.applied = emptyFilters();
    state.draft = emptyFilters();
    state.page = 1;
    state.validation = '';
    renderList(screen);
    main.querySelector<HTMLInputElement>('#query')?.focus();
    void loadList(screen);
  });
  actions.append(submit, clear);
  conditionRegion = el('div');
  conditionRegion.id = 'condition-state';
  conditionRegion.setAttribute('aria-live', 'polite');
  form.append(actions, conditionRegion);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const error = validateQuery(state.draft.q, orders);
    state.validation = error;
    if (error) {
      slot.cancel();
      state.loading = false;
      updateConditions();
      renderResults(screen);
      input?.focus();
      return;
    }
    state.applied = copyFilters(state.draft);
    state.page = 1;
    updateConditions();
    void loadList(screen);
  });
  resultRegion = el('section', undefined, 'panel result-panel');
  resultRegion.setAttribute('aria-label', '検索結果');
  main.append(form, resultRegion);
  updateConditions();
  renderResults(screen);
}
async function loadList(screen: LegacyScreen): Promise<void> {
  const state = lists[screen];
  const ticket = slot.begin();
  const filters = copyFilters(state.applied);
  state.loading = true;
  state.error = '';
  renderResults(screen);
  try {
    const data = await request(ticket, `/api/${screen}?${queryString(filters, state.page, state.size, screen === 'orders')}`);
    if (!slot.current(ticket) || route.screen !== screen || route.id !== null) return;
    const result: Page<OrderSummary | Resource> = screen === 'orders' ? parseOrders(data) : parseResources(data);
    state.result = result;
    state.resultFilters = filters;
    state.page = result.page;
    state.size = result.page_size;
  } catch (error: unknown) {
    if (!slot.current(ticket) || route.screen !== screen || route.id !== null) return;
    state.error = errorMessage(error);
  } finally {
    if (slot.current(ticket) && route.screen === screen && route.id === null) {
      slot.finish(ticket);
      state.loading = false;
      renderResults(screen);
    }
  }
}
function renderResults(screen: LegacyScreen): void {
  if (!resultRegion || route.id) return;
  const previousFocus = document.activeElement instanceof HTMLElement && resultRegion.contains(document.activeElement)
    ? document.activeElement.id : '';
  const orders = screen === 'orders';
  const state = lists[screen];
  const region = resultRegion;
  region.replaceChildren();
  region.setAttribute('aria-busy', String(state.loading));
  const top = el('div', undefined, 'result-toolbar');
  const result = state.result;
  top.append(el('h2', result ? `検索結果: ${result.total}件` : '検索結果'));
  const sizeLabel = el('label', '表示件数 ', 'size-label');
  const size = el('select');
  size.id = 'page-size';
  for (const value of [20, 50, 100] as const) {
    const option = el('option', `${value}件`);
    option.value = String(value);
    option.selected = state.size === value;
    size.append(option);
  }
  size.addEventListener('change', () => {
    const value = Number(size.value);
    if (value !== 20 && value !== 50 && value !== 100) return;
    state.size = value;
    state.page = 1;
    void loadList(screen);
  });
  sizeLabel.append(size);
  top.append(sizeLabel);
  region.append(top);
  if (state.loading) region.append(notice('読み込み中です。'));
  if (state.error) {
    region.append(notice(state.error, true));
    const retry = button('再取得', () => { void loadList(screen); });
    retry.id = 'list-retry';
    region.append(retry);
  }
  region.append(el('p', `取得条件: ${describeFilters(state.applied, orders)} / ${state.size}件 / ${state.page}ページ`, 'hint'));
  if (!result) {
    if (!state.loading && !state.error) region.append(el('p', 'まだ結果を取得していません。'));
    restoreResultsFocus(previousFocus);
    return;
  }
  if (state.loading || state.error || (state.resultFilters && !sameFilters(state.resultFilters, state.applied)) ||
      result.page_size !== state.size || result.page !== state.page) {
    region.append(notice('以下は前回取得した結果です。現在の取得条件での最新結果ではありません。'));
  }
  region.append(el('p', `表示中の結果条件: ${describeFilters(state.resultFilters ?? emptyFilters(), orders)} / ${result.page_size}件 / ${result.page}ページ`, 'hint'));
  region.append(el('p', orders ? '並び順: 更新日時の降順、同日時はオーダーIDの昇順。日時は日本時間です。'
    : '並び順: リソースIDの昇順。', 'hint'));
  if (result.total === 0) region.append(notice('該当するデータはありません。'));
  else {
    const grid = table(orders
      ? ['オーダーID', 'リソース種別', 'リクエスト種別', '申請日時（日本時間）', '更新日時（日本時間）', 'オーダーステータス']
      : ['リソースID', '種別', '名称', '設置場所', 'プラン名 / 機種名'], orders ? 'オーダー履歴の検索結果' : '管理対象の検索結果');
    for (const item of result.items) {
      const row = el('tr');
      if ('order_id' in item) {
        const cell = el('td');
        const link = el('a', item.order_id, 'id-link');
        link.id = `order-${item.order_id}`;
        link.href = `#orders/${encodeURIComponent(item.order_id)}`;
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          focusOrder = item.order_id;
          orderDetailReturn = { screen, id: null };
          navigate({ screen: 'orders', id: item.order_id });
        });
        cell.append(link);
        const status = el('td');
        status.append(badge(item.status));
        row.append(cell, el('td', resourceLabels[item.resource_type]), el('td', requestLabels[item.request_type]),
          el('td', formatDate(item.applied_at)), el('td', formatDate(item.updated_at)), status);
      } else {
        row.append(el('td', item.resource_id), el('td', resourceLabels[item.resource_type]),
          el('td', item.name), el('td', item.location), el('td', item.resource_type === 'line' ? item.plan_name : item.model_name));
      }
      grid.body.append(row);
    }
    region.append(grid.wrapper);
  }
  const pages = Math.max(1, Math.ceil(result.total / result.page_size));
  const pagination = el('div', undefined, 'pagination');
  const previous = button('前へ', () => { state.page = Math.max(1, state.page - 1); void loadList(screen); });
  previous.id = 'previous-page';
  previous.disabled = state.loading || state.page <= 1;
  const next = button('次へ', () => { state.page = Math.min(pages, state.page + 1); void loadList(screen); });
  next.id = 'next-page';
  next.disabled = state.loading || state.page >= pages;
  pagination.append(previous, el('span', `${result.page} / ${pages}ページ`), next);
  region.append(pagination);
  restoreResultsFocus(previousFocus);
  if (focusOrder && !state.loading) {
    document.getElementById(`order-${focusOrder}`)?.focus();
    focusOrder = null;
  }
}
function restoreResultsFocus(id: string): void {
  if (!id) return;
  const target = document.getElementById(id);
  if (target instanceof HTMLButtonElement && target.disabled) main.querySelector('h1')?.focus();
  else target?.focus();
}
function renderDetail(id: string): void {
  const state = detailState(id);
  main.setAttribute('aria-busy', String(state.loading || withdrawing));
  const back = button('一覧へ戻る', () => navigate(orderDetailReturn));
  back.disabled = withdrawing;
  back.id = 'back-to-list';
  main.replaceChildren(back, heading(`オーダー詳細: ${id}`));
  const notification = el('section');
  notification.setAttribute('aria-label', '処理結果');
  if (state.loading) notification.append(notice('詳細を読み込み中です。'));
  if (withdrawing) notification.append(notice('取り下げを実行中です。応答をお待ちください。'));
  if (state.uncertain) notification.append(notice('取り下げの結果は未確認です。再取得、または利用者による再実行で確認してください。', true, 'warning'));
  if (state.error) notification.append(notice(state.error, true));
  if (state.info) notification.append(notice(state.info, false, 'success'));
  if (state.error.includes('画面を再読み込み')) {
    notification.append(el('p', '再読み込み後も操作できない場合は、利用URLが http://127.0.0.1:8765 であることと端末の診断ログを確認してください。', 'hint'));
  }
  const retry = button('状態を再取得', () => { void loadDetail(id); });
  retry.id = 'detail-retry';
  retry.disabled = state.loading || withdrawing;
  notification.append(retry);
  main.append(notification);
  const order = state.order;
  if (!order) return;
  if (state.loading || state.error) main.append(notice('以下は前回取得した詳細です。最新の状態を確認できていない可能性があります。'));
  const basics = el('section', undefined, 'panel');
  const title = el('h2', '基本情報');
  title.append(document.createTextNode(' '), badge(order.status));
  const facts = el('dl', undefined, 'facts');
  for (const [label, value] of [
    ['オーダーID', order.order_id], ['リソース種別', resourceLabels[order.resource_type]],
    ['リクエスト種別', requestLabels[order.request_type]], ['関連リソースID', order.resource_id ?? '未割当'],
    ['申請日時（日本時間）', formatDate(order.applied_at)], ['更新日時（日本時間）', formatDate(order.updated_at)],
  ]) facts.append(el('dt', label), el('dd', value));
  basics.append(title, facts);
  main.append(basics, applicationSection(order));
  const history = el('section', undefined, 'panel');
  history.append(el('h2', 'ステータス履歴'), el('p', '古い順に表示しています。日時は日本時間です。', 'hint'));
  const timeline = el('ol', undefined, 'timeline');
  for (const entry of order.status_history) {
    const node = el('li');
    node.append(badge(entry.status), document.createTextNode(` ${formatDate(entry.occurred_at)}`));
    timeline.append(node);
  }
  history.append(timeline);
  const actions = el('section', undefined, 'panel');
  actions.append(el('h2', 'オーダーの操作'));
  const withdraw = button('取り下げ', () => openModal(id), 'button danger');
  withdraw.id = 'withdraw-order';
  withdraw.disabled = withdrawing || state.loading || state.forbiddenState ||
    (order.status !== 'received' && order.status !== 'processing');
  actions.append(withdraw);
  if (order.status === 'completed' || state.forbiddenState) {
    actions.append(el('p', '完了したオーダーは取り下げできません。', 'hint'));
  } else if (order.status === 'withdrawn') {
    actions.append(el('p', 'このオーダーは取り下げ済みです。', 'hint'));
  } else actions.append(el('p', '取り下げは申込内容や管理対象の台帳を変更しません。', 'hint'));
  main.append(history, actions);
  main.setAttribute('aria-busy', String(state.loading || withdrawing));
}
function applicationSection(order: Order): HTMLElement {
  const section = el('section', undefined, 'panel');
  const change = order.request_type === 'change';
  section.append(el('h2', '申込内容'));
  const cols = change ? ['項目', '変更前', '変更後', '変更項目'] : ['項目', order.request_type === 'create' ? '申込後の値' : '廃止対象の値'];
  const grid = table(cols, '申込内容');
  const fields: [keyof Attributes, string][] = [
    ['name', order.resource_type === 'line' ? '回線名' : '機器名'], ['location', '設置場所'],
    order.resource_type === 'line' ? ['plan_name', 'プラン名'] : ['model_name', '機種名'],
  ];
  for (const [key, label] of fields) {
    const row = el('tr');
    const name = el('th', label);
    name.scope = 'row';
    row.append(name);
    if (change) {
      row.append(el('td', order.detail.before?.[key] ?? '—'), el('td', order.detail.after?.[key] ?? '—'),
        el('td', order.detail.changed_fields.includes(key) ? '変更あり' : '変更なし'));
    } else row.append(el('td', (order.request_type === 'create' ? order.detail.after : order.detail.before)?.[key] ?? '—'));
    grid.body.append(row);
  }
  section.append(grid.wrapper);
  return section;
}
async function loadDetail(id: string): Promise<void> {
  if (withdrawing) return;
  const state = detailState(id);
  const ticket = slot.begin();
  const restoreId = document.activeElement instanceof HTMLElement ? document.activeElement.id : '';
  state.loading = true;
  state.error = '';
  state.info = '';
  renderDetail(id);
  if (restoreId) {
    const target = document.getElementById(restoreId);
    if (target instanceof HTMLButtonElement && target.disabled) main.querySelector('h1')?.focus();
    else target?.focus();
  }
  try {
    const data = await request(ticket, `/api/orders/${encodeURIComponent(id)}`);
    if (!slot.current(ticket) || route.id !== id) return;
    const order = parseOrder(data);
    if (order.order_id !== id) throw new ApiError('INVALID_RESPONSE');
    state.order = order;
    state.uncertain = false;
    state.forbiddenState = false;
    state.info = '最新の状態を取得しました。';
  } catch (error: unknown) {
    if (!slot.current(ticket) || route.id !== id) return;
    state.error = errorMessage(error);
  } finally {
    if (slot.current(ticket) && route.id === id) {
      slot.finish(ticket);
      state.loading = false;
      renderDetail(id);
      document.getElementById(restoreId)?.focus();
    }
  }
}
function openModal(id: string): void {
  const state = detailState(id);
  const order = state.order;
  if (modal || withdrawing || state.loading || !order ||
      (order.status !== 'received' && order.status !== 'processing') || state.forbiddenState) return;
  const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const dialog = el('dialog', undefined, 'confirm-dialog');
  dialog.tabIndex = -1;
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  dialog.setAttribute('aria-describedby', 'confirm-description');
  const title = el('h2', '取り下げの確認');
  title.id = 'confirm-title';
  const description = el('p', '取り下げ後は元に戻せません。');
  description.id = 'confirm-description';
  const target = el('p', `対象: ${id} / 現在の状態: ${statusLabels[order.status]}`);
  const actions = el('div', undefined, 'actions');
  const cancel = button('戻る', () => closeModal());
  const confirm = button('取り下げる', () => { void withdrawOrder(id, dialog, cancel, confirm); }, 'button danger');
  actions.append(cancel, confirm);
  dialog.append(title, target, description, actions);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!withdrawing) closeModal();
  });
  dialog.addEventListener('click', event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && !withdrawing &&
        (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) closeModal();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      dialog.focus();
    } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
      event.preventDefault(); first.focus();
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (modal === dialog) modal = null;
    if (trigger?.isConnected) trigger.focus();
    else {
      const replacement = document.getElementById('withdraw-order');
      if (replacement instanceof HTMLButtonElement && !replacement.disabled) replacement.focus();
      else main.querySelector('h1')?.focus();
    }
  });
  modal = dialog;
  document.body.append(dialog);
  dialog.showModal();
  cancel.focus();
}
function closeModal(): void {
  if (!withdrawing && modal) modal.close();
}
async function withdrawOrder(
  id: string, dialog: HTMLDialogElement, cancel: HTMLButtonElement, confirm: HTMLButtonElement,
): Promise<void> {
  if (withdrawing || modal !== dialog || route.id !== id) return;
  const state = detailState(id);
  const ticket = slot.begin();
  withdrawing = true;
  cancel.disabled = true;
  confirm.disabled = true;
  confirm.textContent = '実行中…';
  dialog.append(notice('取り下げを実行中です。最大10秒お待ちください。'));
  dialog.setAttribute('aria-busy', 'true');
  dialog.focus();
  state.error = '';
  state.info = '';
  updateMenu();
  renderDetail(id);
  try {
    const data = await request(ticket, `/api/orders/${encodeURIComponent(id)}/withdraw`, true);
    if (!slot.current(ticket) || route.id !== id || modal !== dialog) return;
    const order = parseOrder(data);
    if (order.order_id !== id || order.status !== 'withdrawn') throw new ApiError('INVALID_RESPONSE');
    state.order = order;
    state.uncertain = false;
    state.forbiddenState = false;
    state.info = '取り下げ済みの状態を確認しました。結果は保存されています。';
    const cached = lists.orders.result;
    if (cached) cached.items = cached.items.map(item => 'order_id' in item && item.order_id === id ? order : item);
  } catch (error: unknown) {
    if (!slot.current(ticket) || route.id !== id || modal !== dialog) return;
    state.error = errorMessage(error);
    if (!(error instanceof ApiError) || error.code === 'UNCONFIRMED' || error.code === 'INVALID_RESPONSE' ||
        !Object.hasOwn({ INVALID_INPUT: 1, ORDER_NOT_FOUND: 1, ORDER_NOT_WITHDRAWABLE: 1,
          CLOCK_INCONSISTENT: 1, DATA_WRITE_FAILED: 1, FORBIDDEN: 1, METHOD_NOT_ALLOWED: 1 }, error.code)) {
      state.uncertain = true;
    }
    if (error instanceof ApiError && error.code === 'ORDER_NOT_WITHDRAWABLE') state.forbiddenState = true;
  } finally {
    if (slot.current(ticket) && route.id === id && modal === dialog) {
      slot.finish(ticket);
      withdrawing = false;
      renderDetail(id);
      updateMenu();
      closeModal();
    }
  }
}
history.replaceState(null, '', routeHash(route));
showScreen(false);
