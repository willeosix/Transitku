/// <reference path="../pb_data/types.d.ts" />

// The gateway checks the login token of a new crowd report with auth-refresh here, then passes this
// header on to transit-service, which cannot read account-service tokens. transit-service uses the
// email for the demo exemption from the report distance rules (REPORT_DISTANCE_EXEMPT_EMAILS).
onRecordAuthRefreshRequest((e) => {
  // The record event wraps the HTTP request event, which holds the response.
  e.requestEvent.response.header().set("X-Auth-Email", e.record.email());
  return e.next();
}, "users");
