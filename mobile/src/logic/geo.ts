import { BANDUNG_BOUNDS } from '../config/constants';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export function isWithinBandung(point: LatLng): boolean {
  return (
    point.latitude >= BANDUNG_BOUNDS.minLat &&
    point.latitude <= BANDUNG_BOUNDS.maxLat &&
    point.longitude >= BANDUNG_BOUNDS.minLng &&
    point.longitude <= BANDUNG_BOUNDS.maxLng
  );
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const earthRadiusKm = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Compass bearing from `from` to `to` in degrees: 0 is north, 90 is east. */
export function bearingDeg(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
