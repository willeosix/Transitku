import { classifyApiError, reportRejectReason, signUpProblems } from '../errors';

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

describe('reportRejectReason', () => {
  const rejected = (code: string) => http(400, { message: 'Teks server', data: { reason: { code, message: 'Teks server' } } });
  it('maps the server reason codes to texts the app words in the user language', () => {
    expect(reportRejectReason(rejected('too_far_bus'))).toBe('tooFarBus');
    expect(reportRejectReason(rejected('too_far_stop'))).toBe('tooFarStop');
    expect(reportRejectReason(rejected('outside_area'))).toBe('outside');
    expect(reportRejectReason(rejected('gps_incomplete'))).toBe('gps');
    expect(reportRejectReason(rejected('photo_too_large'))).toBe('photoTooLarge');
  });
  it('falls back to a general reason for unknown codes and servers without codes', () => {
    expect(reportRejectReason(rejected('something_new'))).toBe('other');
    expect(reportRejectReason(http(400, { message: 'Lokasimu lebih dari 500 m dari posisi bus terakhir.' }))).toBe('other');
    expect(reportRejectReason(http(400, 'html'))).toBe('other');
  });
});

describe('signUpProblems', () => {
  const failed = (data: Record<string, { code: string }>) => http(400, { message: 'Failed to create record.', data });
  it('reads PocketBase field codes, not its English messages', () => {
    expect(
      signUpProblems(
        failed({
          email: { code: 'validation_not_unique' },
          password: { code: 'validation_min_text_constraint' },
          passwordConfirm: { code: 'validation_values_mismatch' },
        })
      )
    ).toEqual({ email: 'emailTaken', password: 'passwordShort', passwordConfirm: 'passwordMismatch' });
    expect(signUpProblems(failed({ email: { code: 'validation_is_email' } }))).toEqual({ email: 'email' });
  });
  it('marks unknown codes as invalid and ignores fields the form does not have', () => {
    expect(signUpProblems(failed({ name: { code: 'validation_something' }, avatar: { code: 'x' } }))).toEqual({ name: 'invalid' });
    expect(signUpProblems(http(400, { message: 'x' }))).toEqual({});
  });
});
