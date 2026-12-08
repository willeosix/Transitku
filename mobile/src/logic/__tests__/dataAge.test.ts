import { dataAgeSec, isStale, latestUpdate, parseServerDate } from '../dataAge';

const now = new Date('2026-12-07T12:02:00.000Z');

describe('data age', () => {
  it('reads PocketBase dates with a space instead of T', () => {
    expect(parseServerDate('2026-12-07 12:00:00.000Z')?.toISOString()).toBe('2026-12-07T12:00:00.000Z');
  });
  it('counts whole seconds since the last update', () => {
    expect(dataAgeSec('2026-12-07 12:01:30.500Z', now)).toBe(29);
  });
  it('never returns a negative age when the phone clock is behind', () => {
    expect(dataAgeSec('2026-12-07 12:05:00.000Z', now)).toBe(0);
  });
  it('returns null for missing or invalid dates', () => {
    expect(dataAgeSec('', now)).toBeNull();
    expect(dataAgeSec('not a date', now)).toBeNull();
  });
  it('is stale only above the 120 s threshold', () => {
    expect(isStale(120)).toBe(false);
    expect(isStale(121)).toBe(true);
    expect(isStale(null)).toBe(false);
  });
  it('takes the newest update among buses', () => {
    expect(latestUpdate([{ updated: '2026-12-07 12:00:00Z' }, { updated: '2026-12-07 12:01:00Z' }, { updated: '' }])).toBe('2026-12-07 12:01:00Z');
    expect(latestUpdate([])).toBeNull();
  });
});
