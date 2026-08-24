export interface ApiFieldError {
  field: string | null;
  message: string;
}

export class ApiError extends Error {
  status: number;
  errors: ApiFieldError[];

  constructor(status: number, errors: ApiFieldError[]) {
    super(errors.map((e) => e.message).join(", "));
    this.status = status;
    this.errors = errors;
  }
}

export type UserRole = "admin" | "dept_manager";

const BASE_URL = "http://localhost:8000/api";

async function request<T>(path: string, role: UserRole, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-User-Role": role,
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    let errors: ApiFieldError[] = [
      { field: null, message: `リクエストに失敗しました(${response.status})` },
    ];
    try {
      const body = await response.json();
      if (Array.isArray(body.errors)) {
        errors = body.errors;
      }
    } catch {
      // レスポンスボディがJSONでない場合は既定のエラーメッセージを使う
    }
    throw new ApiError(response.status, errors);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, role: UserRole): Promise<T> => request<T>(path, role, { method: "GET" }),
  post: <T>(path: string, role: UserRole, body: unknown): Promise<T> =>
    request<T>(path, role, { method: "POST", body: JSON.stringify(body) }),
};
