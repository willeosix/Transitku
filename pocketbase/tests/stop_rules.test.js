// Run with: node --test pocketbase/tests/stop_rules.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../pb_hooks/stop_rules.js");

// Stops on a north-bound line, 0.01 degree latitude (about 1.11 km) apart.
const LINE = [0, 1, 2, 3].map((i) => ({ id: "s" + i, latitude: -6.95 + 0.01 * i, longitude: 107.6 }));

test("parseNearbyQuery applies defaults", () => {
  const q = rules.parseNearbyQuery({ lat: "-6.9", lng: "107.6" });
  assert.deepEqual(q, { lat: -6.9, lng: 107.6, radius: rules.NEARBY_DEFAULT_RADIUS_M, limit: rules.NEARBY_DEFAULT_LIMIT });
});

test("parseNearbyQuery clamps radius and limit to the maximum", () => {
  const q = rules.parseNearbyQuery({ lat: "-6.9", lng: "107.6", radius: "99999", limit: "500" });
  assert.equal(q.radius, rules.NEARBY_MAX_RADIUS_M);
  assert.equal(q.limit, rules.NEARBY_MAX_LIMIT);
});

test("parseNearbyQuery rejects missing, non-numeric and out-of-range coordinates", () => {
  assert.ok(rules.parseNearbyQuery({ lng: "107.6" }).error);
  assert.ok(rules.parseNearbyQuery({ lat: "abc", lng: "107.6" }).error);
  assert.ok(rules.parseNearbyQuery({ lat: "-95", lng: "107.6" }).error);
});

test("parseNearbyQuery rejects zero or negative radius and limit", () => {
  assert.ok(rules.parseNearbyQuery({ lat: "-6.9", lng: "107.6", radius: "0" }).error);
  assert.ok(rules.parseNearbyQuery({ lat: "-6.9", lng: "107.6", limit: "-1" }).error);
});

test("nearbyStops returns stops within radius, nearest first", () => {
  const result = rules.nearbyStops(LINE, -6.93, 107.6, 1200, 5);
  assert.deepEqual(result.map((r) => r.stop.id), ["s2", "s1", "s3"]);
  assert.equal(result[0].distance_m, 0);
});

test("nearbyStops respects the limit", () => {
  assert.equal(rules.nearbyStops(LINE, -6.93, 107.6, 3000, 1).length, 1);
});

test("arrivals adds travel along the stops to the bus ETA to its next stop", () => {
  const result = rules.arrivals("s3", LINE, [{ id: "v1", next_stop: "s1", eta_next_stop_min: 2 }]);
  // 2 stretches of about 1.11 km at 20 km/h is about 6.7 min, plus 2 min.
  assert.equal(result.length, 1);
  assert.equal(result[0].eta_min, 9);
  assert.equal(result[0].stops_away, 2);
});

test("arrivals uses the bus ETA when the target is its next stop", () => {
  const result = rules.arrivals("s1", LINE, [{ id: "v1", next_stop: "s1", eta_next_stop_min: 4 }]);
  assert.equal(result[0].eta_min, 4);
  assert.equal(result[0].stops_away, 0);
});

test("arrivals leaves out buses past the stop or without next_stop", () => {
  const result = rules.arrivals("s1", LINE, [
    { id: "past", next_stop: "s2", eta_next_stop_min: 1 },
    { id: "unknown", next_stop: "", eta_next_stop_min: 0 },
  ]);
  assert.deepEqual(result, []);
});

test("arrivals sorts buses by ETA", () => {
  const result = rules.arrivals("s3", LINE, [
    { id: "far", next_stop: "s0", eta_next_stop_min: 1 },
    { id: "near", next_stop: "s3", eta_next_stop_min: 2 },
  ]);
  assert.deepEqual(result.map((r) => r.vehicle.id), ["near", "far"]);
});

test("arrivals gives at least the minimum ETA", () => {
  const result = rules.arrivals("s1", LINE, [{ id: "v1", next_stop: "s1", eta_next_stop_min: 0 }]);
  assert.equal(result[0].eta_min, rules.MIN_ETA_MIN);
});

test("arrivals returns nothing for a stop outside the direction", () => {
  assert.deepEqual(rules.arrivals("other", LINE, [{ id: "v1", next_stop: "s0", eta_next_stop_min: 1 }]), []);
});
