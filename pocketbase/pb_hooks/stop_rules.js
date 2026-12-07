// Pure rules for the stop endpoints (nearby stops, arrivals at a stop). Used by stops.pb.js
// inside PocketBase and by pocketbase/tests/stop_rules.test.js under Node, so no PocketBase API here.

const NEARBY_DEFAULT_RADIUS_M = 500;
const NEARBY_MAX_RADIUS_M = 3000;
const NEARBY_DEFAULT_LIMIT = 5;
const NEARBY_MAX_LIMIT = 20;

// Average bus speed between stops, same as DEFAULT_SPEED_KMH in backend/transit_logic.py.
const AVG_BUS_SPEED_KMH = 20;
const MIN_ETA_MIN = 1;

const EARTH_RADIUS_M = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function distanceM(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

function parseNumber(value) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return null;
  }
  const n = Number(value);
  return isFinite(n) ? n : null;
}

// Reads lat, lng, radius and limit from query strings.
// Returns { error } or { lat, lng, radius, limit } with defaults applied and limits clamped.
function parseNearbyQuery(query) {
  const lat = parseNumber(query.lat);
  const lng = parseNumber(query.lng);
  if (lat === null || lng === null) {
    return { error: "Parameter lat dan lng wajib diisi dengan angka." };
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: "lat atau lng di luar rentang yang valid." };
  }

  const radiusIn = parseNumber(query.radius);
  const limitIn = parseNumber(query.limit);
  if ((radiusIn !== null && radiusIn <= 0) || (limitIn !== null && limitIn <= 0)) {
    return { error: "radius dan limit harus lebih dari 0." };
  }
  const radius = Math.min(radiusIn === null ? NEARBY_DEFAULT_RADIUS_M : radiusIn, NEARBY_MAX_RADIUS_M);
  const limit = Math.min(limitIn === null ? NEARBY_DEFAULT_LIMIT : Math.floor(limitIn), NEARBY_MAX_LIMIT);
  return { lat, lng, radius, limit };
}

// stops: [{ id, latitude, longitude, ... }]. Returns the closest stops within radius, nearest first,
// each with distance_m (rounded to whole metres).
function nearbyStops(stops, lat, lng, radius, limit) {
  return stops
    .map((s) => ({ stop: s, distance_m: Math.round(distanceM(lat, lng, s.latitude, s.longitude)) }))
    .filter((x) => x.distance_m <= radius)
    .sort((a, b) => a.distance_m - b.distance_m)
    .slice(0, limit);
}

// Estimated minutes until each bus reaches the target stop.
// directionStops: stops of one corridor and one direction, sorted by sequence.
// vehicles: buses of that corridor and direction: [{ id, next_stop, eta_next_stop_min, ... }].
// Buses without next_stop, or that already passed the target, are left out.
// Returns [{ vehicle, eta_min, stops_away }] sorted by eta_min.
function arrivals(targetStopId, directionStops, vehicles) {
  const indexById = {};
  directionStops.forEach((s, i) => {
    indexById[s.id] = i;
  });
  const targetIndex = indexById[targetStopId];
  if (targetIndex === undefined) {
    return [];
  }

  const results = [];
  vehicles.forEach((v) => {
    const nextIndex = indexById[v.next_stop];
    if (nextIndex === undefined || nextIndex > targetIndex) {
      return;
    }
    let alongM = 0;
    for (let i = nextIndex; i < targetIndex; i++) {
      const a = directionStops[i];
      const b = directionStops[i + 1];
      alongM += distanceM(a.latitude, a.longitude, b.latitude, b.longitude);
    }
    const travelMin = alongM / 1000 / AVG_BUS_SPEED_KMH * 60;
    const eta = Math.max(MIN_ETA_MIN, Math.round((v.eta_next_stop_min || 0) + travelMin));
    results.push({ vehicle: v, eta_min: eta, stops_away: targetIndex - nextIndex });
  });
  return results.sort((a, b) => a.eta_min - b.eta_min);
}

module.exports = {
  NEARBY_DEFAULT_RADIUS_M,
  NEARBY_MAX_RADIUS_M,
  NEARBY_DEFAULT_LIMIT,
  NEARBY_MAX_LIMIT,
  AVG_BUS_SPEED_KMH,
  MIN_ETA_MIN,
  distanceM,
  parseNearbyQuery,
  nearbyStops,
  arrivals,
};
