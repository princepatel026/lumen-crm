export class ApiError extends Error {
  status: number;
  fields?: Record<string, string>;

  constructor(message: string, status: number, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

async function parseResponse<T>(response: Response, path: string): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; fields?: Record<string, string> };
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('lumen:unauthorized'));
    }
    throw new ApiError(data.error || 'Something went wrong. Please try again.', response.status, data.fields);
  }
  return data as T;
}

export const api = {
  get<T>(path: string, query?: Query): Promise<T> {
    return fetch(`/api${path}${buildQuery(query)}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }).then((response) => parseResponse<T>(response, path));
  },

  post<T>(path: string, body?: unknown): Promise<T> {
    return fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body ?? {}),
    }).then((response) => parseResponse<T>(response, path));
  },

  patch<T>(path: string, body: unknown): Promise<T> {
    return fetch(`/api${path}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    }).then((response) => parseResponse<T>(response, path));
  },

  delete<T>(path: string): Promise<T> {
    return fetch(`/api${path}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    }).then((response) => parseResponse<T>(response, path));
  },

  async download(type: 'contacts' | 'companies' | 'deals' | 'tasks'): Promise<string> {
    const response = await fetch(`/api/export/${type}`, { credentials: 'same-origin' });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      throw new ApiError(data.error || 'Export failed.', response.status);
    }
    const blob = await response.blob();
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] ?? `lumen-${type}.csv`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return filename;
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
