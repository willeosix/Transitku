"""Pure transit calculations used by the telemetry worker. No network, no PocketBase.

Stops for one corridor direction are given as a list ordered by sequence, each a
dict with at least "latitude" and "longitude".
"""
import math

# Tunable parameters for next-stop and ETA estimation.
EARTH_RADIUS_KM = 6371.0
MIN_SPEED_KMH = 8.0          # floor for ETA: a stopped bus still gets a finite ETA
DEFAULT_SPEED_KMH = 20.0     # when the GPS speed is missing or near zero
RAIN_SPEED_KMH = 15.0        # same, when it rains in Bandung
STOPPED_SPEED_KMH = 5.0      # GPS speeds below this count as "near zero"
MIN_ETA_MIN = 1
MAX_ETA_MIN = 30
# A bus farther than this from the line of its own direction is off its route (to or from
# the depot, a detour). Same value as OFF_ROUTE_M in mobile/src/config/constants.ts.
OFF_ROUTE_KM = 0.3


def haversine_km(lat1, lon1, lat2, lon2):
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2
         + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2)
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def _to_xy_km(lat, lon, ref_lat):
    # Local flat projection; accurate enough over a few kilometres.
    x = math.radians(lon) * EARTH_RADIUS_KM * math.cos(math.radians(ref_lat))
    y = math.radians(lat) * EARTH_RADIUS_KM
    return x, y


def _project(px, py, ax, ay, bx, by):
    """Position t of point P along segment AB (0 at A, 1 at B, may be outside) and distance to the segment."""
    dx, dy = bx - ax, by - ay
    seg2 = dx * dx + dy * dy
    t = 0.0 if seg2 == 0 else ((px - ax) * dx + (py - ay) * dy) / seg2
    tc = min(1.0, max(0.0, t))
    cx, cy = ax + tc * dx, ay + tc * dy
    return t, math.hypot(px - cx, py - cy)


def find_next_stop_index(lat, lon, stops):
    """Index of the next stop ahead of the bus in `stops` (one direction, ordered), or None.

    The bus is matched to the closest segment between consecutive stops; the next stop
    is that segment's end. Before the first stop it is the first stop. Past the last
    stop (end of the route) there is no next stop.
    """
    if not stops:
        return None
    if len(stops) == 1:
        return 0
    ref = stops[0]["latitude"]
    pts = [_to_xy_km(s["latitude"], s["longitude"], ref) for s in stops]
    px, py = _to_xy_km(lat, lon, ref)

    best_i, best_t, best_d = 0, 0.0, float("inf")
    for i in range(len(pts) - 1):
        t, d = _project(px, py, *pts[i], *pts[i + 1])
        if d < best_d:
            best_i, best_t, best_d = i, t, d

    last_seg = len(pts) - 2
    if best_i == 0 and best_t <= 0:
        return 0
    if best_i == last_seg and best_t >= 1:
        return None
    return best_i + 1


def effective_speed_kmh(gps_speed_kmh, is_raining):
    if gps_speed_kmh is not None and gps_speed_kmh >= STOPPED_SPEED_KMH:
        return float(gps_speed_kmh)
    return RAIN_SPEED_KMH if is_raining else DEFAULT_SPEED_KMH


def eta_minutes(distance_km, speed_kmh):
    """Minutes to cover `distance_km`, clamped to [MIN_ETA_MIN, MAX_ETA_MIN]."""
    minutes = distance_km / max(MIN_SPEED_KMH, speed_kmh) * 60
    return max(MIN_ETA_MIN, min(MAX_ETA_MIN, int(round(minutes))))


def next_stop_and_eta(lat, lon, stops, gps_speed_kmh, is_raining):
    """(index of next stop, ETA in minutes) for a bus, or (None, None) at the end of the route."""
    idx = find_next_stop_index(lat, lon, stops)
    if idx is None:
        return None, None
    stop = stops[idx]
    dist = haversine_km(lat, lon, stop["latitude"], stop["longitude"])
    return idx, eta_minutes(dist, effective_speed_kmh(gps_speed_kmh, is_raining))


def decode_polyline(encoded, precision=5):
    """Decodes a Google encoded polyline (the MJT route `points`) into [(lat, lon), ...]."""
    points = []
    index = lat = lon = 0
    factor = 10 ** precision
    while index < len(encoded):
        deltas = []
        for _ in range(2):
            shift = result = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            deltas.append(~(result >> 1) if result & 1 else result >> 1)
        lat += deltas[0]
        lon += deltas[1]
        points.append((lat / factor, lon / factor))
    return points


def distance_to_line_km(lat, lon, line):
    """Shortest distance from a point to a line given as [(lat, lon), ...]. None for an empty line."""
    if not line:
        return None
    px, py = _to_xy_km(lat, lon, lat)
    if len(line) == 1:
        return haversine_km(lat, lon, line[0][0], line[0][1])
    best = None
    for (alat, alon), (blat, blon) in zip(line, line[1:]):
        ax, ay = _to_xy_km(alat, alon, lat)
        bx, by = _to_xy_km(blat, blon, lat)
        _, dist = _project(px, py, ax, ay, bx, by)
        best = dist if best is None else min(best, dist)
    return best


def route_points_toward(routes, toward):
    """Encoded line of the route (one direction of a corridor) heading to `toward`, or "" if none."""
    wanted = (toward or "").strip().lower()
    for route in routes:
        if str(route.get("toward") or "").strip().lower() == wanted:
            return str(route.get("points") or "")
    return ""


def is_off_route(lat, lon, line, max_km=OFF_ROUTE_KM):
    """True when the bus is more than `max_km` from `line` ([(lat, lon), ...], its own direction).

    An empty line (direction unknown, or no line synced yet) never counts as off route,
    because there is nothing to compare with.
    """
    distance = distance_to_line_km(lat, lon, line)
    return distance is not None and distance > max_km
