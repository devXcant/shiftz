export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  token?: string | null,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/v1/${path.replace(/^\//, '')}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError('Network unavailable. Your pending clock event can sync when you reconnect.');
  }
  const contentType = response.headers.get('content-type') ?? '';
  const body = contentType.includes('application/json') ? await response.json().catch(() => ({})) : await response.text();
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null
      ? (body as { message?: string | string[] }).message
      : undefined;
    throw new ApiError(Array.isArray(message) ? message.join(', ') : message || `Request failed (${response.status})`, response.status);
  }
  return body as T;
}

export function formatDate(value: string | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', options ?? { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(value));
}

export function formatTime(value: string | Date): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
}
