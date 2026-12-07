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
    latitude: record.getFloat("latitude"),
    longitude: record.getFloat("longitude"),
    note: record.getString("note"),
    reporter_name: record.getString("reporter_name"),
  };

  const error = rules.validateReport(report);
  if (error) {
    throw new BadRequestError(error);
  }

  record.set("trust_score", rules.trustScore(report.latitude, report.longitude));
  // Nobody reviews reports yet, so none is marked as verified.
  record.set("is_verified", false);

  return e.next();
}, "crowd_reports");
