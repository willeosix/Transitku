// Run with: node --test pocketbase/tests/report_rules.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../pb_hooks/report_rules.js");

const valid = { report_type: "FULL", vehicle: "abc", latitude: -6.9147, longitude: 107.6098, note: "", reporter_name: "Raka" };

test("score is high for GPS inside Bandung", () => {
  assert.equal(rules.trustScore(-6.9147, 107.6098), rules.TRUST_IN_BANDUNG);
});

test("score is low for GPS outside Bandung", () => {
  assert.equal(rules.trustScore(-6.2, 106.8), rules.TRUST_OUTSIDE_BANDUNG);
});

test("missing GPS stored as 0,0 counts as no GPS", () => {
  assert.equal(rules.trustScore(0, 0), rules.TRUST_NO_GPS);
});

test("valid report passes", () => {
  assert.equal(rules.validateReport(valid), null);
});

test("report without GPS passes", () => {
  assert.equal(rules.validateReport({ ...valid, latitude: 0, longitude: 0 }), null);
});

test("unknown or empty report_type is rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, report_type: "" }), null);
  assert.notEqual(rules.validateReport({ ...valid, report_type: "FAKE" }), null);
});

test("FULL without a vehicle is rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, vehicle: "" }), null);
});

test("QUEUE and TRAFFIC without a vehicle pass", () => {
  assert.equal(rules.validateReport({ ...valid, report_type: "QUEUE", vehicle: "" }), null);
  assert.equal(rules.validateReport({ ...valid, report_type: "TRAFFIC", vehicle: "" }), null);
});

test("only one coordinate is rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, longitude: 0 }), null);
});

test("coordinates out of range are rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, latitude: -95 }), null);
});

test("note and reporter_name over the limit are rejected", () => {
  assert.notEqual(rules.validateReport({ ...valid, note: "x".repeat(rules.MAX_NOTE_LENGTH + 1) }), null);
  assert.notEqual(rules.validateReport({ ...valid, reporter_name: "x".repeat(rules.MAX_NAME_LENGTH + 1) }), null);
});

test("note at the limit passes", () => {
  assert.equal(rules.validateReport({ ...valid, note: "x".repeat(rules.MAX_NOTE_LENGTH) }), null);
});
