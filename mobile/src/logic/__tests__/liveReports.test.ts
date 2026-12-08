import { CrowdReport } from '../../types/transit';
import { busReport, freshReports, stopReport, summarize } from '../liveReports';

const now = new Date('2026-12-08T10:00:00.000Z');

function report(partial: Partial<CrowdReport> & { minutesAgo: number }): CrowdReport {
  const { minutesAgo, ...rest } = partial;
  return {
    id: `r${minutesAgo}${rest.vehicle ?? ''}${rest.stop ?? ''}`,
    vehicle: '',
    stop: '',
    reporter_name: '',
    report_type: 'FULL',
    reported_status: 'RED',
    note: '',
    created: new Date(now.getTime() - minutesAgo * 60_000).toISOString().replace('T', ' '),
    ...rest,
  };
}

describe('freshReports', () => {
  it('keeps only reports inside the window, newest first', () => {
    const list = [report({ minutesAgo: 20 }), report({ minutesAgo: 2 }), report({ minutesAgo: 10 })];
    expect(freshReports(list, now, 15).map((r) => r.id)).toEqual(['r2', 'r10']);
  });

  it('drops reports without a level', () => {
    expect(freshReports([report({ minutesAgo: 1, reported_status: '' })], now, 15)).toEqual([]);
  });

  it('drops reports the server trusts too little, keeps reports without a score', () => {
    const list = [report({ minutesAgo: 1, trust_score: 30 }), report({ minutesAgo: 2, trust_score: 90 }), report({ minutesAgo: 3 })];
    expect(freshReports(list, now, 15, 60).map((r) => r.id)).toEqual(['r2', 'r3']);
  });
});

describe('summarize', () => {
  it('takes the level of the latest report and counts the ones that agree', () => {
    const fresh = freshReports(
      [report({ minutesAgo: 1, reported_status: 'RED' }), report({ minutesAgo: 5, reported_status: 'RED' }), report({ minutesAgo: 8, reported_status: 'GREEN' })],
      now,
      15
    );
    const summary = summarize(fresh);
    expect(summary?.level).toBe('RED');
    expect(summary?.count).toBe(2);
    expect(summary?.latest.getTime()).toBe(now.getTime() - 60_000);
  });

  it('lets a newer report win over older ones that disagree', () => {
    const fresh = freshReports(
      [report({ minutesAgo: 9, reported_status: 'RED' }), report({ minutesAgo: 6, reported_status: 'RED' }), report({ minutesAgo: 1, reported_status: 'GREEN' })],
      now,
      15
    );
    expect(summarize(fresh)).toMatchObject({ level: 'GREEN', count: 1 });
  });

  it('returns null without fresh reports', () => {
    expect(summarize([])).toBeNull();
  });
});

describe('busReport and stopReport', () => {
  const fresh = freshReports(
    [
      report({ minutesAgo: 3, vehicle: 'v1', report_type: 'FULL', reported_status: 'YELLOW' }),
      report({ minutesAgo: 4, vehicle: 'v2', report_type: 'FULL' }),
      report({ minutesAgo: 2, stop: 's1', report_type: 'QUEUE', reported_status: 'RED' }),
      report({ minutesAgo: 1, stop: 's9', report_type: 'QUEUE' }),
    ],
    now,
    15
  );

  it('matches full-bus reports by vehicle', () => {
    expect(busReport(fresh, 'v1')?.level).toBe('YELLOW');
    expect(busReport(fresh, 'v3')).toBeNull();
  });

  it('matches queue reports to any stop record of the shelter', () => {
    expect(stopReport(fresh, new Set(['s1', 's2']))?.level).toBe('RED');
    expect(stopReport(fresh, new Set(['s3']))).toBeNull();
  });
});
