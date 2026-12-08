// Pure rules for crowd reports. Used by crowd_reports.pb.js inside PocketBase and by
// pocketbase/tests/report_rules.test.js under Node, so it must not use any PocketBase API.

const BANDUNG_BOUNDS = { minLat: -6.97, maxLat: -6.84, minLng: 107.54, maxLng: 107.72 };

const TRUST_IN_BANDUNG = 90;
const TRUST_OUTSIDE_BANDUNG = 55;
const TRUST_NO_GPS = 75;

const MAX_NOTE_LENGTH = 280;
const MAX_NAME_LENGTH = 60;

const REPORT_TYPES = ["FULL", "QUEUE", "TRAFFIC"];

// Optional photo evidence. Same limits as the `photo` field in pocketbase/schema/transit_collections.json,
// where PocketBase enforces them (content type is detected from the file bytes, not the name).
const PHOTO_MAX_MB = 2;
const PHOTO_TYPES_LABEL = "JPEG, PNG, atau WebP";

function isNumber(value) {
  return typeof value === "number" && isFinite(value);
}

// PocketBase stores an empty number as 0, and 0,0 is in the Atlantic, so 0 means "not sent".
function hasGps(latitude, longitude) {
  return isNumber(latitude) && isNumber(longitude) && (latitude !== 0 || longitude !== 0);
}

function isInBandung(latitude, longitude) {
  return (
    latitude >= BANDUNG_BOUNDS.minLat &&
    latitude <= BANDUNG_BOUNDS.maxLat &&
    longitude >= BANDUNG_BOUNDS.minLng &&
    longitude <= BANDUNG_BOUNDS.maxLng
  );
}

function trustScore(latitude, longitude) {
  if (!hasGps(latitude, longitude)) {
    return TRUST_NO_GPS;
  }
  return isInBandung(latitude, longitude) ? TRUST_IN_BANDUNG : TRUST_OUTSIDE_BANDUNG;
}

// Returns an error message for the API client, or null when the report is valid.
function validateReport(report) {
  if (REPORT_TYPES.indexOf(report.report_type) === -1) {
    return "report_type wajib salah satu dari FULL, QUEUE, TRAFFIC.";
  }
  if (report.report_type === "FULL" && !report.vehicle) {
    return "Laporan FULL wajib menyertakan vehicle.";
  }

  const latitude = report.latitude || 0;
  const longitude = report.longitude || 0;
  if ((latitude === 0) !== (longitude === 0)) {
    return "latitude dan longitude harus dikirim bersama.";
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return "Koordinat di luar rentang yang valid.";
  }

  if ((report.note || "").length > MAX_NOTE_LENGTH) {
    return "note maksimal " + MAX_NOTE_LENGTH + " karakter.";
  }
  if ((report.reporter_name || "").length > MAX_NAME_LENGTH) {
    return "reporter_name maksimal " + MAX_NAME_LENGTH + " karakter.";
  }
  return null;
}

// PocketBase reports a rejected photo with an English validation code. Returns the message for the
// API client, in the same language as the other report errors.
function photoErrorMessage(code) {
  if (code === "validation_invalid_mime_type") {
    return "Foto harus berupa gambar " + PHOTO_TYPES_LABEL + ".";
  }
  if (code === "validation_file_size_limit") {
    return "Ukuran foto maksimal " + PHOTO_MAX_MB + " MB.";
  }
  return "Foto tidak valid. Kirim satu gambar " + PHOTO_TYPES_LABEL + ", maksimal " + PHOTO_MAX_MB + " MB.";
}

module.exports = {
  BANDUNG_BOUNDS,
  TRUST_IN_BANDUNG,
  TRUST_OUTSIDE_BANDUNG,
  TRUST_NO_GPS,
  MAX_NOTE_LENGTH,
  MAX_NAME_LENGTH,
  hasGps,
  isInBandung,
  trustScore,
  PHOTO_MAX_MB,
  validateReport,
  photoErrorMessage,
};
