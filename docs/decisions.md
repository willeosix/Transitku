# Backend decisions

Newest first. Each entry: date, decision, reason, follow-up. Decisions about the mobile app are in `mobile/docs/decisions.md`.

## 2026-12-10: Demo login may skip the report distance rules

- **Context:** a live demo of crowd reports needs a presenter who is not standing at the stop or next to the bus.
- **Decision:** logins listed in `REPORT_DISTANCE_EXEMPT_EMAILS` (transit-service environment, comma-separated, case ignored) skip the 150 m QUEUE and 500 m FULL limits, and their far FULL reports keep `trust_score` 90. Every other rule stays: GPS inside the service area, an existing stop or bus with a known position, length limits, `location_mocked` scoring 30. The variable is empty by default, which exempts nobody.
- **How the server knows the login:** users live in account-service and reports in transit-service, which cannot read account-service tokens. A hook in account-service (`pocketbase/account_hooks/auth_email.pb.js`) adds `X-Auth-Email` to the auth-refresh response that the gateway already uses to check the token. The gateway (`auth_request_set`) sends that value on to transit-service and always overwrites a client's own `X-Auth-Email`.
- **App:** `REPORT_DISTANCE_EXEMPT_EMAILS` in `mobile/src/config/constants.ts` lists the demo login, so the form does not block it by distance or mark far FULL reports as list-only. When the server list is empty, the server rejects the report and the form shows its reason. The 100 m GPS accuracy check still applies.
- **Risk:** the demo password is public in `README.md`. While the server list contains it, anyone can report from anywhere in the service area and change live status. Keep the list empty outside demos. transit-service port 8093 is reachable without the gateway, so a request sent there directly can set its own `X-Auth-Email`; this matters only while the list is not empty.
- **Tested (local docker compose, 2026-12-10, not on the STB):** list with the demo login, demo QUEUE about 670 m from the stop 200 (score 90); list with another email, demo login sending that email in its own `X-Auth-Email` 400 `too_far_stop`; empty list 400 `too_far_stop`. Unit tests: 46 Node tests, 147 Jest tests pass.

## 2026-12-08: Tighter QUEUE distance, lower trust for distant FULL reports

- **Decision:** a QUEUE report must come from within 150 m of its stop (was 300 m). A FULL report is still rejected beyond 500 m from the bus, but from more than 300 m up to 500 m it is accepted with `trust_score` 50 (`TRUST_FULL_FAR`). Within 300 m it scores 90. A mocked location scores 30 at any distance.
- **Reason:** matches the app (`mobile/src/config/constants.ts`: `REPORT_QUEUE_MAX_M` 150, `REPORT_BUS_MAX_M` 500, `REPORT_BUS_TRUSTED_M` 300, `REPORT_MIN_TRUST` 60). The app lists every report, but only reports scoring 60 or more change the live status of a bus. The 500 m limit stays wide because the bus position lags and a rider may report after the bus pulled away.
- **Rescoring:** `backend/update_schema_and_seed.py` rescores older reports but does not know the distance to the bus, so it keeps a FULL report's score of 50 instead of raising it to 90.
- **Tested (local docker compose, 2026-12-08, not on the STB):** QUEUE 140 m 200 (score 90), 160 m 400; FULL 250 m 200 (score 90), 400 m 200 (score 50), 600 m 400, 400 m with `location_mocked` 200 (score 30); running `update_schema_and_seed.py` afterwards kept the score 50. Unit tests: 41 Node tests pass.

## 2026-12-08: Crowd reports need GPS near what they report on

- **Context:** a report could be sent from anywhere, or without GPS, about any bus or stop. The location is the only check the server can make.
- **Decision:** rules in `pocketbase/pb_hooks/report_rules.js`, enforced by `crowd_reports.pb.js` (400 with a message in Bahasa Indonesia):
  - every report needs `latitude` and `longitude` inside the service area;
  - `QUEUE` needs `stop`, and the reporter within 300 m of it (150 m since the entry above);
  - `FULL` needs `vehicle`, and the reporter within 500 m of its latest synced position;
  - `TRAFFIC` needs GPS only;
  - new optional field `location_mocked`: when the app says the phone reports a mock location, `trust_score` is 30 (`TRUST_MOCKED`) instead of 90.
- **Service area, not Kota Bandung:** `BANDUNG_BOUNDS` now covers every MJT stop plus about 1 km (lat -7.06 to -6.83, lng 107.45 to 107.79). The old box was Kota Bandung only, and K3 (Baleendah), K5 (Jatinangor) and K6 (Majalaya) run outside it, so riders there could not have reported at all. The same bounds are in `backend/update_schema_and_seed.py`, which rescores older reports.
- **Breaking for the app:** a report without GPS used to be accepted with score 75. It is now rejected, so the app must have the location permission before it offers the report form.
- **Limits:**
  - `location_mocked` comes from the client. It lowers the score for an honest app; a modified client can send `false`;
  - a bus position is up to about 15 s old, and only 4 buses per corridor are synced. A FULL report is accepted only for a synced bus within 500 m;
  - distances are straight lines.
