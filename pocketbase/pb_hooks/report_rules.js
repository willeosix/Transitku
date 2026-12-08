// Pure rules for crowd reports. Used by crowd_reports.pb.js inside PocketBase and by
// pocketbase/tests/report_rules.test.js under Node, so it must not use any PocketBase API.

// Area where a report is accepted: every MJT stop (Bandung Raya, out to Baleendah, Jatinangor and
// Majalaya) plus about 1 km. Measured from the synced stops on 2026-12-08:
// lat -7.0498 to -6.8423, lng 107.4653 to 107.7730.
const BANDUNG_BOUNDS = { minLat: -7.06, maxLat: -6.83, minLng: 107.45, maxLng: 107.79 };

const TRUST_IN_BANDUNG = 90;
// The phone said its location is mocked (fake GPS app), so the position cannot be trusted.
const TRUST_MOCKED = 30;
// FULL report from farther than FULL_TRUSTED_DISTANCE_M: kept and listed, but the app only lets
// reports scoring 60 or more (REPORT_MIN_TRUST in mobile/src/config/constants.ts) change live status.
const TRUST_FULL_FAR = 50;
// Only reachable by reports created before GPS was required (backend/update_schema_and_seed.py).
const TRUST_OUTSIDE_BANDUNG = 55;
const TRUST_NO_GPS = 75;

// How far the reporter may be from what they report on.
// Same values as REPORT_QUEUE_MAX_M, REPORT_BUS_MAX_M and REPORT_BUS_TRUSTED_M in the app.
const QUEUE_MAX_DISTANCE_M = 150;
const FULL_MAX_DISTANCE_M = 500;
const FULL_TRUSTED_DISTANCE_M = 300;

const EARTH_RADIUS_M = 6371000;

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

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

// Same formula as distanceM in stop_rules.js. Copied, not required, because PocketBase loads each
// hook module on its own.
function distanceM(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

// busDistanceM: distance from the reporter to the bus, for FULL reports only (otherwise omitted).
function trustScore(latitude, longitude, locationMocked, busDistanceM) {
  if (locationMocked) {
    return TRUST_MOCKED;
  }
  if (typeof busDistanceM === "number" && busDistanceM > FULL_TRUSTED_DISTANCE_M) {
    return TRUST_FULL_FAR;
  }
  if (!hasGps(latitude, longitude)) {
    return TRUST_NO_GPS;
  }
  return isInBandung(latitude, longitude) ? TRUST_IN_BANDUNG : TRUST_OUTSIDE_BANDUNG;
}

// Returns an error message for the API client, or null when the report is valid.
// refs holds the records the report points at, loaded by the hook:
//   refs.stop:    { latitude, longitude } of report.stop, or null when it does not exist;
//   refs.vehicle: { latitude, longitude } of report.vehicle (its latest position), or null.
function validateReport(report, refs) {
  refs = refs || {};
  if (REPORT_TYPES.indexOf(report.report_type) === -1) {
    return "report_type wajib salah satu dari FULL, QUEUE, TRAFFIC.";
  }

  const latitude = report.latitude || 0;
  const longitude = report.longitude || 0;
  if (latitude === 0 && longitude === 0) {
    return "Lokasi GPS wajib dikirim (latitude dan longitude).";
  }
  if (latitude === 0 || longitude === 0) {
    return "latitude dan longitude harus dikirim bersama.";
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return "Koordinat di luar rentang yang valid.";
  }
  if (!isInBandung(latitude, longitude)) {
    return "Lokasi di luar area layanan Metro Jabar Trans.";
  }

  if (report.report_type === "QUEUE") {
    if (!report.stop) {
      return "Laporan QUEUE wajib menyertakan stop.";
    }
    if (!refs.stop) {
      return "Halte pada laporan tidak ditemukan.";
    }
    if (distanceM(latitude, longitude, refs.stop.latitude, refs.stop.longitude) > QUEUE_MAX_DISTANCE_M) {
      return "Lokasimu lebih dari " + QUEUE_MAX_DISTANCE_M + " m dari halte yang dilaporkan.";
    }
  }

  if (report.report_type === "FULL") {
    if (!report.vehicle) {
      return "Laporan FULL wajib menyertakan vehicle.";
    }
    if (!refs.vehicle) {
      return "Bus pada laporan tidak ditemukan.";
    }
    if (!hasGps(refs.vehicle.latitude, refs.vehicle.longitude)) {
      return "Posisi bus belum diketahui, laporan FULL belum bisa dikirim.";
    }
    if (distanceM(latitude, longitude, refs.vehicle.latitude, refs.vehicle.longitude) > FULL_MAX_DISTANCE_M) {
      return "Lokasimu lebih dari " + FULL_MAX_DISTANCE_M + " m dari posisi bus terakhir.";
    }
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
  TRUST_MOCKED,
  TRUST_FULL_FAR,
  QUEUE_MAX_DISTANCE_M,
  FULL_MAX_DISTANCE_M,
  FULL_TRUSTED_DISTANCE_M,
  MAX_NOTE_LENGTH,
  MAX_NAME_LENGTH,
  hasGps,
  isInBandung,
  distanceM,
  trustScore,
  PHOTO_MAX_MB,
  validateReport,
  photoErrorMessage,
};
