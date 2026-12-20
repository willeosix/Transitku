// Run with: node --test pocketbase/tests/report_rules.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../pb_hooks/report_rules.js");

// Reporter at Alun-Alun Bandung; the stop and the bus are about 110 m away (0.001 degree).
const HERE = { latitude: -6.9218, longitude: 107.6071 };
const NEAR = { latitude: -6.9228, longitude: 107.6071 };
const FAR = { latitude: -6.9318, longitude: 107.6071 }; // about 1.1 km
// Points due south of HERE, `m` metres away (1 degree of latitude is about 111.2 km).
const south = (m) => ({ latitude: HERE.latitude - m / 111195, longitude: HERE.longitude });
const valid = { report_type: "FULL", vehicle: "bus1", stop: "", ...HERE, note: "", reporter_name: "Raka" };
const refsNear = { stop: NEAR, vehicle: NEAR };

test("score is high for GPS inside the service area", () => {
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, false), rules.TRUST_IN_BANDUNG);
});

test("mocked location gets the lowest score", () => {
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, true), rules.TRUST_MOCKED);
});

test("older reports outside the area or without GPS keep their scores", () => {
  assert.equal(rules.trustScore(-6.2, 106.8, false), rules.TRUST_OUTSIDE_BANDUNG);
  assert.equal(rules.trustScore(0, 0, false), rules.TRUST_NO_GPS);
});

test("service area covers the far ends of K3, K5 and K6", () => {
  assert.ok(rules.isInBandung(-7.0498, 107.6297)); // Baleendah
  assert.ok(rules.isInBandung(-6.9286, 107.7730)); // Jatinangor
  assert.ok(rules.isInBandung(-7.0450, 107.7500)); // Majalaya
});

test("FULL near the bus passes", () => {
  assert.equal(rules.validateReport(valid, refsNear), null);
});

test("report without GPS is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, latitude: 0, longitude: 0 }, refsNear).code, "gps_required");
  assert.match(rules.validateReport({ ...valid, latitude: 0, longitude: 0 }, refsNear).message, /GPS wajib/);
});

test("only one coordinate is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, longitude: 0 }, refsNear).code, "gps_incomplete");
  assert.match(rules.validateReport({ ...valid, longitude: 0 }, refsNear).message, /dikirim bersama/);
});

test("coordinates out of range are rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, latitude: -95 }, refsNear), null);
});

test("GPS outside the service area is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, latitude: -6.2, longitude: 106.8 }, refsNear).code, "outside_area");
  assert.match(rules.validateReport({ ...valid, latitude: -6.2, longitude: 106.8 }, refsNear).message, /di luar area layanan/);
});

test("unknown or empty report_type is rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, report_type: "" }, refsNear), null);
  assert.notEqual(rules.validateReport({ ...valid, report_type: "FAKE" }, refsNear), null);
});

test("FULL without a vehicle is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, vehicle: "" }, refsNear).code, "vehicle_required");
  assert.match(rules.validateReport({ ...valid, vehicle: "" }, refsNear).message, /wajib menyertakan vehicle/);
});

test("FULL with a vehicle that does not exist is rejected", () => {
  assert.equal(rules.validateReport(valid, { vehicle: null }).code, "vehicle_not_found");
  assert.match(rules.validateReport(valid, { vehicle: null }).message, /Bus pada laporan tidak ditemukan/);
});

test("FULL with a bus position of 0,0 is rejected", () => {
  assert.equal(rules.validateReport(valid, { vehicle: { latitude: 0, longitude: 0 } }).code, "vehicle_no_position");
  assert.match(rules.validateReport(valid, { vehicle: { latitude: 0, longitude: 0 } }).message, /Posisi bus belum diketahui/);
});

test("FULL more than 500 m from the bus is rejected", () => {
  assert.equal(rules.validateReport(valid, { vehicle: south(600) }).code, "too_far_bus");
  assert.match(rules.validateReport(valid, { vehicle: south(600) }).message, /500 m dari posisi bus/);
});

test("FULL 400 m from the bus passes", () => {
  assert.equal(rules.validateReport(valid, { vehicle: south(400) }), null);
});

test("FULL up to 300 m from the bus keeps the full score", () => {
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, false, 250), rules.TRUST_IN_BANDUNG);
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, false, 300), rules.TRUST_IN_BANDUNG);
});

test("FULL 300 to 500 m from the bus scores below the app's live threshold of 60", () => {
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, false, 400), rules.TRUST_FULL_FAR);
  assert.ok(rules.TRUST_FULL_FAR < 60);
});

test("mocked location wins over the distance score", () => {
  assert.equal(rules.trustScore(HERE.latitude, HERE.longitude, true, 400), rules.TRUST_MOCKED);
});

test("QUEUE near its stop passes", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", vehicle: "", stop: "halte1" }, refsNear), null);
});

test("QUEUE without a stop is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", vehicle: "" }, refsNear).code, "stop_required");
  assert.match(rules.validateReport({ ...valid, report_type: "QUEUE", vehicle: "" }, refsNear).message, /wajib menyertakan stop/);
});

