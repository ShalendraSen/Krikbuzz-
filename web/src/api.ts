const metaEnv = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

export const API_BASE_URL = (metaEnv.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
export const WS_BASE_URL = (metaEnv.VITE_WS_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/ws$/i, '');

export function resolveApiUrl(path: string, base = API_BASE_URL): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanBase = base
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  return cleanBase ? `${cleanBase}${normalizedPath}` : normalizedPath;
}

export function resolveWsUrl(
  path: string,
  opts?: {
    apiBase?: string;
    wsBase?: string;
    location?: { protocol: string; host: string };
  },
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const explicitWs = (opts?.wsBase ?? WS_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/ws$/i, '');
  if (explicitWs) return `${explicitWs}${normalizedPath}`;

  const apiBase = (opts?.apiBase ?? API_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api$/i, '');
  if (apiBase) {
    const wsOrigin = apiBase.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsOrigin}${normalizedPath}`;
  }

  const loc = opts?.location ?? window.location;
  const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${loc.host}${normalizedPath}`;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly retryAfter?: number;

  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function friendlyErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Please sign in to continue.';
    if (err.status === 403) return 'Admin access is required for this action.';
    if (err.status === 404 && err.code === 'REQUEST_FAILED') {
      return 'Backend API not found (404). Deploy the Node/WebSocket server (e.g. Render/Railway) and set VITE_API_BASE_URL on Vercel, or host the full app on one origin.';
    }
    if (err.status === 409) return err.message || 'This over is locked or already predicted.';
    if (err.status === 422) return err.message || 'Message blocked by chat moderation.';
    if (err.status === 429) {
      return err.retryAfter
        ? `Too many requests — please wait ${err.retryAfter}s and try again.`
        : err.message || 'Too many requests. Please slow down.';
    }
    return err.message;
  }
  return 'Network error — please check your connection and try again.';
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;

  const res = await fetch(resolveApiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const retryHeader = res.headers.get('Retry-After');
  const retryAfter = retryHeader ? Number(retryHeader) : undefined;

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const code = data?.error?.code ?? 'REQUEST_FAILED';
    const message = data?.error?.message ?? `Request failed (${res.status})`;
    throw new ApiError(res.status, code, message, Number.isFinite(retryAfter) ? retryAfter : undefined);
  }

  return data as T;
}
