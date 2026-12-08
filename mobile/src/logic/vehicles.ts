import { CROWD_HIGH_FROM, CROWD_MEDIUM_FROM } from '../config/constants';
import { CrowdStatus, Vehicle } from '../types/transit';

/**
 * PocketBase stores an empty number as 0, so `eta_next_stop_min` is 0 both for "arrives now"
 * and for "unknown". Only a bus with a `next_stop` has a real ETA.
 */
export function hasKnownEta(vehicle: Pick<Vehicle, 'next_stop' | 'eta_next_stop_min'>): boolean {
  return Boolean(vehicle.next_stop) && Number.isFinite(vehicle.eta_next_stop_min);
}

/** Sorts by minutes to the next stop; buses without a known ETA go last, in their original order. */
export function sortByEta<T extends Pick<Vehicle, 'next_stop' | 'eta_next_stop_min'>>(
  vehicles: readonly T[]
): T[] {
  return vehicles
    .map((vehicle, index) => ({ vehicle, index }))
    .sort((a, b) => {
      const aKnown = hasKnownEta(a.vehicle);
      const bKnown = hasKnownEta(b.vehicle);
      if (aKnown !== bKnown) return aKnown ? -1 : 1;
      if (aKnown && bKnown && a.vehicle.eta_next_stop_min !== b.vehicle.eta_next_stop_min) {
        return a.vehicle.eta_next_stop_min - b.vehicle.eta_next_stop_min;
      }
      return a.index - b.index;
    })
    .map((entry) => entry.vehicle);
}

/** Crowd level from the server status, falling back to the load factor when the status is missing. */
export function crowdLevel(vehicle: Pick<Vehicle, 'crowd_status' | 'load_factor'>): CrowdStatus {
  if (vehicle.crowd_status === 'GREEN' || vehicle.crowd_status === 'YELLOW' || vehicle.crowd_status === 'RED') {
    return vehicle.crowd_status;
  }
  return crowdLevelFromLoad(vehicle.load_factor);
}

export function crowdLevelFromLoad(loadFactor: number): CrowdStatus {
  if (loadFactor > CROWD_HIGH_FROM) return 'RED';
  if (loadFactor >= CROWD_MEDIUM_FROM) return 'YELLOW';
  return 'GREEN';
}
