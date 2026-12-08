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
