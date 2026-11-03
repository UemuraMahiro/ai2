import {
  copyFilters, emptyFilters, formatDate, parseActivity, parseDashboard, parseOrder,
  parseResourceDetail, parseResources, requestLabels, resourceLabels, statusLabels,
  validateFormText, validateQuery,
} from './model';
import type {
  ActivityItem, Attributes, CreateOrderPayload, Dashboard, Filters, Page,
  PageSize, Resource, ResourceDetail, ResourceType, Status,
} from './model';
import { ApiError, errorMessage, RequestSlot, request } from './api';
import type { Ticket } from './api';
import { button, el, heading, notice, table } from './dom';

export type FeatureScreen =
  | 'new' | 'change' | 'delete' | 'lines' | 'routers' | 'resource-detail'
  | 'dashboard' | 'activity' | 'settings';

export interface FeatureRoute {
  screen: FeatureScreen;
  id: string | null;
}

export interface FormReturnRoute {
  screen: FeatureScreen | 'orders' | 'resources';
  id: string | null;
}
export type NavigateFeature = (route: FormReturnRoute) => void;
export type NavigateOrder = (id: string, returnTo: FeatureRoute) => void;

interface FeatureListState {
  filters: Filters;
  draft: Filters;
  size: PageSize;
  settingSize: PageSize;
  page: number;
  result: Page<Resource> | null;
  error: string;
  loading: boolean;
}

interface FormState {
  kind: ResourceType | null;
  resource: Resource | null;
  values: { name: string; location: string; detail: string };
  attributesValidated: boolean;
  stage: 'input' | 'confirm' | 'done';
  error: string;
  errorTone: 'error' | 'warning';
  info: string;
  key: string | null;
  payload: CreateOrderPayload | null;
  orderId: string | null;
  submitting: boolean;
  pickerQuery: string;
  pickerPage: number;
  pickerResult: Page<Resource> | null;
  pickerLoading: boolean;
  pickerError: string;
}

interface DetailState {
  result: ResourceDetail | null;
  page: number;
  error: string;
  loading: boolean;
}

const formKinds = ['new', 'change', 'delete'] as const;
type FormScreen = typeof formKinds[number];
const settingsKey = 'db-link.page-size';
function newList(size: PageSize): FeatureListState {
  return {
    filters: emptyFilters(), draft: emptyFilters(), size, settingSize: size, page: 1,
    result: null, error: '', loading: false,
  };
}

function newForm(): FormState {
  return {
    kind: null,
    resource: null,
    values: { name: '', location: '', detail: '' },
    attributesValidated: false,
    stage: 'input',
    error: '',
    errorTone: 'error',
    info: '',
    key: null,
    payload: null,
    orderId: null,
    submitting: false,
    pickerQuery: '',
    pickerPage: 1,
    pickerResult: null,
    pickerLoading: false,
    pickerError: '',
  };
}

function selectedFilter(kind: ResourceType): Filters {
  const filters = emptyFilters();
  filters.resource_type = [kind];
  return filters;
}

function toAttributes(values: FormState['values'], kind: ResourceType): Attributes {
  return kind === 'line'
    ? { name: values.name.trim(), location: values.location.trim(), plan_name: values.detail.trim() }
    : { name: values.name.trim(), location: values.location.trim(), model_name: values.detail.trim() };
}

function attributesFor(resource: Resource): FormState['values'] {
  return {
    name: resource.name,
    location: resource.location,
    detail: resource.resource_type === 'line' ? resource.plan_name : resource.model_name,
  };
}

function fieldsFor(kind: ResourceType): [keyof FormState['values'], string][] {
  return [
    ['name', kind === 'line' ? '回線名' : '機器名'],
    ['location', '設置場所'],
    ['detail', kind === 'line' ? 'プラン名' : '機種名'],
  ];
}

export class FeatureScreens {
  private readonly lists: Record<'lines' | 'routers', FeatureListState>;
  private readonly forms: Record<FormScreen, FormState> = {
    new: newForm(), change: newForm(), delete: newForm(),
  };
  private readonly details = new Map<string, DetailState>();
  private readonly reads = new RequestSlot();
  private readonly main: HTMLElement;
  private route: FeatureRoute = { screen: 'dashboard', id: null };
  private formReturnScreen: FormReturnRoute = { screen: 'dashboard', id: null };
  private preferredSize: PageSize = 20;
  private settingsNotice = '';
  private settingsSaved = false;
  private settingsReadFailed = false;
  private selectedSize: PageSize = 20;
  private activity: { result: Page<ActivityItem> | null; page: number; error: string; loading: boolean } = {
    result: null, page: 1, error: '', loading: false,
  };
  private dashboard: { result: Dashboard | null; error: string; loading: boolean } = {
    result: null, error: '', loading: false,
  };
  private detailSource: 'lines' | 'routers' = 'lines';

  constructor(main: HTMLElement, private readonly navigate: NavigateFeature, private readonly navigateOrder: NavigateOrder) {
    this.main = main;
    this.readSettings();
    this.lists = { lines: newList(this.preferredSize), routers: newList(this.preferredSize) };
  }