test("QUEUE with a stop that does not exist is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", stop: "x" }, { stop: null }).code, "stop_not_found");
  assert.match(rules.validateReport({ ...valid, report_type: "QUEUE", stop: "x" }, { stop: null }).message, /Halte pada laporan tidak ditemukan/);
});

test("QUEUE 140 m from the stop passes", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", stop: "halte1" }, { stop: south(140) }), null);
});

test("QUEUE more than 150 m from the stop is rejected", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", stop: "halte1" }, { stop: south(160) }).code, "too_far_stop");
  assert.match(rules.validateReport({ ...valid, report_type: "QUEUE", stop: "halte1" }, { stop: south(160) }).message, /150 m dari halte/);
});

test("TRAFFIC needs only GPS", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "TRAFFIC", vehicle: "", stop: "" }, {}), null);
});

test("note and reporter_name over the limit are rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, note: "x".repeat(rules.MAX_NOTE_LENGTH + 1) }, refsNear), null);
  assert.notEqual(rules.validateReport({ ...valid, reporter_name: "x".repeat(rules.MAX_NAME_LENGTH + 1) }, refsNear), null);
});

test("note at the limit passes", () => {
  assert.equal(rules.validateReport({ ...valid, note: "x".repeat(rules.MAX_NOTE_LENGTH) }, refsNear), null);
});

test("photo with a non-image content type gets a message naming the allowed types", () => {
  assert.match(rules.photoRejection("validation_invalid_mime_type").message, /JPEG, PNG, atau WebP/);
});

test("photo over the size limit gets a message with the limit", () => {
  assert.match(rules.photoRejection("validation_file_size_limit").message, new RegExp(rules.PHOTO_MAX_MB + " MB"));
});

test("unknown photo error still gets a message for the client", () => {
  const message = rules.photoRejection("something_else").message;
  assert.match(message, /Foto tidak valid/);
  assert.match(message, /JPEG, PNG, atau WebP/);
});

test("every rejection carries a stable code for apps", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "FAKE" }, refsNear).code, "invalid_type");
  assert.equal(rules.validateReport({ ...valid, latitude: -95 }, refsNear).code, "gps_invalid");
  assert.equal(rules.validateReport({ ...valid, note: "x".repeat(rules.MAX_NOTE_LENGTH + 1) }, refsNear).code, "note_too_long");
  assert.equal(rules.validateReport({ ...valid, reporter_name: "x".repeat(rules.MAX_NAME_LENGTH + 1) }, refsNear).code, "name_too_long");
  assert.equal(rules.photoRejection("validation_invalid_mime_type").code, "photo_type");
  assert.equal(rules.photoRejection("validation_file_size_limit").code, "photo_too_large");
  assert.equal(rules.photoRejection("something_else").code, "photo_invalid");
});

test("demo mode is on only for the exact value on", () => {
  assert.equal(rules.isDemoMode("on"), true);
  assert.equal(rules.isDemoMode(" ON "), true);
  assert.equal(rules.isDemoMode("off"), false);
  assert.equal(rules.isDemoMode("true"), false);
  assert.equal(rules.isDemoMode(""), false);
  assert.equal(rules.isDemoMode(undefined), false);
});

test("demo mode accepts reports from anywhere, even without GPS", () => {
  const demo = { demo: true };
  const far = { stop: FAR, vehicle: FAR };
  const queue = { ...valid, report_type: "QUEUE", vehicle: "", stop: "stop1" };
  assert.equal(rules.validateReport(queue, far, demo), null);
  assert.equal(rules.validateReport(valid, far, demo), null);
  assert.equal(rules.validateReport({ ...valid, latitude: 0, longitude: 0 }, far, demo), null);
  assert.equal(rules.validateReport({ ...valid, latitude: -6.2, longitude: 106.8 }, far, demo), null);
  assert.equal(rules.validateReport(valid, { stop: NEAR, vehicle: { latitude: 0, longitude: 0 } }, demo), null);
  assert.equal(rules.validateReport(valid, far).code, "too_far_bus");
});

test("demo mode still needs a known type, stop or bus, and length limits", () => {
  const demo = { demo: true };
  assert.equal(rules.validateReport({ ...valid, report_type: "X" }, refsNear, demo).code, "invalid_type");
  assert.equal(rules.validateReport({ ...valid, vehicle: "" }, refsNear, demo).code, "vehicle_required");
  assert.equal(rules.validateReport(valid, { stop: NEAR, vehicle: null }, demo).code, "vehicle_not_found");
  const queue = { ...valid, report_type: "QUEUE", vehicle: "", stop: "stop1" };
  assert.equal(rules.validateReport(queue, { stop: null, vehicle: NEAR }, demo).code, "stop_not_found");
  assert.equal(rules.validateReport({ ...valid, note: "x".repeat(281) }, refsNear, demo).code, "note_too_long");
});
