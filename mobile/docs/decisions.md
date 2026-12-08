# Decisions

Newest first. Each entry: date, decision, reason, follow-up.

## 2026-12-05: Scope covers MJT and TMB buses

- **Context:** the project brief only names Metro Jabar Trans (MJT), but the backend syncs two live bus sources: MJT (`sync_mjt_bandung.py`) and Trans Metro Bandung through BEMO Dishub (`sync_bemo_bandung.py`). Both are stored with `mode: "Bus Kota"`. Angkot and KRL exist only as seed rows (`ANG-05`, `KRL-BDR`) with no live data.
- **Decision:** the app covers MJT and TMB.
- **Consequence for the UI:** corridor codes can collide (MJT K2 and TMB K2), so a plate showing only "K2" is ambiguous. The operator must be visible wherever a corridor appears.
- **Follow-up:** plate design for operator + code (to be designed); confirm the real MJT `kor` values and colours when the API is back up.

## 2026-12-05: ETA to the user's stop is estimated in the app

- **Context:** the API only gives `Vehicle.eta_next_stop_min` (minutes to the vehicle's own next stop). There is no ETA to a specific stop, so the home screen cannot answer "when does the bus reach my stop?" from the data as it is.
- **Decision:** option A. The app estimates the ETA to the selected stop: place the vehicle on the corridor's stop sequence, sum the distance along the stops up to the user's stop, divide by an average bus speed kept in the constants file. The value is always shown with the "Perkiraan" tag.
- **Reason:** works without a backend change before the deadline; the logic is pure and unit-testable (phase 3).
- **Follow-up:** option B, a per-stop ETA computed in the backend (`telemetry_worker.py`), to be raised with Christian when the backend is next changed. When it exists, the app uses it and drops its own estimate.

## 2026-12-05: Home screen scope

- The home screen answers one question: which bus comes to the nearest stop, when, and how full.
- The "Armada aktif" list (all vehicles) moves from Beranda to the Peta tab. Moved, not removed.
- When location permission is denied, the screen says so and offers to enable it, instead of silently using the city centre.

## 2026-12-05: Platform, languages, themes, workflow

- Android only (APK via EAS), as the assignment asks.
- Bahasa Indonesia (default) and English.
- Light and dark themes (`userInterfaceStyle: automatic`).
- Feature branch per change, merged to `main` by PR.
- Design rules and tokens: `docs/design-system.md`.

## 2026-12-06: Peta tab drops KRL and Angkot

- **Context:** the "Koridor & Peta" tab has mode chips for KRL and Angkot that only show a "Segera" message. There is no data behind them, and the scope is MJT + TMB (2026-12-05).
- **Decision:** the redesigned Peta tab shows buses only. The KRL and Angkot chips and their "Segera" screens are removed.
- **Consequence:** the seed rows `KRL-BDR` and `ANG-05` are not shown anywhere in the app.

## 2026-12-06: Choosing a stop from the map (deviation from phase 1)

- **Context:** when location permission is denied, Beranda offers "Pilih halte di Peta". The current map only shows a popup per stop and cannot set the user's stop.
- **Decision:** the stop sheet on the Peta tab gets a "Jadikan halte saya" action that sets the stop Beranda uses. This is a small new feature in phase 1, logged here as a deviation.
- **Open (proposal, not decided):** the chosen stop is stored per account (AsyncStorage) and survives restarts; it is cleared when the user taps "Gunakan lokasi saya" or when location is granted again.

## 2026-12-06: Bus sheet shows the next stop by name (needs backend field)

- **Context:** `eta_next_stop_min` is the distance from the bus to its nearest stop on the corridor, in any direction, plus `slot*4+1` minutes (`telemetry_worker.py:160`). It is not the ETA to the user's stop. The old design showed it as a large "4 mnt ke halte berikutnya", which read as the ETA to the user's stop. The vehicle record has no next-stop field.
- **Decision:** the Bus dipilih sheet shows direction ("Menuju <terminal>"), crowding with a "Perkiraan" tag, and a row "Halte berikutnya: <nama>, ± <n> mnt". The large ETA number is removed.
- **Dependency:** the row needs a backend field `next_stop`, derived from `stops.sequence` and the bus's direction of travel, and an ETA without the `slot*4` offset. Until both exist, the app hides the row and shows only direction and crowding. To ask Christian.
- **Reminder button:** "Ingatkan sebelum bus tiba" stays in the Bus dipilih design. It needs an ETA from this bus to the user's stop (per-stop ETA, same backend request). Until that exists, the app hides the button; the reminder on Detail koridor (based on headway) is unaffected.

## 2026-12-06: Laporan tab, honest labels and optional bus (deviations from phase 1)

- **Context:** the app computes `trust_score` itself from GPS only (in Bandung 90, no GPS 75, outside Bandung 55) and marks a report `is_verified` when the score is 80 or more (`CrowdReportModal.tsx:89`, `transitService.ts:115`). Nobody checks the reports. The screen calls them "Laporan tervalidasi". The form also requires a bus for every report type, while `crowd_reports.vehicle` is optional in the schema.
- **Decision 1:** the redesign drops "Terverifikasi" and the trust percentage. Only the exception is shown: a report without coordinates gets a dashed "Tanpa GPS" tag, because its place cannot be checked. Reports with GPS carry no tag (updated 2026-12-06 after review: "Lokasi di Bandung" on every row was noise). The list title becomes "Laporan terbaru".
- **Decision 2:** a bus is required only for "Bus penuh". "Antrean halte" asks for a stop (nearest stop preselected). "Macet" uses the GPS location only.
- **Decision 3:** the report form is a full screen, not a sheet (long form, keyboard, predictable back).
- **Decision 4 (added after review):** the list gets filter chips Semua / Bus penuh / Antrean / Macet. New feature in phase 1. It filters on the existing `report_type` field on the client, so no API change is needed.
- **For Christian:** `crowd_reports.createRule` is empty (anyone can post without login) and the score is set by the client, so it can be spoofed. Scoring and verification belong on the server.

## 2026-12-07: Stops for both directions, next_stop and honest ETA (backend)

- **Context:** MJT publishes two routes per corridor, one per direction, each with its own shelters. `sync_mjt_bandung.py` kept only the longer route, so buses on the return trip had no stops. Every MJT bus reports `toward` (its terminal), which matched one route's `toward` in all 135 sampled buses. `eta_next_stop_min` was the distance to the nearest stop in any direction plus `slot*4+1` minutes. MJT's `prosen` (passenger %) is almost always 0 or empty.
- **Decision:** `stops` stores both directions with a new `toward` field (about 390 stops instead of 204). `vehicles` gets `toward` and an optional `next_stop` relation. The telemetry worker picks the next stop in the bus's own direction by matching the bus to the nearest stretch between consecutive stops; the ETA is the distance to that stop over the GPS speed, without the slot offset. Logic in `transit_logic.py` with unit tests. Crowding stays a model estimate and keeps the "Perkiraan" label in the app.
- **Consequence for the app:** the map shows stops on both sides of the road, and the nearest stop on Beranda can be the one for the other direction. Stop rows and sheets need the direction ("ke <toward>"). The "Halte berikutnya" row and the bus reminder (2026-12-06) can be shown once this is deployed. When `next_stop` is empty (end of route, unknown direction), `eta_next_stop_min` is 0, not empty, because PocketBase stores an empty number as 0: the app must check `next_stop` before showing an ETA, and must not sort those buses first.
- **Known limit:** the bus is matched to straight lines between stops, not to the road shape. On long or curved stretches (seen on K5 and K6, up to about 900 m off the straight line) the matched stop is not yet checked against the real road position, and the ETA uses straight-line distance, so it can be short. The route polyline (`corridors.polyline`) could replace the straight lines later.
- **Deploy (Christian):** collections already exist on the STB, so `import_schema.py` is not needed there. Run `update_schema_and_seed.py`, then `sync_mjt_bandung.py`, then restart the worker (see below).

## 2026-12-07: Telemetry worker runs as a docker compose service

- **Context:** the worker ran with `nohup` outside Docker. After an STB reboot, or a crash at start (PocketBase not ready, login failed), nothing restarted it. The API kept serving the last positions, so the app would show frozen buses with no visible error.
- **Decision:** new service `telemetry-worker` in `docker-compose.yml` (`worker/Dockerfile`, `python:3.15-alpine`, standard library only, non-root user), `restart: unless-stopped`, credentials passed from `.env` by compose, `TRANSIT_URL` pointing to `transit-service` on the compose network. `.dockerignore` keeps `.env`, `mobile/` and data out of the build context.
- **Tested locally (2026-12-07):** the worker syncs 32 buses every 15 s; with PocketBase stopped it crashed twice and was restarted by Docker, then recovered on its own when PocketBase came back. A host reboot was not tested; it relies on the Docker service starting at boot on the STB.
- **Deploy (Christian):** stop the old `nohup` worker first (`pkill -f telemetry_worker.py`), then `docker compose up -d --build`. `sync_mjt_bandung.py` stays a manual step.
- **Still open:** if the MJT source goes down, the worker keeps running but data freezes. The app should show the age of the data (record `updated`), as the Live tag design already does.

## 2026-12-07: Akun screen redesign (deviations from phase 1)

- **Context:** the current Akun screen shows the user ID and a preview of the JWT, a "Sesi aktif" badge, a red Logout button and a trash icon per favourite corridor. There is no language setting, although Bahasa Indonesia and English are both supported (decided 2026-12-05).
- **Decision 1:** the user ID and the JWT preview are removed from the UI. They are technical details, and a token on screen can leak through screenshots. Login is shown by the name, email and synced favourites. For the TST demo, the token can be shown through logs or an API client.
- **Decision 2:** a "Bahasa" row is added to Akun (new feature in phase 1). Default follows the system language; the row lets the user pick Indonesia or English.
- **Decision 3:** the demo-account button stays, as an outline button labelled "Isi akun demo", so graders can try the APK. It only fills the form; it does not sign in by itself.
- **Decision 4:** Logout is an outline "Keluar" button with red text and border (light #B3261E, dark #FF6B5E), set by Nicholas on 2026-12-07 so the exit action stands out; it replaces the neutral outline from the first draft. Removing a favourite uses the filled star, like Peta, with an undo snackbar instead of a trash icon.

## 2026-12-07: Sending a crowd report needs login, score set by the server (backend)

- **Context:** `crowd_reports.createRule` was empty and the gateway let any `Bearer <anything>` through, so anyone could post a report, and the app sent its own `trust_score` and `is_verified`. Behind Cloudflare Tunnel, nginx saw every request as coming from the tunnel container, so all users shared one 10 req/s rate limit.
- **Decision 1:** POST `/crowd-reports` needs a valid login token. The gateway checks it with `auth_request` against account-service (`users/auth-refresh`), because transit-service cannot read account-service tokens. An API key alone can still read reports, not send them. Other routes keep the old header-only check (MVP).
- **Decision 2:** a PocketBase hook (`pocketbase/pb_hooks/crowd_reports.pb.js`, rules in `report_rules.js`, Node tests in `pocketbase/tests/`) validates reports and sets `trust_score` on the server with the old app rule (GPS in Bandung 90, outside 55, no GPS 75). `is_verified` is always false, since nobody reviews reports. `report_type` is required, `FULL` needs a vehicle, latitude and longitude come together, note max 280 and name max 60 characters. Superuser requests (seed scripts) are not changed.
- **Decision 3:** at most 2 new reports per minute per client (429 with a JSON message). nginx takes the client IP from `CF-Connecting-IP`, trusted only from private addresses.
- **Consequence for the app:** the Laporan form must ask the user to log in before sending, and handle 401 (log in again), 429 (wait) and 400 (show the message). The app can stop sending `trust_score` and `is_verified`; the server ignores them. The reporter is not linked to the account yet: `reporter_name` is still free text.
- **Tested locally (2026-12-07):** no token and a fake token get 401; a valid token with `trust_score: 100, is_verified: true` from Jakarta is stored as 55 and false; FULL without a vehicle gets 400; the third report within a minute gets 429; reading with an API key still works.
- **Deploy (Christian):** `docker compose up -d transit-service` (loads the hooks) and `docker compose restart gateway`. Not tested behind the real Cloudflare Tunnel.

## 2026-12-07: Backend code grouped into backend/ and pocketbase/

- **Context:** the repo root held 16 files, mixing config, setup scripts, the worker, tests and two scripts no longer in the setup flow.
- **Decision:** Python code (worker, setup and sync scripts, ETA logic, tests) moves to `backend/`, with the worker Dockerfile as `backend/Dockerfile`. The PocketBase schema moves to `pocketbase/schema/`. The root keeps only `docker-compose.yml`, `openapi.yaml`, `README.md` and dotfiles. Commands run from the repo root as `python3 backend/<script>.py`; `.env` stays in the root.
- **Removed:** `sync_osm_bandung.py` (stops from OpenStreetMap, replaced by the official MJT shelters) and `seed_transitku.sh` (sample corridors, buses and reports, replaced by the MJT sync and the demo account). Both remain in git history.
- **Tested locally (2026-12-07):** unit tests, worker image build, and every setup script from the new paths against the running stack. A setup from empty volumes was not repeated after the move.

## 2026-12-07: Stable stop and vehicle ids, data age, health check (backend)

- **Context:** reviewing the API for JejakBandung and LokaCerita. `sync_mjt_bandung.py` deleted and recreated every stop and vehicle, so ids changed on each sync and any stored reference (partner data, `crowd_reports.stop` and `.vehicle`) broke. `vehicles` had no timestamp, so nobody could tell frozen positions. `/health` only answered from nginx. Also, the gateway mounted one file (`nginx.conf`); `docker compose up -d` did not recreate it after a config change, and a single-file mount keeps the old file after `git pull`.
- **Decision 1:** the sync updates stops in place, matched by corridor, direction (`toward`) and name (`backend/sync_plan.py`, unit tested), and vehicles by plate number. Only stops or vehicles that left the source are deleted; a kept vehicle pointing at a removed stop gets `next_stop` cleared first.
- **Decision 2:** `vehicles.updated` (autodate) records the worker's last write.
- **Decision 3:** `/api/v1/health` is served by a PocketBase route (`pocketbase/pb_hooks/health.pb.js`): `ok`, `stale` (no bus update for over 120 s), `no_data`, or 503 `down` when transit-service is unreachable. Response includes `vehicles_updated` and `data_age_sec`.
- **Decision 4:** the gateway mounts the `gateway/` folder, so compose recreates it on `up -d` and a pull is picked up.
- **Consequence for the app:** show data age from `vehicles.updated` (Live tag), and can use `/health` `status` for an outage banner.
- **Tested locally (2026-12-07):** two syncs keep all 393 stop ids and 32 vehicle ids; a stale stop referenced by a vehicle and a stale vehicle are removed; health gives `ok`, `stale` after stopping the worker for 130 s, 503 `down` with transit-service stopped, and `ok` again after restart; `up -d` recreated the gateway on its own.
- **First deploy:** stops created by the old sync have no `toward`, so the first sync after this change still recreates them once. Ids are stable from then on.

## 2026-12-07: Nearby stops and arrivals per stop in the backend

- **Context:** partners (JejakBandung: tourist places with coordinates) and the app both need "which stop is near this point" and "when does the next bus reach this stop". The API only had the full stop list and each bus's ETA to its own next stop, so every client had to compute both.
- **Decision:** two read endpoints served by a PocketBase route (`pocketbase/pb_hooks/stops.pb.js`, rules in `stop_rules.js` with Node tests), same access as other data (X-API-Key or Bearer):
  - `GET /api/v1/stops/nearby?lat&lng&radius&limit`: stops within radius (default 500 m, max 3000), nearest first, with `distance_m`, corridor and `toward`.
  - `GET /api/v1/stops/{id}/arrivals`: buses of the same corridor and direction that have not passed the stop, with `eta_min` = the bus's ETA to its next stop plus straight-line distance along the stops at 20 km/h, `stops_away`, crowding and `vehicle_updated`. Marked `estimate: true`.
- **This replaces the app-side estimate** from 2026-12-05 (option A). The app should call `arrivals` instead of computing its own ETA to the user's stop; the "Perkiraan" label stays.
- **Known limits:** no dwell time at stops and straight lines between stops, so `eta_min` can be short; only the 4 synced buses per corridor are counted, so an empty list means "no synced bus coming", not "no bus".
- **Tested locally (2026-12-07):** nearby from Gedung Sate returns Museum Pos Indonesia (119 m), Lapangan Gasibu A and B (two directions); arrivals at a bus's next stop gives that bus's own ETA, and a stop 5 further gives a later ETA; 400 for missing lat/lng, 401 without key, 404 for an unknown stop; the `/stops` list still works.

## 2026-12-07: Phase 1 redesign implemented (deviations and open points)

- **Context:** the redesigned Beranda, Peta, Detail koridor, Laporan, form Kirim laporan and Akun are now built on branch `feat/mobile-redesign`, against the backend on `main` (no `/stops/nearby` or `/stops/{id}/arrivals`; those are on `feat/stop-endpoints`, not merged).
- **Deviations to review:**
  - **Reminder in the Peta bus sheet** shows when the bus is in the arrivals list of the user's stop, with the server `eta_min`. This goes beyond 2026-12-06 ("no reminder from the bus sheet").
  - **"Bus padat" advice on Detail koridor** uses `headway_min` (model estimate, labelled "Perkiraan"), because the user's stop is not known on that screen.
  - **QUEUE needs a stop** is an app rule, not a server rule, so a queue report always says where the queue is.
  - **Shelter on Beranda:** stops with the same name within `STOP_CLUSTER_RADIUS_M` 150 m count as one shelter, keeping per corridor the record on the user's side of the road.
  - **Sample reports** are detected by a note starting with "(Contoh)" and tagged "Contoh"; there is no data field for it.
  - **"Ramah pelajar" filter** on Peta uses `student_friendly`, a backend guess, not operator data.
  - **Location:** Android shows the "Location Accuracy" dialog once per app run; after the user declines, the app asks the GPS directly, then falls back to the last known position. When no position comes back, Beranda shows "Lokasimu belum ditemukan" (retry or pick a stop on the Peta), not the permission screen.
  - **Peta opens on the user's position** (zoom 15) when it is inside Bandung, instead of fitting the whole network, so bus markers do not pile up.
- **Data notes for the backend:** `plate_number` of some buses contains the wheelchair symbol (U+267F), shown as an emoji in the app; the 429 limit is nginx `2r/m burst=2`, so four reports spread over a minute pass and only fast repeats get 429.
- **Tested on the Android emulator (2026-12-07), Expo Go, local backend through `adb reverse`:** nearest stop and direction on Beranda; live and stale data age (worker stopped for 3 min, banner shown, recovers after restart); Peta bus and stop sheets, "Jadikan halte saya"; Detail koridor stops per direction, buses without ETA number, next-stop rows; report gate without login, sign-in returns to the form, sent report highlighted on Laporan, 429 message with the draft kept; Bahasa Indonesia and English; light and dark. `npm test`: 55 tests pass. **Not yet tested:** real phone, 1.3x and 2x font scale, rotation and process death, notifications (Expo Go limits them), 401 after token expiry.

## 2026-12-07: App uses the server arrivals; nearest stop stays in the app

- **Context:** `feat/stop-endpoints` is merged into `main` (PR #2), so `GET /stops/{id}/arrivals` and `GET /stops/nearby` exist.
- **Decision 1:** the ETA to the user's stop now comes from `/stops/{id}/arrivals`, one request per stop of the shelter, on every live refresh (15 s). `MyShelterProvider` (`src/hooks/useMyShelter.tsx`) fetches once and shares the result with Beranda, the Peta bus sheet and the report form. The app-side estimate (option A, `AVG_BUS_SPEED_KMH`, `DWELL_MIN_PER_STOP`) is removed. Server items are joined with the live bus list by `vehicle_id`; a bus in two stops of the shelter keeps its soonest arrival (`mergeArrivals`, unit tested).
- **States:** Beranda shows the skeleton until the first answer for a shelter, the live error or offline state when every request fails, and keeps the last list when a later refresh fails. An empty list shows "Belum ada bus terpantau yang menuju halte ini", not "tidak ada bus".
- **Decision 2 (deviation from the backend note):** the nearest stop is still computed in the app from the stop list the app already loads for the Peta. It works offline and on slow data without an extra request per position change, and gives the same result (straight-line distance). `/stops/nearby` stays available if the stop list is ever dropped from the app.
- **Tested on the Android emulator (2026-12-07), local backend at `ab2a58d`:** Beranda at Alun-Alun Bandung shows 22 mnt, the same as `eta_min` from the API; the report form lists the same four K3 buses with 22 mnt. `npm test`: 53 tests pass. **Not yet tested:** the bus sheet reminder with server ETA, the arrivals error state, a real phone.

## 2026-12-07: Draggable Peta sheet, swipe-to-close sheets, theme setting

- **Context:** feedback from testing on a phone. The handle on the Peta list sheet looked draggable but did nothing; the "Ganti" buttons in the report form sat at the top of their rows; the queue levels repeated "Antrean" under the question "Seberapa panjang antreannya?".
- **Decision 1:** the Peta sheet has two positions, open (`MAP_SHEET_EXPANDED` 360) and pulled down (`MAP_SHEET_COLLAPSED` 80, title and bus count only). Drag the handle, flick, or tap it. Tapping a bus or stop opens it again. `src/ui/DraggableSheet.tsx`, PanResponder + Animated, no new library; 250 ms, instant with reduce motion. No visible label on the handle; it keeps a screen reader label only.
- **Decision 2:** modal sheets (`src/ui/Sheet.tsx`) close when the handle or title area is pulled down past `SHEET_DISMISS_DISTANCE` 80 dp or flicked, so every handle in the app does what it suggests.
- **Decision 3:** Akun > Pengaturan > Tema: Ikuti sistem (default), Terang, Gelap. Stored on the device (`@transitku/theme`), not per account, like the language. Native parts follow through `Appearance.setColorScheme`.
- **Copy:** queue levels are now "Pendek / Sedang / Panjang" ("Short / Medium / Long").
- **Tested on the Android emulator (2026-12-07):** sheet drag down, drag up, tap; bus sheet after selecting a bus; theme switch to Gelap while the phone is light, kept after reload; swipe down closes the Tema sheet; the close button still works; report form alignment and queue words. **Not yet tested:** iPhone (Expo Go iOS), reduce motion on.
