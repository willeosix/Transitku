import { Corridor, CrowdReport, Stop } from '../types/transit';

/** Lowercase letters and digits only, accents removed: "FD-1", "fd 1" and "Fd1" give the same key. */
export function searchKey(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Words that describe the kind of thing, not which one: "halte dago" means "dago".
 * Many stop names do not contain "Halte", so these words must not narrow the result.
 */
const STOP_GENERIC_WORDS: ReadonlySet<string> = new Set(['halte', 'shelter', 'selter', 'stop']);
const CORRIDOR_GENERIC_WORDS: ReadonlySet<string> = new Set(['koridor', 'corridor', 'rute', 'route']);

/** Searchable words of a query, without the generic ones. */
export function queryWords(query: string, ignore: ReadonlySet<string> = new Set()): string[] {
  return query
    .split(/\s+/)
    .map(searchKey)
    .filter((word) => word && !ignore.has(word));
}

/** True when every word of the query appears in at least one field. An empty query matches everything. */
export function matchesQuery(
  fields: readonly (string | null | undefined)[],
  query: string,
  ignore?: ReadonlySet<string>
): boolean {
  const words = queryWords(query, ignore);
  if (words.length === 0) return true;
  const keys = fields.map(searchKey).filter(Boolean);
  return words.every((word) => keys.some((key) => key.includes(word)));
}

export function filterCorridors(corridors: readonly Corridor[], query: string): Corridor[] {
  return corridors.filter((k) => matchesQuery([k.code, k.name, k.origin, k.destination], query, CORRIDOR_GENERIC_WORDS));
}

export function filterStops(stops: readonly Stop[], query: string): Stop[] {
  return stops.filter((s) => matchesQuery([s.name, s.nearby_landmark, s.toward], query, STOP_GENERIC_WORDS));
}

/** True when the query has words left after the generic ones are dropped ("halte" alone has none). */
export function hasStopQuery(query: string): boolean {
  return queryWords(query, STOP_GENERIC_WORDS).length > 0;
}

/**
 * Report search covers the bus plate, the stop (name and landmark), the corridor and the note.
 * There is no street data, so stop names stand in for places; a report with GPS but no stop is
 * found by its nearest stop (`nearStopName`). "halte" means "reported at a stop": it keeps only
 * reports tied to a stop, many of which do not have "Halte" in the name.
 */
export function filterReports(
  reports: readonly CrowdReport[],
  query: string,
  corridorById: ReadonlyMap<string, Corridor>,
  nearStopName: (report: CrowdReport) => string | undefined = () => undefined
): CrowdReport[] {
  const wantsStop = query
    .split(/\s+/)
    .map(searchKey)
    .some((word) => STOP_GENERIC_WORDS.has(word));
  return reports.filter((r) => {
    if (wantsStop && !r.stop) return false;
    const vehicle = r.expand?.vehicle;
    const corridor = vehicle?.expand?.corridor ?? (vehicle ? corridorById.get(vehicle.corridor) : undefined);
    const stop = r.expand?.stop;
    return matchesQuery(
      [vehicle?.plate_number, stop?.name, stop?.nearby_landmark, corridor?.code, corridor?.name, r.note, stop ? undefined : nearStopName(r)],
      query,
      STOP_GENERIC_WORDS
    );
  });
}
