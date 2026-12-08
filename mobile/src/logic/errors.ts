export type ApiErrorKind =
  | 'offline'
  | 'server'
  | 'unauthorized'
  | 'rate_limited'
  | 'validation'
  | 'not_found'
  | 'too_large'
  | 'unknown';

interface ErrorLike {
  isAxiosError?: boolean;
  code?: string;
  response?: { status?: number; data?: unknown };
}

/**
 * Sorts a failed request into what the user can do about it. No response at all means the phone
 * could not reach the server (no connection, DNS, timeout); the app shows that as offline.
 */
export function classifyApiError(error: unknown): ApiErrorKind {
  const e = error as ErrorLike | null;
  if (!e || typeof e !== 'object' || !e.isAxiosError) return 'unknown';
  const status = e.response?.status;
  if (!status) return 'offline';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 429) return 'rate_limited';
  if (status === 404) return 'not_found';
  if (status === 413) return 'too_large';
  if (status === 400 || status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

/** The server's own message (Bahasa Indonesia) for validation errors, if there is one. */
export function serverMessage(error: unknown): string | null {
  const data = (error as ErrorLike | null)?.response?.data as
    | { message?: unknown; data?: Record<string, { message?: unknown }> }
    | undefined;
  if (!data || typeof data !== 'object') return null;
  if (data.data && typeof data.data === 'object') {
    const fields = Object.values(data.data)
      .map((detail) => (typeof detail?.message === 'string' ? detail.message : null))
      .filter((m): m is string => Boolean(m));
    if (fields.length > 0) return fields.join('\n');
  }
  return typeof data.message === 'string' && data.message ? data.message : null;
}
