import { CrowdStatus, Stop, StopArrival, Vehicle } from '../types/transit';

export interface Arrival<V extends Vehicle = Vehicle> {
  vehicle: V;
  /** The stop of the shelter this bus comes to. */
  stop: Stop;
  /** Server estimate (`eta_min`), always shown with the "Perkiraan" label. */
  minutes: number;
  stopsAway: number;
}

/**
 * Joins the server's arrivals for each stop of a shelter with the live bus list, soonest first.
 * ETA comes from `GET /stops/{id}/arrivals` (decisions.md 2026-12-07); the app no longer estimates it.
 * A bus listed for two stops keeps its soonest arrival. Buses missing from the live list are left out
 * until the next refresh, because the screens need the corridor and direction of the bus.
 */
export function mergeArrivals<V extends Vehicle>(
  results: readonly { stop: Stop; items: readonly StopArrival[] }[],
  vehicles: readonly V[]
): Arrival<V>[] {
  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const best = new Map<string, Arrival<V>>();
  for (const { stop, items } of results) {
    for (const item of items) {
      const vehicle = byId.get(item.vehicle_id);
      // An off-route bus (depot trip, detour) is not coming; an older server may still list it.
      if (!vehicle || vehicle.off_route || !Number.isFinite(item.eta_min)) continue;
      const minutes = Math.max(0, Math.round(item.eta_min));
      const current = best.get(vehicle.id);
      if (!current || minutes < current.minutes) {
        best.set(vehicle.id, { vehicle, stop, minutes, stopsAway: item.stops_away });
      }
    }
  }
  return [...best.values()].sort((a, b) => a.minutes - b.minutes || a.stopsAway - b.stopsAway);
}

/**
 * When the first bus is full, the first later bus that is not full, with the gap in minutes.
 * `levelOf` lets a fresh rider report replace the model level.
 */
export function nextLessCrowded<V extends Vehicle>(
  arrivals: readonly Arrival<V>[],
  levelOf: (vehicle: V) => CrowdStatus = (vehicle) => vehicle.crowd_status
): { first: Arrival<V>; next: Arrival<V>; gapMin: number } | null {
  const [first, ...rest] = arrivals;
  if (!first || levelOf(first.vehicle) !== 'RED') return null;
  const next = rest.find((a) => levelOf(a.vehicle) !== 'RED') ?? rest[0];
  if (!next) return null;
  return { first, next, gapMin: Math.max(0, next.minutes - first.minutes) };
}