- **Tested (local docker compose, 2026-12-08, not on the STB):** no GPS 400; Jakarta 400; Bandung 200 (score 90); Jatinangor 200; mocked 200 (score 30); QUEUE without stop 400, unknown stop 400, 1.1 km away 400, 110 m away 200; FULL without vehicle 400, 1.1 km away 400, 110 m from a freshly read bus position 200; multipart with photo and `location_mocked=true` 200; reading reports 200. Unit tests: 36 Node tests pass.

## 2026-12-08: One route line per direction

- **Context:** the MJT source has one route per direction for each corridor, each with its own line (`points`) and stops. `corridors.polyline` kept only one of them. Stops of the other direction were up to 1.3 km away from that line (K1: 7 of 9 stops more than 100 m away).
- **Decision:** `polyline` is the line of the route heading to the corridor's `destination`. New text field `polyline_return` is the line heading back to `origin`. Each stop belongs to the line whose terminal equals its `toward`.
- **Check:** after a local sync, all 393 stops are within 45 m of the line of their own direction (largest: K2, 45 m).
- **Deploy:** run `python3 backend/update_schema_and_seed.py`, then `python3 backend/sync_mjt_bandung.py`, so the field exists and is filled.

## 2026-12-08: Optional photo evidence for crowd reports

- **Context:** a crowd report ("bus penuh", "antrean", "macet") is only text and a GPS point. A photo lets other commuters judge the report themselves.
- **Decision:** `crowd_reports` gets an optional file field `photo`. A report without a photo stays valid, and existing reports are unchanged.
- **Upload:** `POST /api/v1/crowd-reports` as `multipart/form-data`, file field name `photo`, the other report fields as text fields in the same form. JSON without a photo still works. Login and the 2-per-minute limit apply as before.
- **Limits:**
  - one image per report, JPEG, PNG or WebP, max 2 MB;
  - PocketBase detects the type from the file content, so a text file renamed `.jpg` is rejected (400);
  - the gateway accepts requests up to 3 MB, and a bigger request gets 413 before it reaches PocketBase;
  - error messages are in Bahasa Indonesia, like the other report rules (`pocketbase/pb_hooks/report_rules.js`).
- **Reading:** `GET /api/v1/files/crowd_reports/{recordId}/{filename}`, with `?thumb=400x0` for a 400 px wide thumbnail. Same access as the other read routes (X-API-Key or Bearer). Only this collection is exposed, and the route is GET only. Responses carry PocketBase's cache header (`max-age=2592000`).
- **Not done yet:**
  - no moderation: anyone with an API key can see every photo, and admins remove bad reports in the PocketBase admin UI;
  - the backend stores the file as sent, including EXIF metadata (GPS position, phone model). The app should re-encode or compress the photo before upload, which also removes EXIF;
  - photos are stored on the STB disk with no size quota per user.
- **Deploy:** after `git pull` and `docker compose up -d --build`, run `python3 backend/update_schema_and_seed.py` once to add the field, then `git restore pocketbase/schema/transit_collections.json`.
- **Tested (local docker compose, 2026-12-08, not on the STB):**
  - report without photo: 200, `photo` is `""`;
  - report with an 800x600 PNG: 200, `photo` holds the file name;
  - 4 MB file: 413 with a JSON message;
  - 2.5 MB image: 400 "Ukuran foto maksimal 2 MB.";
  - text file renamed `.jpg`: 400 "Foto harus berupa gambar JPEG, PNG, atau WebP.";
  - photo without login: 401;
  - GET photo: 200 `image/png`; GET `?thumb=400x0`: 200, 400x300;
  - GET photo without key: 401; POST to the file URL: 403; another collection's file URL: 404;
  - `GET /crowd-reports` and `GET /vehicles`: 200;
  - unit tests: `node --test pocketbase/tests/report_rules.test.js` (15 pass).

## 2026-12-08: Stable codes for rejected crowd reports

- **Context:** a rejected report only carried an Indonesian `message`. The app supports Indonesian and English and should not show server text in the other language.
- **Decision:** `validateReport` and `photoRejection` in `pocketbase/pb_hooks/report_rules.js` return `{ code, message }`. The hook answers `400` with the same `message` and `data.reason = { code, message }`. `reason` is a PocketBase `ValidationError`, because PocketBase replaces plain objects in `data` with `validation_invalid_value`. The codes are listed in `docs/openapi.yaml`. Clients that read only `message` see no change.

## 2026-12-08: Buses off their route

- **Context:** some buses report GPS positions 1.5 to 2 km from both lines of their corridor (for example K5 D 7571 LA near Kebon Kalapa), most likely on the way to or from the depot, or on a detour. The worker still gave them a next stop and an ETA, so they appeared in stop arrivals.
- **Decision:** `telemetry_worker.py` compares each bus with the line of its own direction (`polyline` towards `destination`, `polyline_return` towards `origin`). More than `OFF_ROUTE_KM` 0.3 km away sets the new `vehicles.off_route` field to true and leaves `next_stop` and the ETA empty, so the arrivals endpoint skips the bus. An unknown direction or a corridor without a line never counts as off route. Rule in `transit_logic.is_off_route`, unit tested.
- **Deploy:** run `python3 backend/update_schema_and_seed.py` so the field exists, then restart `telemetry-worker`.
