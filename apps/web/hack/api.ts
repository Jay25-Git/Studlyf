import { API_BASE_URL, authHeaders } from '../apiConfig';

/** Error carrying the API's `detail` message and HTTP status. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function detailOf(body: any, fallback: string): string {
  const d = body?.detail ?? body?.error ?? body?.message;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || String(x)).join('; ');
  return fallback;
}

async function request<T>(method: string, path: string, body?: unknown, opts: { form?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders() };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: payload, credentials: 'include' });
  } catch {
    throw new ApiError("Can't reach STUDLYF right now. Check your connection and try again.", 0);
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const fallback = res.status === 429 ? 'Too many requests. Wait a moment and try again.'
      : res.status >= 500 ? 'Something went wrong on our side. Try again in a moment.'
      : `Request failed (${res.status})`;
    throw new ApiError(detailOf(data, fallback), res.status);
  }
  void opts;
  return data as T;
}

export const api = {
  get: <T = any>(path: string) => request<T>('GET', path),
  post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T = any>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T = any>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T = any>(path: string) => request<T>('DELETE', path),
  /** GET that resolves to null on 404 (resource not there yet), throws otherwise. */
  maybe: async <T = any>(path: string): Promise<T | null> => {
    try { return await request<T>('GET', path); } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  },
};

/** Download an authenticated file (organizer/judge deck downloads) and open it. */
export async function openFile(path: string, filename = 'file') {
  const res = await fetch(`${API_BASE_URL}${path}`, { headers: { ...authHeaders() }, credentials: 'include' });
  if (!res.ok) throw new ApiError('Could not open that file.', res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  if (!blob.type.startsWith('application/pdf') && !blob.type.startsWith('image/')) a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Could not read the file'));
    r.readAsDataURL(file);
  });
}

/** App routes are hash-based; links that leave the app (emails, copy-paste) need the full URL. */
export function appUrl(path: string) {
  return `${window.location.origin}/#${path.startsWith('/') ? path : `/${path}`}`;
}

export const STAGE_TYPES = { registration: 'REGISTRATION', submission: 'SUBMISSION' } as const;

export type Stage = {
  id: string; name: string; type: string; startDate?: string; endDate?: string; start_date?: string; end_date?: string;
  auto_approve?: boolean; config?: { fields?: StageField[] };
};
export type StageField = { id: string; label: string; type: string; required?: boolean; acceptTypes?: string[]; field_id?: string };
export type Criterion = { name: string; max_points: number };

export const stageEnd = (s?: Stage | null) => (s ? s.endDate || s.end_date || '' : '');
export const stageStart = (s?: Stage | null) => (s ? s.startDate || s.start_date || '' : '');