  routeChanged(): void {
    this.reads.cancel();
    for (const state of Object.values(this.lists)) state.loading = false;
    for (const state of this.details.values()) state.loading = false;
    this.dashboard.loading = false;
    this.activity.loading = false;
    for (const state of Object.values(this.forms)) state.pickerLoading = false;
  }

  setFormReturnRoute(route: FormReturnRoute): void {
    this.formReturnScreen = route;
  }

  navigationScreen(resourceDetail = false): FeatureScreen {
    return resourceDetail || this.route.screen === 'resource-detail' ? this.detailSource : this.route.screen;
  }

  preferredPageSize(): PageSize {
    return this.preferredSize;
  }

  render(route: FeatureRoute): void {
    if (!formKinds.includes(route.screen as FormScreen) && route.screen !== 'resource-detail') {
      this.formReturnScreen = { screen: route.screen, id: route.id };
    }
    this.route = route;
    this.main.setAttribute('aria-busy', 'false');
    switch (route.screen) {
      case 'new':
      case 'change':
      case 'delete':
        this.renderForm(route.screen);
        break;
      case 'lines':
      case 'routers':
        this.lists[route.screen].draft = copyFilters(this.lists[route.screen].filters);
        void this.loadResourceList(route.screen);
        break;
      case 'resource-detail':
        if (route.id) {
          this.renderResourceDetail(route.id);
          void this.loadResourceDetail(route.id);
        }
        break;
      case 'dashboard':
        void this.loadDashboard();
        break;
      case 'activity':
        void this.loadActivity();
        break;
      case 'settings':
        this.renderSettings();
        break;
    }
  }

  private readSettings(): void {
    try {
      const value = localStorage.getItem(settingsKey);
      if (value === null) {
        this.preferredSize = 20;
      } else if (value === '20' || value === '50' || value === '100') {
        this.preferredSize = Number(value) as PageSize;
      } else {
        this.preferredSize = 20;
        this.settingsNotice = '保存値が不正なため、20件を一時的に使用します。設定画面で保存し直してください。';
      }
      this.selectedSize = this.preferredSize;
    } catch {
      this.preferredSize = 20;
      this.selectedSize = 20;
      this.settingsReadFailed = true;
      this.settingsNotice = 'ブラウザー設定を読み込めません。20件を一時的に使用します。';
    }
  }

