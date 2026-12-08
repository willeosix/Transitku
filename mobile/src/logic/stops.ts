import { STOP_CLUSTER_RADIUS_M } from '../config/constants';
import { Stop } from '../types/transit';
import { distanceKm, LatLng } from './geo';

export interface DirectionGroup {
  toward: string;
  stops: Stop[];
}

/**
 * One corridor has two rows of stops, one per direction. Groups by `toward` and orders by
 * `sequence` inside each group. Groups keep the order in which their direction first appears.
 */
export function groupStopsByDirection(stops: readonly Stop[]): DirectionGroup[] {
  const groups = new Map<string, Stop[]>();
  for (const stop of stops) {
    const key = stop.toward ?? '';
    const list = groups.get(key);
    if (list) list.push(stop);
    else groups.set(key, [stop]);
  }
  return Array.from(groups.entries()).map(([toward, list]) => ({
    toward,
    stops: [...list].sort((a, b) => a.sequence - b.sequence),
  }));
}

export interface StopWithDistance {
  stop: Stop;
  distanceKm: number;
}

/** Nearest stop records. Opposite-side stops are separate records and both stay in the list. */
export function nearestStops(stops: readonly Stop[], from: LatLng, limit: number): StopWithDistance[] {
  return stops
    .map((stop) => ({ stop, distanceKm: distanceKm(from, stop) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * The stop records that make up the shelter the user stands at: records with the same name
 * near the anchor, one per corridor (the one closest to `side`, so the opposite side of the road,
 * which is the other direction, is left out). The anchor itself is always included.
 */
export function shelterStops(stops: readonly Stop[], anchor: Stop, side: LatLng = anchor): Stop[] {
  const name = normalizeName(anchor.name);
  const candidates = stops.filter(
    (stop) =>
      normalizeName(stop.name) === name && distanceKm(anchor, stop) * 1000 <= STOP_CLUSTER_RADIUS_M
  );
  const bestPerCorridor = new Map<string, Stop>();
  for (const stop of candidates) {
    if (stop.corridor === anchor.corridor) continue;
    const current = bestPerCorridor.get(stop.corridor);
    if (!current || distanceKm(side, stop) < distanceKm(side, current)) {
      bestPerCorridor.set(stop.corridor, stop);
    }
  }
  return [anchor, ...bestPerCorridor.values()];
}
