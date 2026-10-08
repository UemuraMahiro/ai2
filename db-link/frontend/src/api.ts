export const messages: Record<string, string> = {
  INVALID_INPUT: '入力内容を確認してください。',
  ORDER_NOT_FOUND: '指定されたオーダーは見つかりません。',
  ORDER_NOT_WITHDRAWABLE: '完了したオーダーは取り下げできません。',
  CLOCK_INCONSISTENT: 'PCの現在時刻が最終履歴日時より前です。時刻を確認してから再度お試しください。状態は変更されていません。',
  DATA_READ_FAILED: 'データを読み込めませんでした。',
  DATA_WRITE_FAILED: '保存できませんでした。状態は変更されていません。',
  INTERNAL_ERROR: '処理中にエラーが発生しました。再確認してください。',
  FORBIDDEN: '操作を許可できません。画面を再読み込みしてから再度お試しください。',
  METHOD_NOT_ALLOWED: 'この操作方法は利用できません。',
  REQUEST_URI_TOO_LONG: '検索リクエストが長すぎます。入力を確認してください。',
  UNCONFIRMED: '結果を確認できませんでした。再取得して状態を確認してください。',
  INVALID_RESPONSE: '応答の内容を確認できませんでした。再取得して状態を確認してください。',
};
export class ApiError extends Error {
  constructor(readonly code: string) { super(messages[code] ?? messages.INTERNAL_ERROR); }
}
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : messages.INVALID_RESPONSE ?? '応答を確認できませんでした。';
}
export interface Ticket { id: number; controller: AbortController }
export class RequestSlot {
  private serial = 0;
  private active: Ticket | null = null;
  begin(): Ticket {
    this.cancel();
    const ticket = { id: ++this.serial, controller: new AbortController() };
    this.active = ticket;
    return ticket;
  }
  current(ticket: Ticket): boolean { return this.active === ticket; }
  finish(ticket: Ticket): void { if (this.current(ticket)) this.active = null; }
  cancel(): void {
    this.active?.controller.abort();
    this.active = null;
  }
}
export async function request(ticket: Ticket, path: string, post = false): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const operation = async (): Promise<unknown> => {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    let response: Response;
    try {
      response = await fetch(path, {
        method: post ? 'POST' : 'GET', cache: 'no-store', credentials: 'same-origin',
        redirect: 'error', signal: ticket.controller.signal,
        headers: post ? { Accept: 'application/json', 'X-CSRF-Token': csrf } : { Accept: 'application/json' },
      });
    } catch {
      throw new ApiError('UNCONFIRMED');
    }
    let data: unknown;
    try { data = await response.json(); }
    catch { throw new ApiError('INVALID_RESPONSE'); }
    if (!response.ok) {
      if (typeof data === 'object' && data !== null && 'error' in data) {
        const error: unknown = data.error;
        if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
          throw new ApiError(error.code);
        }
      }
      throw new ApiError('INVALID_RESPONSE');
    }
    return data;
  };
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ticket.controller.abort();
      reject(new ApiError('UNCONFIRMED'));
    }, 10_000);
  });
  try { return await Promise.race([operation(), timeout]); }
  finally { clearTimeout(timer); }
}
