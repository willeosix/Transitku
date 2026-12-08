import { OFF_ROUTE_M } from '../config/constants';
import { Corridor, Vehicle } from '../types/transit';
import { directionsOf } from './direction';
import { LatLng } from './geo';

/** Decodes a Google encoded polyline (precision 5), the format of `polyline` and `polyline_return`. */
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    const deltas: number[] = [];
    for (let k = 0; k < 2; k++) {
      let shift = 0;
      let result = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      deltas.push(result & 1 ? ~(result >> 1) : result >> 1);
    }
    lat += deltas[0];
    lng += deltas[1];
    points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return points;
}

const EARTH_RADIUS_M = 6_371_000;

/** Shortest distance in meters from a point to a line, on a local flat projection (fine over a few km). */
export function distanceToLineM(point: LatLng, line: readonly LatLng[]): number | null {
  if (line.length === 0) return null;
  const cos = Math.cos((point.latitude * Math.PI) / 180);
  const xy = (p: LatLng) => [
    ((p.longitude * Math.PI) / 180) * EARTH_RADIUS_M * cos,
    ((p.latitude * Math.PI) / 180) * EARTH_RADIUS_M,
  ];
  const [px, py] = xy(point);
  let best = Infinity;
  for (let i = 0; i < line.length; i++) {
    const [ax, ay] = xy(line[i]);
    const [bx, by] = i + 1 < line.length ? xy(line[i + 1]) : [ax, ay];
    const dx = bx - ax;
    const dy = by - ay;
    const seg2 = dx * dx + dy * dy;
    const t = seg2 === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / seg2));
    best = Math.min(best, Math.hypot(px - (ax + t * dx), py - (ay + t * dy)));
  }
  return best;
}

/**
 * Sets `off_route` on every bus. The server sets it (telemetry_worker.py); for an older server the app
 * computes the same rule: more than OFF_ROUTE_M from the line of the bus's own direction. An off-route
 * bus (to or from the depot, a detour) gets no next stop and no ETA, so it never shows as arriving.
 * A bus whose direction or line is unknown is never off route.
 */
export function markOffRoute<V extends Vehicle>(vehicles: readonly V[], corridors: readonly Corridor[]): V[] {
  const lines = new Map<string, LatLng[]>();
  for (const corridor of corridors) {
    for (const d of directionsOf(corridor)) {
      if (d.polyline) lines.set(`${corridor.id}|${d.toward.trim().toLowerCase()}`, decodePolyline(d.polyline));
    }
  }
  return vehicles.map((v) => {
    let off = v.off_route;
    if (typeof off !== 'boolean') {
      const line = lines.get(`${v.corridor}|${(v.toward ?? '').trim().toLowerCase()}`) ?? [];
      const meters = distanceToLineM(v, line);
      off = meters !== null && meters > OFF_ROUTE_M;
    }
    if (!off) return v.off_route === false ? v : { ...v, off_route: false };
    const expand = v.expand ? { ...v.expand, next_stop: undefined } : undefined;
    return { ...v, off_route: true, next_stop: '', eta_next_stop_min: 0, expand };
  });
}

/** Buses that serve their route now: off-route buses (depot trip, detour) are not counted as live. */
export function onRoute<V extends Pick<Vehicle, 'off_route'>>(vehicles: readonly V[]): V[] {
  return vehicles.filter((v) => !v.off_route);
}
