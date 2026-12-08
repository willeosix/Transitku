import { buildReportBody, hasGps, isValidReport, validateReport } from '../reports';

describe('hasGps', () => {
  it('treats 0,0 as a report without GPS', () => {
    expect(hasGps({ latitude: 0, longitude: 0 })).toBe(false);
  });
  it('treats missing coordinates as without GPS', () => {
    expect(hasGps({})).toBe(false);
  });
  it('accepts real coordinates', () => {
    expect(hasGps({ latitude: -6.91, longitude: 107.61 })).toBe(true);
  });
});

describe('validateReport', () => {
  const base = { report_type: 'TRAFFIC' as const, reported_status: 'RED' as const, reporter_name: 'Rina', note: '' };
  it('requires a bus for Bus penuh', () => {
    expect(validateReport({ ...base, report_type: 'FULL' }).vehicle).toBe('required');
    expect(isValidReport({ ...base, report_type: 'FULL', vehicle: 'v1' })).toBe(true);
  });
  it('requires a stop for Antrean halte', () => {
    expect(validateReport({ ...base, report_type: 'QUEUE' }).stop).toBe('required');
  });
  it('accepts Macet without bus or stop', () => {
    expect(isValidReport(base)).toBe(true);
  });
  it('rejects a latitude without longitude', () => {
    expect(validateReport({ ...base, latitude: -6.9 }).location).toBe('incomplete');
  });
  it('rejects a note over 280 and a name over 60 characters', () => {
    const errors = validateReport({ ...base, note: 'x'.repeat(281), reporter_name: 'y'.repeat(61) });
    expect(errors.note).toBe('too_long');
    expect(errors.reporter_name).toBe('too_long');
    expect(isValidReport({ ...base, note: 'x'.repeat(280), reporter_name: 'y'.repeat(60) })).toBe(true);
  });
  it('requires a report type', () => {
    expect(validateReport({ ...base, report_type: undefined }).report_type).toBe('required');
  });
});

describe('buildReportBody', () => {
  it('never sends trust_score or is_verified, and drops a half location', () => {
    const body = buildReportBody({ report_type: 'TRAFFIC', reported_status: 'YELLOW', reporter_name: ' Rina ', note: ' ok ', latitude: -6.9 });
    expect(body).toEqual({ report_type: 'TRAFFIC', reported_status: 'YELLOW', reporter_name: 'Rina', note: 'ok' });
  });
  it('sends vehicle, stop and both coordinates when present', () => {
    const body = buildReportBody({ report_type: 'FULL', reported_status: 'RED', reporter_name: 'R', note: '', vehicle: 'v', stop: 's', latitude: -6.9, longitude: 107.6 });
    expect(body).toMatchObject({ vehicle: 'v', stop: 's', latitude: -6.9, longitude: 107.6 });
  });
});
