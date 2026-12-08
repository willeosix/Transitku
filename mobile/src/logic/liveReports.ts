import { CrowdReport, CrowdStatus } from '../types/transit';
import { parseServerDate } from './dataAge';

/** What riders reported about one bus or one stop recently, shown instead of the model value. */
export interface ReportSummary {
  level: CrowdStatus;
  /** Recent reports that agree with the latest one. */
  count: number;
  /** Time of the latest report. */
  latest: Date;
}

const LEVELS: readonly CrowdStatus[] = ['GREEN', 'YELLOW', 'RED'];

/**
 * Reports newer than `windowMin` minutes, newest first. Reports without a level, or with a server
 * trust score below `minTrust`, are left out. Reports without a score (older records) count.
 */
export function freshReports(
  reports: readonly CrowdReport[],
  now: Date,
  windowMin: number,
  minTrust = 0
): CrowdReport[] {
  const since = now.getTime() - windowMin * 60_000;
  return reports
    .filter((r) => LEVELS.includes(r.reported_status as CrowdStatus))
    .filter((r) => typeof r.trust_score !== 'number' || r.trust_score >= minTrust)
    .map((r) => ({ r, at: parseServerDate(r.created)?.getTime() ?? NaN }))
    .filter(({ at }) => Number.isFinite(at) && at >= since && at <= now.getTime() + 60_000)
    .sort((a, b) => b.at - a.at)
    .map(({ r }) => r);
}

/**
 * Like Waze: the latest fresh report decides the level, and the count says how many fresh reports
 * agree with it. Older disagreeing reports do not count, so one old report cannot outvote a new one.
 */
export function summarize(fresh: readonly CrowdReport[]): ReportSummary | null {
  const [latest] = fresh;
  if (!latest) return null;
  const level = latest.reported_status as CrowdStatus;
  const latestAt = parseServerDate(latest.created);
  if (!latestAt) return null;
  return { level, count: fresh.filter((r) => r.reported_status === level).length, latest: latestAt };
}

/** Full-bus reports about one bus. */
export function busReport(fresh: readonly CrowdReport[], vehicleId: string): ReportSummary | null {
  return summarize(fresh.filter((r) => r.report_type === 'FULL' && r.vehicle === vehicleId));
}

/** Queue reports about any stop record of a shelter (both directions share the platform). */
export function stopReport(fresh: readonly CrowdReport[], stopIds: ReadonlySet<string>): ReportSummary | null {
  return summarize(fresh.filter((r) => r.report_type === 'QUEUE' && stopIds.has(r.stop)));
}
