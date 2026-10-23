export const resourceLabels = { line: '回線', router: 'ルーター' } as const;
export const requestLabels = { create: '新規作成', change: '変更', delete: '廃止' } as const;
export const statusLabels = {
  received: '受付中', processing: '処理中', completed: '完了', withdrawn: '取り下げ',
} as const;

export type ResourceType = keyof typeof resourceLabels;
export type RequestType = keyof typeof requestLabels;
export type Status = keyof typeof statusLabels;
export type PageSize = 20 | 50 | 100;

export interface OrderSummary {
  order_id: string;
  resource_type: ResourceType;
  request_type: RequestType;
  status: Status;
  applied_at: string;
  updated_at: string;
}

export interface Attributes {
  name: string;
  location: string;
  plan_name?: string;
  model_name?: string;
}

export interface Order extends OrderSummary {
  resource_id: string | null;
  detail: { before: Attributes | null; after: Attributes | null; changed_fields: string[] };
  status_history: { status: Status; occurred_at: string }[];
}

export type Resource = {
  resource_id: string; name: string; location: string;
} & ({ resource_type: 'line'; plan_name: string } | { resource_type: 'router'; model_name: string });

export interface Page<T> { items: T[]; total: number; page: number; page_size: PageSize }

export interface ResourceDetail {
  resource: Resource;
  orders: Page<OrderSummary>;
}

export interface DashboardItem {
  order_id: string;
  resource_id: string;
  resource_type: ResourceType;
  request_type: RequestType;
  status: Status;
  updated_at: string;
}

export interface Dashboard {
  counts: { received: number; processing: number };
  items: DashboardItem[];
}

export interface ActivityItem {
  order_id: string;
  status: Status;
  resource_id: string;
  resource_type: ResourceType;
  request_type: RequestType;
  occurred_at: string;
  event_index: number;
}

export interface CreateOrderPayload {
  resource_type: ResourceType;
  request_type: RequestType;
  resource_id: string | null;
  attributes?: { name: string; location: string; plan_name?: string; model_name?: string };
}

export interface Filters {
  q: string;
  resource_type: ResourceType[];
  request_type: RequestType[];
  status: Status[];
}

export const emptyFilters = (): Filters => ({ q: '', resource_type: [], request_type: [], status: [] });
export const copyFilters = (f: Filters): Filters => ({
  q: f.q, resource_type: [...f.resource_type], request_type: [...f.request_type], status: [...f.status],
});

const count = (s: string): number => [...s].length;

export function validateFormText(value: string): string {
  const trimmed = value.trim();
  const length = count(trimmed);
  if (length < 1 || length > 100) {
    return '各入力項目は前後空白を除去して1〜100文字で入力してください。';
  }
  return '';
}

export function validateQuery(q: string, orders: boolean): string {
  if (!orders) return count(q) > 100 ? 'キーワードは空白を含め100文字以内で入力してください。' : '';
  if (count(q) > 1000) return 'ID検索は空白・カンマを含め1,000文字以内で入力してください。';
  const terms = q.split(',').map(s => s.trim()).filter(s => s !== '');
  if (terms.length > 20) return 'ID検索は空の語を除き20語以内で指定してください。';
  if (terms.some(s => count(s) > 64)) return 'ID検索の各語は前後空白を除き64文字以内で入力してください。';
  return '';
}

export function queryString(f: Filters, page: number, size: PageSize, orders: boolean): string {
  const params = new URLSearchParams({ q: f.q, page: String(page), page_size: String(size) });
  for (const value of f.resource_type) params.append('resource_type', value);
  if (orders) {
    for (const value of f.request_type) params.append('request_type', value);
    for (const value of f.status) params.append('status', value);
  }
  return params.toString();
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('INVALID_RESPONSE');
  return value as Record<string, unknown>;
}

function string(value: unknown): string {
  if (typeof value !== 'string') throw new Error('INVALID_RESPONSE');
  return value;
}

function enumValue<T extends string>(value: unknown, labels: Record<T, string>): T {
  if (typeof value !== 'string' || !Object.hasOwn(labels, value)) throw new Error('INVALID_RESPONSE');
  return value as T;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('INVALID_RESPONSE');
  return value;
}

