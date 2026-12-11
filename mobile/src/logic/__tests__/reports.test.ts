import { buildReportBody, hasGps, isListOnlyReport, isValidReport, reportBlock, validateReport } from '../reports';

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

describe('reportBlock', () => {
  const stopAt = { latitude: -6.9213, longitude: 107.607 };
  const near = { latitude: -6.9215, longitude: 107.607 };
  const far = { latitude: -6.93, longitude: 107.607 };

  it('needs a position inside Bandung for every type', () => {
    expect(reportBlock('TRAFFIC', null, null)).toEqual({ kind: 'noGps' });
    expect(reportBlock('TRAFFIC', { latitude: -6.2, longitude: 106.8 }, null)).toEqual({ kind: 'outside' });
    expect(reportBlock('TRAFFIC', far, stopAt)).toBeNull();
  });

  it('allows a queue report only near the stop', () => {
    expect(reportBlock('QUEUE', near, stopAt)).toBeNull();
    expect(reportBlock('QUEUE', far, stopAt)).toMatchObject({ kind: 'tooFar', target: 'stop', maxMeters: 150 });
  });

  it('allows a full-bus report only near the bus', () => {
    expect(reportBlock('FULL', near, stopAt)).toBeNull();
    expect(reportBlock('FULL', far, stopAt)).toMatchObject({ kind: 'tooFar', target: 'bus', maxMeters: 500 });
  });

  it('blocks a position whose accuracy is too rough, but allows unknown accuracy', () => {
    expect(reportBlock('TRAFFIC', near, null, 250)).toEqual({ kind: 'inaccurate', meters: 250 });
    expect(reportBlock('TRAFFIC', near, null, 40)).toBeNull();
    expect(reportBlock('TRAFFIC', near, null, null)).toBeNull();
  });

  it('marks a full-bus report between 300 and 500 m as listed only', () => {
    // About 0.0036 degrees of latitude is 400 m.
    const at400 = { latitude: stopAt.latitude - 0.0036, longitude: stopAt.longitude };
    expect(isListOnlyReport('FULL', at400, stopAt)).toBe(true);
    expect(isListOnlyReport('FULL', near, stopAt)).toBe(false);
    expect(isListOnlyReport('FULL', far, stopAt)).toBe(false);
    expect(isListOnlyReport('QUEUE', at400, stopAt)).toBe(false);
  });

  it('sends the mock-location flag only when it is set', () => {
    const base = { report_type: 'TRAFFIC' as const, reported_status: 'RED' as const, reporter_name: '', note: '' };
    expect(buildReportBody({ ...base, location_mocked: true }).location_mocked).toBe(true);
    expect('location_mocked' in buildReportBody(base)).toBe(false);
  });
});

describe('demo mode', () => {
  const here = { latitude: -6.9218, longitude: 107.6071 };
  const farAway = { latitude: -6.9318, longitude: 107.6071 }; // about 1.1 km south
  const between = { latitude: -6.9218 - 400 / 111195, longitude: 107.6071 }; // about 400 m south
  const jakarta = { latitude: -6.2, longitude: 106.8 };

  it('lets a report through from any distance, place or accuracy, even without GPS', () => {
    expect(reportBlock('QUEUE', here, farAway, null, true)).toBeNull();
    expect(reportBlock('FULL', jakarta, farAway, 500, true)).toBeNull();
    expect(reportBlock('QUEUE', null, farAway, null, true)).toBeNull();
  });
  it('keeps the rules when off', () => {
    expect(reportBlock('FULL', here, farAway)?.kind).toBe('tooFar');
    expect(reportBlock('QUEUE', null, farAway)?.kind).toBe('noGps');
  });
  it('does not mark a far full-bus report as list-only', () => {
    expect(isListOnlyReport('FULL', here, between)).toBe(true);
    expect(isListOnlyReport('FULL', here, between, true)).toBe(false);
  });
});
