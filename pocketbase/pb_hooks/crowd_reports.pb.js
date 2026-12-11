/// <reference path="../pb_data/types.d.ts" />

// Crowd reports from the app: the server validates them and sets trust_score and is_verified,
// so a client cannot send its own score. Superusers (seed scripts, admin UI) are not changed.
onRecordCreateRequest((e) => {
  if (e.hasSuperuserAuth()) {
    return e.next();
  }

  // Handlers run in their own context, so the rules module is required here, not at the top.
  const rules = require(`${__hooks}/report_rules.js`);
  const record = e.record;

  const report = {
    report_type: record.getString("report_type"),
    vehicle: record.getString("vehicle"),
    stop: record.getString("stop"),
    latitude: record.getFloat("latitude"),
    longitude: record.getFloat("longitude"),
    note: record.getString("note"),
    reporter_name: record.getString("reporter_name"),
  };

  // 400 with the Indonesian message, plus data.reason.code for apps that show their own text.
  // Only a ValidationError keeps its code: PocketBase replaces plain objects in `data`.
  function rejection(error) {
    return new BadRequestError(error.message, { reason: new ValidationError(error.code, error.message) });
  }

  // Positions of the stop and bus the report points at, for the distance rules.
  function position(collection, id) {
    if (!id) {
      return null;
    }
    try {
      const r = $app.findRecordById(collection, id);
      return { latitude: r.getFloat("latitude"), longitude: r.getFloat("longitude") };
    } catch (err) {
      return null;
    }
  }
  const refs = { stop: position("stops", report.stop), vehicle: position("vehicles", report.vehicle) };

  // Demo mode for recording the app (REPORT_DEMO_MODE=on): no location rules, and every report
  // changes live status. Off unless the variable is exactly "on".
  const demo = rules.isDemoMode($os.getenv("REPORT_DEMO_MODE"));

  const error = rules.validateReport(report, refs, { demo: demo });
  if (error) {
    throw rejection(error);
  }

  if (demo) {
    record.set("trust_score", rules.TRUST_IN_BANDUNG);
  } else {
    // validateReport has already checked that a FULL report has a bus with a known position.
    const busDistanceM =
      report.report_type === "FULL"
        ? rules.distanceM(report.latitude, report.longitude, refs.vehicle.latitude, refs.vehicle.longitude)
        : undefined;
    record.set(
      "trust_score",
      rules.trustScore(report.latitude, report.longitude, record.getBool("location_mocked"), busDistanceM)
    );
  }
  // Nobody reviews reports yet, so none is marked as verified.
  record.set("is_verified", false);

  // The optional photo is checked by PocketBase when the record is saved. Its error is rewritten
  // here so the client gets the same kind of message as for the rules above.
  try {
    return e.next();
  } catch (err) {
    const photoError = err && err.value && err.value.data && err.value.data.photo;
    if (photoError) {
      throw rejection(rules.photoRejection(photoError.code));
    }
    throw err;
  }
}, "crowd_reports");
