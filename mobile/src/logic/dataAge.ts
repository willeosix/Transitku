import { STALE_DATA_SEC } from '../config/constants';

/** Parses PocketBase dates ("2026-12-07 12:26:17.986Z") and ISO strings. Null when invalid. */
export function parseServerDate(value?: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value.trim().replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Whole seconds between `updated` and `now`, never negative. Null when the date is invalid. */
export function dataAgeSec(updated: string | null | undefined, now: Date): number | null {
  const date = parseServerDate(updated);
  if (!date) return null;
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
}

export function isStale(ageSec: number | null, thresholdSec = STALE_DATA_SEC): boolean {
  return ageSec !== null && ageSec > thresholdSec;
}

/** Most recent `updated` among records, or null when none has a valid date. */
export function latestUpdate(records: readonly { updated?: string }[]): string | null {
  let best: { value: string; time: number } | null = null;
  for (const record of records) {
    const date = parseServerDate(record.updated);
    if (date && (!best || date.getTime() > best.time)) {
      best = { value: record.updated as string, time: date.getTime() };
    }
  }
  return best?.value ?? null;
}