  private renderResourceList(screen: 'lines' | 'routers'): void {
    const state = this.lists[screen];
    if (state.settingSize !== this.preferredSize) {
      state.settingSize = this.preferredSize;
      state.size = this.preferredSize;
      state.page = 1;
    }
    const kind: ResourceType = screen === 'lines' ? 'line' : 'router';
    this.main.replaceChildren(heading(screen === 'lines' ? '回線一覧' : 'ルーター一覧'));
    this.main.append(el('p', '現在の管理対象を参照できます。申込の受付ではこの台帳は変更されません。', 'lead'));

    const form = el('form', undefined, 'panel search-panel');
    const label = el('label', 'キーワード', 'query-label');
    label.htmlFor = `${screen}-query`;
    const query = el('input');
    query.type = 'text';
    query.id = `${screen}-query`;
    query.value = state.draft.q;
    query.autocomplete = 'off';
    query.setAttribute('aria-describedby', `${screen}-query-help`);
    const help = el('p', 'ID・名称・設置場所で検索できます。100文字以内。', 'hint');
    help.id = `${screen}-query-help`;
    query.addEventListener('input', () => { state.draft.q = query.value; });
    const actions = el('div', undefined, 'actions');
    const search = el('button', '検索', 'button primary');
    search.type = 'submit';
    actions.append(search, button('クリア', () => {
      state.filters = selectedFilter(kind);
      state.draft = copyFilters(state.filters);
      state.page = 1;
      this.renderResourceList(screen);
      void this.loadResourceList(screen);
    }));
    form.append(label, query, help, actions);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const error = validateQuery(query.value, false);
      if (error) {
        state.error = error;
        this.renderResourceList(screen);
        return;
      }
      state.filters = selectedFilter(kind);
      state.filters.q = query.value;
      state.page = 1;
      state.error = '';
      void this.loadResourceList(screen);
    });

    const resultPanel = el('section', undefined, 'panel result-panel');
    resultPanel.setAttribute('aria-label', '検索結果');
    resultPanel.setAttribute('aria-busy', String(state.loading));
    const toolbar = el('div', undefined, 'result-toolbar');
    toolbar.append(el('h2', state.result ? `検索結果: ${state.result.total}件` : '検索結果'));
    const sizeLabel = el('label', '表示件数 ', 'size-label');
    const size = el('select');
    size.setAttribute('aria-label', '表示件数');
    this.addPageSizes(size, state.size);
    size.addEventListener('change', () => {
      const parsed = this.pageSize(size.value);
      if (!parsed) return;
      state.size = parsed;
      state.page = 1;
      void this.loadResourceList(screen);
    });
    sizeLabel.append(size);
    toolbar.append(sizeLabel);
    resultPanel.append(toolbar);
    if (state.loading) resultPanel.append(notice('読み込み中です。'));
    if (state.error) {
      resultPanel.append(notice(state.error, true), button('再取得', () => { void this.loadResourceList(screen); }));
    }
    if (state.result) {
      if (state.result.total === 0) resultPanel.append(notice('該当するデータはありません。'));
      else {
        const grid = table(
          ['リソースID', '名称', '設置場所', kind === 'line' ? 'プラン名' : '機種名'],
          screen === 'lines' ? '回線一覧' : 'ルーター一覧',
        );
        for (const item of state.result.items) {
          const row = el('tr');
          const cell = el('td');
          const link = el('a', item.resource_id, 'id-link');
          link.href = `#resource/${encodeURIComponent(item.resource_id)}`;
          link.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            this.detailSource = screen;
            this.navigate({ screen: 'resource-detail', id: item.resource_id });
          });
          cell.append(link);
          row.append(cell, el('td', item.name), el('td', item.location),
            el('td', item.resource_type === 'line' ? item.plan_name : item.model_name));
          grid.body.append(row);
        }
        resultPanel.append(grid.wrapper);
      }
      const pages = Math.max(1, Math.ceil(state.result.total / state.result.page_size));
      resultPanel.append(this.pagination(state.page, pages, state.loading,
        () => { state.page = Math.max(1, state.page - 1); void this.loadResourceList(screen); },
        () => { state.page = Math.min(pages, state.page + 1); void this.loadResourceList(screen); }));
    }
    this.main.append(form, resultPanel);
    const newOrder = button('新規申込', () => this.navigate({ screen: 'new', id: null }), 'button primary');
    newOrder.classList.add('screen-action');
    this.main.insertBefore(newOrder, form);
    if (!state.result && !state.loading && !state.error) void this.loadResourceList(screen);
  }

  private async loadResourceList(screen: 'lines' | 'routers'): Promise<void> {
    const state = this.lists[screen];
    const ticket = this.reads.begin();
    const filters = copyFilters(state.filters);
    state.loading = true;
    state.error = '';
    this.renderResourceList(screen);
    try {
      const query = new URLSearchParams({
        q: filters.q, resource_type: screen === 'lines' ? 'line' : 'router',
        page: String(state.page), page_size: String(state.size),
      });
      const result = parseResources(await request(ticket, `/api/resources?${query.toString()}`));
      if (!this.reads.current(ticket) || this.route.screen !== screen) return;
      state.result = result;
      state.page = result.page;
      state.size = result.page_size;
    } catch (error: unknown) {
      if (!this.reads.current(ticket) || this.route.screen !== screen) return;
      state.error = errorMessage(error);
    } finally {
      if (this.reads.current(ticket) && this.route.screen === screen) {
        this.reads.finish(ticket);
        state.loading = false;
        this.renderResourceList(screen);
      }
    }
  }

  private renderResourceDetail(id: string): void {
    const state = this.details.get(id) ?? { result: null, page: 1, error: '', loading: false };
    this.main.setAttribute('aria-busy', String(state.loading));
    this.details.set(id, state);
    if (state.result && state.result.orders.page_size !== this.preferredSize) state.page = 1;
    this.main.replaceChildren(
      button('一覧へ戻る', () => this.navigate({ screen: this.detailSource, id: null }), 'button'),
      heading('リソース詳細'),
    );
    if (state.loading) this.main.append(notice('詳細を読み込み中です。'));
    if (state.error) this.main.append(notice(state.error, true), button('再取得', () => { void this.loadResourceDetail(id); }));
    const result = state.result;
    if (!result) {
      return;
    }
    const resource = result.resource;
    const details = el('section', undefined, 'panel');
    details.append(el('h2', '現在の管理情報'));
    const facts = el('dl', undefined, 'facts');
    const values: [string, string][] = [
      ['リソースID', resource.resource_id],
      ['種別', resourceLabels[resource.resource_type]],
      [resource.resource_type === 'line' ? '回線名' : '機器名', resource.name],
      ['設置場所', resource.location],
      [resource.resource_type === 'line' ? 'プラン名' : '機種名',
        resource.resource_type === 'line' ? resource.plan_name : resource.model_name],
    ];
    for (const [label, value] of values) facts.append(el('dt', label), el('dd', value));
    details.append(facts);
    const orders = el('section', undefined, 'panel');
    orders.append(el('h2', '関連オーダー'), el('p', '申込当時の情報はオーダー詳細で確認できます。', 'hint'));
    const pageSize = result.orders.page_size;
    const pageCount = Math.max(1, Math.ceil(result.orders.total / pageSize));
    if (!result.orders.total) orders.append(notice('関連するオーダーはありません。'));
    else {
      const grid = table(['オーダーID', '申込種別', '状態', '申請日時', '更新日時'], '関連オーダー');
      for (const order of result.orders.items) {
        const row = el('tr');
        const cell = el('td');
        const link = el('a', order.order_id, 'id-link');
        link.href = `#orders/${encodeURIComponent(order.order_id)}`;
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          this.navigateOrder(order.order_id, this.route);
        });
        cell.append(link);
        row.append(cell, el('td', requestLabels[order.request_type]),
          this.statusCell(order.status), el('td', formatDate(order.applied_at)), el('td', formatDate(order.updated_at)));
        grid.body.append(row);
      }
      orders.append(grid.wrapper);
      orders.append(this.pagination(result.orders.page, pageCount, state.loading,
        () => { state.page = Math.max(1, state.page - 1); void this.loadResourceDetail(id); },
        () => { state.page = Math.min(pageCount, state.page + 1); void this.loadResourceDetail(id); }));
    }
    this.main.append(details, orders);
  }

  private async loadResourceDetail(id: string): Promise<void> {
    const state = this.details.get(id) ?? { result: null, page: 1, error: '', loading: false };
    this.details.set(id, state);
    const ticket = this.reads.begin();
    state.loading = true;
    state.error = '';
    this.renderResourceDetail(id);
    try {
      const result = parseResourceDetail(await request(ticket,
        `/api/resources/${encodeURIComponent(id)}?page=${state.page}&page_size=${this.preferredSize}`));
      if (!this.reads.current(ticket) || this.route.screen !== 'resource-detail' || this.route.id !== id) return;
      state.result = result;
      state.page = result.orders.page;
    } catch (error: unknown) {
      if (!this.reads.current(ticket) || this.route.screen !== 'resource-detail' || this.route.id !== id) return;
      state.error = errorMessage(error);
    } finally {
      if (this.reads.current(ticket) && this.route.screen === 'resource-detail' && this.route.id === id) {
        this.reads.finish(ticket);
        state.loading = false;
        this.renderResourceDetail(id);
      }
    }
  }

  private renderDashboard(): void {
    this.main.replaceChildren(heading('ダッシュボード'),
      el('p', '受付中・処理中のオーダー状況を確認できます。', 'lead'));
    const state = this.dashboard;
    this.main.setAttribute('aria-busy', String(state.loading));
    if (state.loading) this.main.append(notice('読み込み中です。'));
    if (state.error) this.main.append(notice(state.error, true), button('再取得', () => { void this.loadDashboard(); }));
    if (!state.result) {
      if (!state.loading && !state.error) void this.loadDashboard();
      return;
    }
    const counts = el('section', undefined, 'dashboard-counts');
    for (const [label, value, status] of [
      ['受付中', state.result.counts.received, 'received'],
      ['処理中', state.result.counts.processing, 'processing'],
    ] as const) {
      const card = el('article', undefined, 'panel count-card');
      card.append(el('h2', label), el('p', `${value}件`, `count-value ${status}`));
      counts.append(card);
    }
    const section = el('section', undefined, 'panel');
    section.append(el('h2', '確認が必要なオーダー'), el('p', '更新日時の新しい順に最大5件を表示しています。', 'hint'));
    if (!state.result.items.length) section.append(notice('確認が必要なオーダーはありません。'));
    else {
      const grid = table(['オーダーID', '対象', '申込種別', '更新日時', '状態'], '確認が必要なオーダー');
      for (const order of state.result.items) {
        const row = el('tr');
        const cell = el('td');
        const link = el('a', order.order_id, 'id-link');
        link.href = `#orders/${encodeURIComponent(order.order_id)}`;
        link.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          this.navigateOrder(order.order_id, this.route);
        });
        cell.append(link);
        row.append(cell, el('td', resourceLabels[order.resource_type]), el('td', requestLabels[order.request_type]),
          el('td', formatDate(order.updated_at)), this.statusCell(order.status));
        grid.body.append(row);
      }
      section.append(grid.wrapper);
    }
    this.main.append(counts, section);
  }

  private async loadDashboard(): Promise<void> {
    const state = this.dashboard;
    const ticket = this.reads.begin();
    state.loading = true;
    state.error = '';
    this.renderDashboard();
    try {
      const result = parseDashboard(await request(ticket, '/api/dashboard'));
      if (!this.reads.current(ticket) || this.route.screen !== 'dashboard') return;
      state.result = result;
    } catch (error: unknown) {
      if (!this.reads.current(ticket) || this.route.screen !== 'dashboard') return;
      state.error = errorMessage(error);
    } finally {
      if (this.reads.current(ticket) && this.route.screen === 'dashboard') {
        this.reads.finish(ticket);
        state.loading = false;
        this.renderDashboard();
      }
    }
  }

  private renderActivity(): void {
    const state = this.activity;
    if (state.result && state.result.page_size !== this.preferredSize) state.page = 1;
    this.main.replaceChildren(heading('通知・操作履歴'),
      el('p', 'オーダーの状態が記録された日時を新しい順に確認できます。', 'lead'));
    const section = el('section', undefined, 'panel');
    const toolbar = el('div', undefined, 'result-toolbar');
    section.setAttribute('aria-busy', String(state.loading));
    toolbar.append(el('h2', state.result ? `履歴: ${state.result.total}件` : '履歴'));
    const sizeLabel = el('label', '表示件数 ', 'size-label');
    const size = el('select');
    size.setAttribute('aria-label', '表示件数');
    this.addPageSizes(size, this.preferredSize);
    size.disabled = true;
    sizeLabel.append(size);
    toolbar.append(sizeLabel);
    section.append(toolbar);
    if (state.loading) section.append(notice('読み込み中です。'));
    if (state.error) section.append(notice(state.error, true), button('再取得', () => { void this.loadActivity(); }));
    if (state.result) {
      if (!state.result.total) section.append(notice('履歴はありません。'));
      else {
        const grid = table(['発生日時', 'オーダーID', '状態', '対象', '申込種別', 'リソースID'], '通知・操作履歴');
        for (const event of state.result.items) {
          const row = el('tr');
          const idCell = el('td');
          const link = el('a', event.order_id, 'id-link');
          link.href = `#orders/${encodeURIComponent(event.order_id)}`;
          link.addEventListener('click', click => {
            if (click.ctrlKey || click.metaKey || click.shiftKey || click.altKey) return;
            click.preventDefault();
            this.navigateOrder(event.order_id, this.route);
          });
          idCell.append(link);
          row.append(el('td', formatDate(event.occurred_at)), idCell,
            this.statusCell(event.status), el('td', resourceLabels[event.resource_type]),
            el('td', requestLabels[event.request_type]), el('td', event.resource_id || '未割当'));
          grid.body.append(row);
        }
        section.append(grid.wrapper);
        const pages = Math.max(1, Math.ceil(state.result.total / state.result.page_size));
        section.append(this.pagination(state.result.page, pages, state.loading,
          () => { state.page = Math.max(1, state.page - 1); void this.loadActivity(); },
          () => { state.page = Math.min(pages, state.page + 1); void this.loadActivity(); }));
      }
    }
    this.main.append(section);
    if (!state.result && !state.loading && !state.error) void this.loadActivity();
  }

  private async loadActivity(): Promise<void> {
    const state = this.activity;
    const ticket = this.reads.begin();
    state.loading = true;
    state.error = '';
    this.renderActivity();
    try {
      const result = parseActivity(await request(ticket,
        `/api/activity?page=${state.page}&page_size=${this.preferredSize}`));
      if (!this.reads.current(ticket) || this.route.screen !== 'activity') return;
      state.result = result;
      state.page = result.page;
    } catch (error: unknown) {
      if (!this.reads.current(ticket) || this.route.screen !== 'activity') return;
      state.error = errorMessage(error);
    } finally {
      if (this.reads.current(ticket) && this.route.screen === 'activity') {
        this.reads.finish(ticket);
        state.loading = false;
        this.renderActivity();
      }
    }
  }

  private renderSettings(): void {
    this.selectedSize = this.preferredSize;
    this.main.replaceChildren(heading('設定'), el('p', '一覧で一度に表示する件数を設定します。', 'lead'));
    const form = el('form', undefined, 'panel settings-panel');
    form.append(el('h2', '一覧の初期表示件数'));
    const options = el('fieldset');
    options.append(el('legend', '表示件数'));
    for (const value of [20, 50, 100] as const) {
      const label = el('label', undefined, 'check-label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'page-size-setting';
      radio.value = String(value);
      radio.checked = this.selectedSize === value;
      radio.addEventListener('change', () => { this.selectedSize = value; });
      label.append(radio, document.createTextNode(`${value}件`));
      options.append(label);
    }
    form.append(options, el('p', '対象: オーダー / 回線 / ルーター / 通知・操作履歴。表示中の一覧には直ちに反映されません。', 'hint'));
    if (this.settingsNotice) form.append(notice(this.settingsNotice, this.settingsReadFailed,
      this.settingsSaved ? 'success' : undefined));
    const actions = el('div', undefined, 'actions');
    const save = el('button', '保存', 'button primary');
    save.type = 'submit';
    const cancel = button('キャンセル', () => this.renderSettings());
    actions.append(save, cancel);
    form.append(actions);
    form.addEventListener('submit', event => {
      event.preventDefault();
      try {
        localStorage.setItem(settingsKey, String(this.selectedSize));
        this.preferredSize = this.selectedSize;
        this.settingsNotice = '表示件数を保存しました。次に一覧を開いたときに適用されます。';
        this.settingsReadFailed = false;
        this.settingsSaved = true;
      } catch {
        this.settingsNotice = '設定を保存できませんでした。前回の設定を維持します。';
        this.settingsReadFailed = true;
        this.settingsSaved = false;
      }
      this.renderSettings();
    });
    this.main.append(form);
  }

  private renderForm(screen: FormScreen): void {
    const state = this.forms[screen];
    if (state.stage === 'done' && state.orderId) {
      this.main.replaceChildren(heading('申込を受け付けました。'));
      this.main.append(notice(`オーダーID: ${state.orderId}`, false, 'success'));
      const link = el('a', 'オーダー詳細を確認', 'id-link');
      link.href = `#orders/${encodeURIComponent(state.orderId)}`;
      link.addEventListener('click', event => {
        event.preventDefault();
        this.navigateOrder(state.orderId as string, this.route);
      });
      this.main.append(link, el('div', undefined, 'actions'),
        button('続けて申込', () => {
          this.forms[screen] = newForm();
          this.renderForm(screen);
        }, 'button'));
      return;
    }

    const title = screen === 'new' ? '新規作成申込' : screen === 'change' ? '変更申込' : '廃止申込';
    this.main.replaceChildren(heading(title));
    if (state.info) this.main.append(notice(state.info));
    if (state.error) {
      const errorNotice = notice(state.error, true, state.errorTone === 'warning' ? 'warning' : undefined);
      errorNotice.id = 'application-error';
      this.main.append(errorNotice);
    }

    if (state.stage === 'input') {
      const form = el('form', undefined, 'panel application-form');
      form.setAttribute('aria-busy', String(state.submitting));
      if (screen === 'new') {
        form.append(this.resourceTypeSelect(state, screen));
        if (state.kind) form.append(this.attributeInputs(state, screen));
        else form.append(notice('申込対象の種別を選択してください。'));
        form.append(el('p', 'リソースIDは申込時点では未割当です。', 'hint'));
      } else {
        const pickerScreen = screen;
        form.append(this.resourceTypeSelect(state, screen));
        const selectTarget = button(state.resource ? '対象を変更' : '対象を選択…',
          () => this.openPicker(pickerScreen), 'button');
        selectTarget.id = 'select-resource';
        selectTarget.disabled = state.submitting || state.key !== null;
        form.append(selectTarget);
        if (state.resource) {
          form.append(this.resourceFacts(state.resource, screen === 'delete' ? '廃止対象の現在情報' : '現在の管理情報'));
          if (screen === 'change') form.append(this.attributeInputs(state, screen));
        } else form.append(notice('対象リソースを選択してください。'));
      }
      const actions = el('div', undefined, 'actions');
      actions.append(button('キャンセル', () => this.cancelForm(screen)));
      const next = el('button', '確認へ', 'button primary');
      next.type = 'submit';
      next.disabled = state.submitting;
      actions.append(next);
      form.append(actions);
      form.addEventListener('submit', event => {
        event.preventDefault();
        this.validateAndConfirm(screen);
      });
      this.main.append(form);
      if (screen !== 'new' && (state.pickerResult || state.pickerLoading || state.pickerError)) {
        this.renderPicker(screen);
      }
      return;
    }

    const confirmation = this.confirmation(screen, state);
    confirmation.setAttribute('aria-busy', String(state.submitting));
    this.main.append(confirmation);
    const actions = el('div', undefined, 'actions');
    actions.append(button('入力に戻る', () => {
      state.stage = 'input';
      state.error = '';
      this.renderForm(screen);
    }));
    const submit = button(state.submitting ? '送信中…' : state.key ? '同じ内容で再送' : '申込を確定',
      () => { void this.submitForm(screen); }, 'button primary');
    submit.disabled = state.submitting;
    actions.append(submit, button('キャンセル', () => this.cancelForm(screen)));
    this.main.append(actions);
  }

  private resourceTypeSelect(state: FormState, screen: FormScreen): HTMLElement {
    const fieldset = el('fieldset');
    fieldset.append(el('legend', 'リソース種別'));
    for (const kind of ['line', 'router'] as const) {
      const label = el('label', undefined, 'check-label');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = `${screen}-resource-type`;
      radio.id = `${screen}-resource-type-${kind}`;
      radio.value = kind;
      radio.checked = state.kind === kind;
      radio.disabled = state.submitting || state.key !== null;
      radio.addEventListener('change', () => {
        state.kind = kind;
        state.resource = null;
        state.values = { name: '', location: '', detail: '' };
        state.attributesValidated = false;
        state.error = '';
        this.renderForm(screen);
      });
      label.append(radio, document.createTextNode(resourceLabels[kind]));
      fieldset.append(label);
    }
    return fieldset;
  }

  private attributeInputs(state: FormState, screen: FormScreen): HTMLElement {
    const container = el('section', undefined, 'attribute-fields');
    if (!state.kind) return container;
    if (screen === 'change' && state.resource) {
      const current = attributesFor(state.resource);
      const facts = el('dl', undefined, 'facts');
      for (const [key, label] of fieldsFor(state.kind)) facts.append(el('dt', label), el('dd', current[key]));
      container.append(el('h2', '現在の属性'), facts);
    }
    for (const [key, labelText] of fieldsFor(state.kind)) {
      const row = el('div', undefined, 'attribute-row');
      const label = el('label', `${labelText}（必須）`, 'query-label');
      const control = el('div', undefined, 'field-control');
      const input = el('input');
      input.type = 'text';
      input.id = `${screen}-${key}`;
      input.value = state.values[key];
      label.htmlFor = input.id;
      const count = el('p', `${Array.from(input.value.trim()).length}/100`, 'character-count');
      count.id = `${input.id}-count`;
      input.setAttribute('aria-describedby', count.id);
      const errorText = el('p', undefined, 'field-error');
      errorText.id = `${input.id}-error`;
      const updateError = (): void => {
        const invalid = state.attributesValidated && Boolean(validateFormText(input.value));
        input.setAttribute('aria-invalid', String(invalid));
        errorText.textContent = invalid ? `${labelText}を前後空白を除いて1〜100文字で入力してください。` : '';
        errorText.hidden = !invalid;
        input.setAttribute('aria-describedby', `${count.id}${invalid ? ` ${errorText.id}` : ''}`);
      };
      updateError();
      input.disabled = state.submitting || state.key !== null;
      input.addEventListener('input', () => {
        state.values[key] = input.value;
        state.error = '';
        this.main.querySelector('#application-error')?.remove();
        count.textContent = `${Array.from(input.value.trim()).length}/100`;
        updateError();
      });
      control.append(input, errorText);
      row.append(label, control, count);
      container.append(row);
    }
    return container;
  }

  private resourceFacts(resource: Resource, title: string): HTMLElement {
    const section = el('section', undefined, 'panel');
    section.append(el('h2', title));
    const facts = el('dl', undefined, 'facts');
    const entries: [string, string][] = [
      ['リソースID', resource.resource_id],
      ['リソース種別', resourceLabels[resource.resource_type]],
      [resource.resource_type === 'line' ? '回線名' : '機器名', resource.name],
      ['設置場所', resource.location],
      [resource.resource_type === 'line' ? 'プラン名' : '機種名',
        resource.resource_type === 'line' ? resource.plan_name : resource.model_name],
    ];
    for (const [label, value] of entries) facts.append(el('dt', label), el('dd', value));
    section.append(facts);
    return section;
  }

  private validateAndConfirm(screen: FormScreen): void {
    const state = this.forms[screen];
    let focusTarget: string | null = null;
    state.error = '';
    state.errorTone = 'error';
    if (!state.kind) {
      state.error = 'リソース種別を選択してください。';
      focusTarget = `${screen}-resource-type-line`;
    } else if (screen !== 'new' && !state.resource) {
      state.error = '対象リソースを選択してください。';
      focusTarget = 'select-resource';
    } else if (screen !== 'delete') {
      state.attributesValidated = true;
      const invalid = fieldsFor(state.kind).find(([key]) => validateFormText(state.values[key]));
      if (invalid) {
        state.error = `${invalid[1]}を前後空白を除いて1〜100文字で入力してください。`;
        focusTarget = `${screen}-${invalid[0]}`;
      } else if (screen === 'change' && state.resource &&
        JSON.stringify(toAttributes(state.values, state.kind)) === JSON.stringify(toAttributes(attributesFor(state.resource), state.kind))) {
        state.error = '変更する項目がありません。少なくとも1項目を変更してください。';
        focusTarget = `${screen}-name`;
      }
    }
    if (state.error) {
      this.renderForm(screen);
      if (focusTarget) this.main.querySelector<HTMLElement>(`#${focusTarget}`)?.focus();
      return;
    }
    state.stage = 'confirm';
    this.renderForm(screen);
  }

  private confirmation(screen: FormScreen, state: FormState): HTMLElement {
    const section = el('section', undefined, 'panel');
    section.append(el('h2', '申込内容の確認'),
      el('p', `申込種別: ${requestLabels[screen === 'new' ? 'create' : screen === 'change' ? 'change' : 'delete']}`),
      el('p', `リソース種別: ${state.kind ? resourceLabels[state.kind] : '未選択'}`),
      el('p', `リソースID: ${screen === 'new' ? '未割当' : state.resource?.resource_id ?? '未選択'}`));
    if (state.kind && screen === 'change' && state.resource) {
      const before = attributesFor(state.resource);
      const after = state.values;
      const grid = table(['項目', '変更前', '変更後'], '申込内容');
      for (const [key, label] of fieldsFor(state.kind)) {
        const row = el('tr');
        const th = el('th', label);
        th.scope = 'row';
        row.append(th, el('td', before[key]), el('td', after[key]));
        grid.body.append(row);
      }
      section.append(grid.wrapper);
    } else if (state.kind && screen === 'delete' && state.resource) {
      section.append(this.resourceFacts(state.resource, '廃止対象'));
    } else if (state.kind) {
      const facts = el('dl', undefined, 'facts');
      for (const [key, label] of fieldsFor(state.kind)) {
        facts.append(el('dt', label), el('dd', state.values[key].trim()));
      }
      section.append(facts);
    }
    section.append(el('p', '確定すると受付中のオーダーとして保存されます。台帳は変更されません。', 'hint'));
    return section;
  }

  private async submitForm(screen: FormScreen): Promise<void> {
    const state = this.forms[screen];
    if (state.submitting || !state.kind) return;
    if (!state.key || !state.payload) {
      state.key = crypto.randomUUID();
      state.payload = {
        resource_type: state.kind,
        request_type: screen === 'new' ? 'create' : screen === 'change' ? 'change' : 'delete',
        resource_id: screen === 'new' ? null : state.resource?.resource_id ?? null,
        ...(screen === 'delete' ? {} : { attributes: toAttributes(state.values, state.kind) }),
      };
    }
    const ticket: Ticket = { id: Date.now(), controller: new AbortController() };
    state.submitting = true;
    state.error = '';
    this.renderForm(screen);
    try {
      const result = parseOrder(await request(ticket, '/api/orders', {
        method: 'POST',
        body: state.payload,
        headers: { 'Idempotency-Key': state.key },
      }));
      state.orderId = result.order_id;
      state.key = null;
      state.payload = null;
      state.stage = 'done';
      state.info = '受付結果を確認できました。';
    } catch (error: unknown) {
      state.error = errorMessage(error);
      state.errorTone = !(error instanceof ApiError) ||
        error.code === 'UNCONFIRMED' || error.code === 'INVALID_RESPONSE' ? 'warning' : 'error';
      if (error instanceof ApiError && error.code === 'INVALID_INPUT') {
        state.key = null;
        state.payload = null;
        state.stage = 'input';
      }
    } finally {
      state.submitting = false;
      if (this.route.screen === screen) this.renderForm(screen);
    }
  }

  private cancelForm(screen: FormScreen): void {
    if (this.forms[screen].submitting) return;
    this.forms[screen] = newForm();
    this.navigate(this.formReturnScreen);
  }

  private openPicker(screen: 'change' | 'delete'): void {
    const state = this.forms[screen];
    state.pickerQuery = '';
    state.pickerPage = 1;
    state.pickerResult = null;
    state.pickerError = '';
    state.pickerLoading = false;
    this.renderPicker(screen, true);
    void this.loadPicker(screen);
  }

  private renderPicker(screen: 'change' | 'delete', open = false): void {
    const state = this.forms[screen];
    let dialog = this.main.querySelector<HTMLDialogElement>('#resource-picker');
    if (!dialog) {
      dialog = el('dialog', undefined, 'confirm-dialog');
      dialog.id = 'resource-picker';
      dialog.setAttribute('aria-labelledby', 'picker-title');
      this.main.append(dialog);
    }
    dialog.replaceChildren(el('h2', '対象リソースを選択'), el('p', 'キーワードで検索し、対象を選択してください。', 'hint'));
    const title = dialog.querySelector('h2');
    if (title) title.id = 'picker-title';
    const form = el('form');
    const label = el('label', 'キーワード', 'query-label');
    label.htmlFor = 'picker-query';
    const input = el('input');
    input.type = 'text';
    input.id = 'picker-query';
    input.value = state.pickerQuery;
    const search = el('button', '検索', 'button primary');
    search.type = 'submit';
    form.append(label, input, search);
    form.addEventListener('submit', event => {
      event.preventDefault();
      state.pickerQuery = input.value;
      const error = validateQuery(input.value, false);
      if (error) {
        state.pickerError = error;
        this.renderPicker(screen);
        return;
      }
      state.pickerPage = 1;
      void this.loadPicker(screen);
    });
    dialog.append(form);
    dialog.setAttribute('aria-busy', String(state.pickerLoading));
    if (state.pickerLoading) dialog.append(notice('読み込み中です。'));
    if (state.pickerError) dialog.append(notice(state.pickerError, true));
    if (state.pickerResult) {
      if (!state.pickerResult.total) dialog.append(notice('該当するリソースはありません。'));
      else {
        const grid = table(
          ['リソースID', '名称', '設置場所', state.kind === 'line' ? 'プラン名' : '機種名', screen === 'change' ? '変更対象' : '廃止対象'],
          '対象リソース',
        );
        for (const item of state.pickerResult.items) {
          const row = el('tr');
          row.append(el('td', item.resource_id), el('td', item.name), el('td', item.location),
            el('td', item.resource_type === 'line' ? item.plan_name : item.model_name));
          const cell = el('td');
          cell.append(button('選択', () => {
            const hadPreviousResource = state.resource !== null;
            state.resource = item;
            if (screen === 'change' && !hadPreviousResource) state.values = attributesFor(item);
            state.pickerResult = null;
            dialog?.close();
            this.renderForm(screen);
          }));
          row.append(cell);
          grid.body.append(row);
        }
        dialog.append(grid.wrapper);
        const pages = Math.max(1, Math.ceil(state.pickerResult.total / state.pickerResult.page_size));
        dialog.append(this.pagination(state.pickerResult.page, pages, state.pickerLoading,
          () => { state.pickerPage = Math.max(1, state.pickerPage - 1); void this.loadPicker(screen); },
          () => { state.pickerPage = Math.min(pages, state.pickerPage + 1); void this.loadPicker(screen); }));
      }
    }
    const close = button('閉じる', () => dialog?.close());
    dialog.append(el('div', undefined, 'actions'), close);
    if (open && !dialog.open) dialog.showModal();
  }

  private async loadPicker(screen: 'change' | 'delete'): Promise<void> {
    const state = this.forms[screen];
    if (!state.kind) return;
    const ticket = this.reads.begin();
    state.pickerLoading = true;
    state.pickerError = '';
    this.renderPicker(screen);
    try {
      const query = new URLSearchParams({
        q: state.pickerQuery, resource_type: state.kind,
        page: String(state.pickerPage), page_size: String(this.preferredSize),
      });
      state.pickerResult = parseResources(await request(ticket, `/api/resources?${query.toString()}`));
      state.pickerPage = state.pickerResult.page;
    } catch (error: unknown) {
      if (!this.reads.current(ticket)) return;
      state.pickerError = errorMessage(error);
    } finally {
      if (this.reads.current(ticket)) {
        this.reads.finish(ticket);
        state.pickerLoading = false;
        this.renderPicker(screen);
      }
    }
  }

  private statusCell(status: Status): HTMLTableCellElement {
    const cell = el('td');
    cell.append(el('span', statusLabels[status], `badge ${status}`));
    return cell;
  }

  private pagination(
    page: number, pages: number, loading: boolean, previousAction: () => void, nextAction: () => void,
  ): HTMLElement {
    const controls = el('div', undefined, 'pagination');
    const previous = button('前へ', previousAction);
    previous.disabled = loading || page <= 1;
    const next = button('次へ', nextAction);
    next.disabled = loading || page >= pages;
    controls.append(previous, el('span', `${page} / ${pages}ページ`), next);
    return controls;
  }

  private addPageSizes(select: HTMLSelectElement, selected: PageSize): void {
    for (const value of [20, 50, 100] as const) {
      const option = el('option', `${value}件`);
      option.value = String(value);
      option.selected = value === selected;
      select.append(option);
    }
  }

  private pageSize(value: string): PageSize | null {
    if (value === '20' || value === '50' || value === '100') return Number(value) as PageSize;
    return null;
  }
}
