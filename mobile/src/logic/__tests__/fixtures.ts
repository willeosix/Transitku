import { Stop, Vehicle } from '../../types/transit';

export function stop(partial: Partial<Stop> & Pick<Stop, 'id'>): Stop {
  return {
    name: partial.id,
    corridor: 'K2',
    toward: 'Alun-Alun',
    sequence: 1,
    latitude: -6.9,
    longitude: 107.6,
    zone_tag: 'general',
    nearby_landmark: '',
    ...partial,
  };
}

export function vehicle(partial: Partial<Vehicle> & Pick<Vehicle, 'id'>): Vehicle {
  return {
    plate_number: partial.id,
    corridor: 'K2',
    vehicle_type: 'Bus Kota',
    latitude: -6.9,
    longitude: 107.6,
    capacity_max: 40,
    passenger_count: 10,
    load_factor: 25,
    crowd_status: 'GREEN',
    eta_next_stop_min: 0,
    headway_min: 8,
    toward: 'Alun-Alun',
    next_stop: '',
    updated: '2026-12-07 12:00:00.000Z',
    ...partial,
  };
}

/** Five stops 1.1 km apart (0.01 degree of latitude) heading to Alun-Alun, plus the other side. */
export const line: Stop[] = [1, 2, 3, 4, 5].map((n) =>
  stop({ id: `a${n}`, name: `Halte ${n}`, sequence: n, latitude: -6.9 + n * 0.01 })
);
export const otherSide: Stop[] = [1, 2, 3, 4, 5].map((n) =>
  stop({ id: `b${n}`, name: `Halte ${6 - n}`, toward: 'Kota Baru', sequence: n, latitude: -6.9 + (6 - n) * 0.01 + 0.0002 })
);
