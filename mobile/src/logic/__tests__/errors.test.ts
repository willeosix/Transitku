import { classifyApiError, serverMessage } from '../errors';

const http = (status?: number, data?: unknown) => ({ isAxiosError: true, response: status ? { status, data } : undefined });

describe('classifyApiError', () => {
  it('maps the report endpoint answers to what the user can do', () => {
    expect(classifyApiError(http(401))).toBe('unauthorized');
    expect(classifyApiError(http(429))).toBe('rate_limited');
    expect(classifyApiError(http(400))).toBe('validation');
    expect(classifyApiError(http(503))).toBe('server');
    expect(classifyApiError(http(404))).toBe('not_found');
    expect(classifyApiError(http(413))).toBe('too_large');
  });
  it('treats a request without any response as offline', () => {
    expect(classifyApiError(http())).toBe('offline');
  });
  it('does not guess for errors that are not HTTP errors', () => {
    expect(classifyApiError(new Error('x'))).toBe('unknown');
  });
});

describe('serverMessage', () => {
  it('prefers field messages, then the top message', () => {
    expect(serverMessage(http(400, { message: 'Gagal', data: { note: { message: 'Terlalu panjang' } } }))).toBe('Terlalu panjang');
    expect(serverMessage(http(400, { message: 'FULL wajib vehicle' }))).toBe('FULL wajib vehicle');
    expect(serverMessage(http(400, 'html'))).toBeNull();
  });
});
