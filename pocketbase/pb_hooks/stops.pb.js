/// <reference path="../pb_data/types.d.ts" />

// Stop endpoints for the app and partners, served by the gateway as
//   GET /api/v1/stops/nearby?lat=..&lng=..&radius=..&limit=..
//   GET /api/v1/stops/{id}/arrivals
// Rules (distances, ETA) live in stop_rules.js. Handlers run in their own context, so every
// helper is required or defined inside the handler.

routerAdd("GET", "/api/transitku/stops/nearby", (e) => {
  const rules = require(`${__hooks}/stop_rules.js`);
  const params = e.request.url.query();
  const q = rules.parseNearbyQuery({
    lat: params.get("lat"),
    lng: params.get("lng"),
    radius: params.get("radius"),
    limit: params.get("limit"),
  });
  if (q.error) {
    throw new BadRequestError(q.error);
  }

  const corridors = {};
  $app.findAllRecords("corridors").forEach((c) => {
    corridors[c.id] = { id: c.id, code: c.getString("code"), name: c.getString("name") };
  });
  const stops = $app.findAllRecords("stops").map((s) => ({
    id: s.id,
    name: s.getString("name"),
    corridor: corridors[s.getString("corridor")] || null,
    toward: s.getString("toward"),
    sequence: s.getInt("sequence"),
    latitude: s.getFloat("latitude"),
    longitude: s.getFloat("longitude"),
    zone_tag: s.getString("zone_tag"),
  }));

  const items = rules.nearbyStops(stops, q.lat, q.lng, q.radius, q.limit).map((x) => {
    const item = Object.assign({}, x.stop);
    item.distance_m = x.distance_m;
    return item;
  });
  return e.json(200, { lat: q.lat, lng: q.lng, radius_m: q.radius, items: items });
});

routerAdd("GET", "/api/transitku/stops/{id}/arrivals", (e) => {
  const rules = require(`${__hooks}/stop_rules.js`);
  const id = e.request.pathValue("id");

  let target;
  try {
    target = $app.findRecordById("stops", id);
  } catch (err) {
    throw new NotFoundError("Halte tidak ditemukan.");
  }
  const corridorId = target.getString("corridor");
  const toward = target.getString("toward");

  let corridor = null;
  try {
    const c = $app.findRecordById("corridors", corridorId);
    corridor = { id: c.id, code: c.getString("code"), name: c.getString("name") };
  } catch (err) {
    corridor = null;
  }

  const sameDirection = $dbx.hashExp({ corridor: corridorId, toward: toward });
  const directionStops = $app
    .findAllRecords("stops", sameDirection)
    .map((s) => ({ id: s.id, sequence: s.getInt("sequence"), latitude: s.getFloat("latitude"), longitude: s.getFloat("longitude") }))
    .sort((a, b) => a.sequence - b.sequence);
  const vehicles = $app.findAllRecords("vehicles", sameDirection).map((v) => ({
    id: v.id,
    plate_number: v.getString("plate_number"),
    next_stop: v.getString("next_stop"),
    eta_next_stop_min: v.getFloat("eta_next_stop_min"),
    crowd_status: v.getString("crowd_status"),
    load_factor: v.getFloat("load_factor"),
    updated: String(v.get("updated")),
  }));

  const items = rules.arrivals(target.id, directionStops, vehicles).map((a) => ({
    vehicle_id: a.vehicle.id,
    plate_number: a.vehicle.plate_number,
    eta_min: a.eta_min,
    stops_away: a.stops_away,
    estimate: true,
    crowd_status: a.vehicle.crowd_status,
    load_factor: a.vehicle.load_factor,
    vehicle_updated: a.vehicle.updated,
  }));

  return e.json(200, {
    stop: {
      id: target.id,
      name: target.getString("name"),
      corridor: corridor,
      toward: toward,
      sequence: target.getInt("sequence"),
      latitude: target.getFloat("latitude"),
      longitude: target.getFloat("longitude"),
    },
    items: items,
  });
});
