import { loadAuth } from './storage';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function authHeader(): Record<string, string> {
  const auth = loadAuth();
  return auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
}

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const body = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(res.status, body?.error ?? `Permintaan gagal (${res.status})`);
  }
  return body as T;
}

export const api = {
  get<T>(path: string): Promise<T> {
    return fetch(`/api${path}`, { headers: authHeader() }).then((r) => handle<T>(r));
  },

  post<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then((r) => handle<T>(r));
  },

  put<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`/api${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeader() },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then((r) => handle<T>(r));
  },

  upload(file: File): Promise<{ url: string; type: 'image' | 'file'; size: number; name: string }> {
    const form = new FormData();
    form.append('file', file);
    return fetch('/api/upload', { method: 'POST', headers: authHeader(), body: form }).then((r) =>
      handle<{ url: string; type: 'image' | 'file'; size: number; name: string }>(r)
    );
  },
};

/** URL media relatif diubah jadi absolut agar <img> bisa memuatnya lewat proxy Vite. */
export function mediaUrl(url: string): string {
  return url.startsWith('/') ? url : `/${url}`;
}
