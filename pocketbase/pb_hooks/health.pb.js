/// <reference path="../pb_data/types.d.ts" />

// Health for clients and partners: transit-service is up, and how old the live bus data is.
// Served by the gateway at /api/v1/health. "stale" means the telemetry worker or its source
// stopped writing, so positions on the map are frozen.
routerAdd("GET", "/api/transitku/health", (e) => {
  // Handlers run in their own context, so the constant lives here.
  const STALE_AFTER_SEC = 120;

  let lastUpdate = null;
  try {
    const records = $app.findRecordsByFilter("vehicles", "id != ''", "-updated", 1, 0);
    if (records.length > 0) {
      lastUpdate = new Date(String(records[0].get("updated")).replace(" ", "T"));
    }
  } catch (err) {
    lastUpdate = null;
  }

  if (!lastUpdate || isNaN(lastUpdate.getTime())) {
    return e.json(200, { status: "no_data", service: "transitku", group: "Aglio", transit: "ok", vehicles_updated: null, data_age_sec: null });
  }

  const ageSec = Math.max(0, Math.round((Date.now() - lastUpdate.getTime()) / 1000));
  return e.json(200, {
    status: ageSec > STALE_AFTER_SEC ? "stale" : "ok",
    service: "transitku",
    group: "Aglio",
    transit: "ok",
    vehicles_updated: lastUpdate.toISOString(),
    data_age_sec: ageSec,
  });
});