function date(value: unknown): string {
  const text = string(value);
  if (!Number.isFinite(Date.parse(text))) throw new Error('INVALID_RESPONSE');
  return text;
}

function summary(value: unknown): OrderSummary {
  const r = record(value);
  return {
    order_id: string(r.order_id),
    resource_type: enumValue(r.resource_type, resourceLabels),
    request_type: enumValue(r.request_type, requestLabels),
    status: enumValue(r.status, statusLabels),
    applied_at: date(r.applied_at),
    updated_at: date(r.updated_at),
  };
}

function attributes(value: unknown, type: ResourceType): Attributes | null {
  if (value === null) return null;
  const r = record(value);
  const base = { name: string(r.name), location: string(r.location) };
  return type === 'line' ? { ...base, plan_name: string(r.plan_name) } : { ...base, model_name: string(r.model_name) };
}

function parsePage<T>(value: unknown, parseItem: (value: unknown) => T): Page<T> {
  const r = record(value);
  if (typeof r.total !== 'number' || !Number.isSafeInteger(r.total) || r.total < 0 ||
      typeof r.page !== 'number' || !Number.isSafeInteger(r.page) || r.page < 1 ||
      (r.page_size !== 20 && r.page_size !== 50 && r.page_size !== 100)) {
    throw new Error('INVALID_RESPONSE');
  }
  return { items: array(r.items).map(parseItem), total: r.total, page: r.page, page_size: r.page_size };
}

function resource(value: unknown): Resource {
  const r = record(value);
  const base = { resource_id: string(r.resource_id), name: string(r.name), location: string(r.location) };
  const type = enumValue(r.resource_type, resourceLabels);
  return type === 'line'
    ? { ...base, resource_type: type, plan_name: string(r.plan_name) }
    : { ...base, resource_type: type, model_name: string(r.model_name) };
}

export function parseOrder(value: unknown): Order {
  const r = record(record(value).order);
  const base = summary(r);
  const detail = record(r.detail);
  return {
    ...base,
    resource_id: r.resource_id === null ? null : string(r.resource_id),
    detail: {
      before: attributes(detail.before, base.resource_type),
      after: attributes(detail.after, base.resource_type),
      changed_fields: array(detail.changed_fields).map(string),
    },
    status_history: array(r.status_history).map(entry => {
      const e = record(entry);
      return { status: enumValue(e.status, statusLabels), occurred_at: date(e.occurred_at) };
    }),
  };
}

export const parseOrders = (value: unknown): Page<OrderSummary> => parsePage(value, summary);
export const parseResources = (value: unknown): Page<Resource> => parsePage(value, resource);

export function parseResourceDetail(value: unknown): ResourceDetail {
  const r = record(value);
  return { resource: resource(r.resource), orders: parsePage(r.orders, summary) };
}

export function parseDashboard(value: unknown): Dashboard {
  const r = record(value);
  const counts = record(r.counts);
  if (typeof counts.received !== 'number' || typeof counts.processing !== 'number') throw new Error('INVALID_RESPONSE');
  const items = array(r.items).map(item => {
    const row = record(item);
    return {
      order_id: string(row.order_id),
      resource_id: string(row.resource_id),
      resource_type: enumValue(row.resource_type, resourceLabels),
      request_type: enumValue(row.request_type, requestLabels),
      status: enumValue(row.status, statusLabels),
      updated_at: date(row.updated_at),
    };
  });
  return { counts: { received: counts.received, processing: counts.processing }, items };
}

export function parseActivity(value: unknown): Page<ActivityItem> {
  return parsePage(value, item => {
    const row = record(item);
    if (typeof row.event_index !== 'number' || !Number.isSafeInteger(row.event_index) || row.event_index < 0) {
      throw new Error('INVALID_RESPONSE');
    }
    return {
      order_id: string(row.order_id),
      status: enumValue(row.status, statusLabels),
      resource_id: string(row.resource_id),
      resource_type: enumValue(row.resource_type, resourceLabels),
      request_type: enumValue(row.request_type, requestLabels),
      occurred_at: date(row.occurred_at),
      event_index: row.event_index,
    };
  });
}

const dateFormatter = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export const formatDate = (value: string): string => dateFormatter.format(new Date(value));
