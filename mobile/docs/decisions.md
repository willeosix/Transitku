# Decisions

Newest first. Each entry: date, decision, reason, follow-up.

## 2026-12-18: Release APK for the lecturer, keys out of the source

- **Decision (Nicholas):** one release build only (`eas.json` profile `release`: APK, https gateway, `EXPO_PUBLIC_REPORT_DEMO_MODE=off`). The demo video is already recorded, so no demo build. `android.package` `site.stei.aglio.transitku`, `versionCode` 1.
- **Keys stay in the app (option C, chosen over a partner proxy off the STB):** the gateway key moved from `src/services/api.ts` to `EXPO_PUBLIC_API_KEY`. All three `EXPO_PUBLIC_*` keys come from `mobile/.env.local` in development and from the EAS environment `production` (visibility sensitive) in release builds, never from the repo.
- **Known limit, stated in the report:** every `EXPO_PUBLIC_*` value is embedded in the APK and can be unpacked. The gateway key only identifies the app; writes are protected by JWT and the gateway rate limits. Moving partner keys behind a server proxy is the fix if the app goes public.
- **Repo:** the gateway keys were removed from the root `README.md` and `.env.example`; examples use `<API_KEY>`. `docker-compose.yml` defaults `REPORT_DEMO_MODE` to `off`.

## 2026-12-11: Report demo mode

- **Decision:** `EXPO_PUBLIC_REPORT_DEMO_MODE=on` (`REPORT_DEMO_MODE` in `src/config/constants.ts`) lets the report form skip every location rule, for the demo video. The form shows a note above the send button: demo mode, and the real limits (150 m to the stop, 500 m to the bus). The server needs `REPORT_DEMO_MODE=on` too; see `docs/decisions.md` (2026-12-11).
- **Honesty:** the location line says "Lokasi tidak terlampir" or "Lokasi di luar Bandung terlampir" instead of claiming a Bandung location.

## 2026-12-05: Scope covers MJT and TMB buses

- **Context:** the project brief only names Metro Jabar Trans (MJT), but the backend syncs two live bus sources: MJT (`sync_mjt_bandung.py`) and Trans Metro Bandung through BEMO Dishub (`sync_bemo_bandung.py`). Both are stored with `mode: "Bus Kota"`. Angkot and KRL exist only as seed rows (`ANG-05`, `KRL-BDR`) with no live data.
- **Decision:** the app covers MJT and TMB.
- **Consequence for the UI:** corridor codes can collide (MJT K2 and TMB K2), so a plate showing only "K2" is ambiguous. The operator must be visible wherever a corridor appears.
- **Follow-up:** plate design for operator + code (to be designed); confirm the real MJT `kor` values and colours when the API is back up.

## 2026-12-05: ETA to the user's stop is estimated in the app

- **Context:** the API only gives `Vehicle.eta_next_stop_min` (minutes to the vehicle's own next stop). There is no ETA to a specific stop, so the home screen cannot answer "when does the bus reach my stop?" from the data as it is.
- **Decision:** option A. The app estimates the ETA to the selected stop: place the vehicle on the corridor's stop sequence, sum the distance along the stops up to the user's stop, divide by an average bus speed kept in the constants file. The value is always shown with the "Perkiraan" tag.
- **Reason:** works without a backend change before the deadline; the logic is pure and unit-testable (phase 3).
- **Follow-up:** option B, a per-stop ETA computed in the backend (`telemetry_worker.py`), for a later backend change. When it exists, the app uses it and drops its own estimate.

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
- **Dependency:** the row needs a backend field `next_stop`, derived from `stops.sequence` and the bus's direction of travel, and an ETA without the `slot*4` offset. Until both exist, the app hides the row and shows only direction and crowding. Requested from the backend.
- **Reminder button:** "Ingatkan sebelum bus tiba" stays in the Bus dipilih design. It needs an ETA from this bus to the user's stop (per-stop ETA, same backend request). Until that exists, the app hides the button; the reminder on Detail koridor (based on headway) is unaffected.

## 2026-12-06: Laporan tab, honest labels and optional bus (deviations from phase 1)

- **Context:** the app computes `trust_score` itself from GPS only (in Bandung 90, no GPS 75, outside Bandung 55) and marks a report `is_verified` when the score is 80 or more (`CrowdReportModal.tsx:89`, `transitService.ts:115`). Nobody checks the reports. The screen calls them "Laporan tervalidasi". The form also requires a bus for every report type, while `crowd_reports.vehicle` is optional in the schema.
- **Decision 1:** the redesign drops "Terverifikasi" and the trust percentage. Only the exception is shown: a report without coordinates gets a dashed "Tanpa GPS" tag, because its place cannot be checked. Reports with GPS carry no tag (updated 2026-12-06 after review: "Lokasi di Bandung" on every row was noise). The list title becomes "Laporan terbaru".
- **Decision 2:** a bus is required only for "Bus penuh". "Antrean halte" asks for a stop (nearest stop preselected). "Macet" uses the GPS location only.
- **Decision 3:** the report form is a full screen, not a sheet (long form, keyboard, predictable back).
- **Decision 4 (added after review):** the list gets filter chips Semua / Bus penuh / Antrean / Macet. New feature in phase 1. It filters on the existing `report_type` field on the client, so no API change is needed.
- **Backend gap at the time:** `crowd_reports.createRule` is empty (anyone can post without login) and the score is set by the client, so it can be spoofed. Scoring and verification belong on the server.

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

## 2026-12-08: Rider reports on live cards, corridor search, stop sheet, report photo

- **Context:** feedback after phase 1. Reports were only a list; the Peta had no search; the "Ramah pelajar" filter had no stated criterion; the report form hid the focused field behind the keyboard on Android.
- **Decision 1, reports merged into live status ("Gabung"):** the app fetches the reports of the last `REPORT_FRESH_MIN` 15 minutes on every live refresh (`getRecentReports`). For a bus, the newest FULL report replaces the model level everywhere the level shows (Beranda, bus rows, Peta bus sheet, Detail koridor advice, map marker icons), with the note "Laporan pengguna, 3 mnt lalu, 2 laporan" and no percent, because the percent is the model value. Without a fresh report the model value shows as before. For a stop, the newest QUEUE report on the shelter shows as "Antrean panjang di halte ini" on Beranda and in the stop sheet. ETA keeps the "Perkiraan" tag. A report the user just sent shows at once (`addReport`), before the next refresh. Logic in `src/logic/liveReports.ts`, unit tested.
- **Copy change:** the Detail koridor advice no longer quotes the percent ("Bus terdekat padat. ..."), so it stays true when a rider report makes a bus full.
- **Decision 2, corridor search and focus on the Peta ("Fokus di peta"):** a search field above the corridor list matches code, name, origin and destination, ignoring case and punctuation ("fd1" finds "FD-1"). Tapping a corridor focuses the map: only its buses and stops, other lines faded, the map fits the route, and the sheet shows a summary with "Lihat detail". Back or the close button returns to all corridors. The sheet opens while typing.
- **Decision 3, "Ramah pelajar" removed:** every corridor costs Rp4.900 and `student_friendly` is a hardcoded set in `backend/sync_mjt_bandung.py` with no stated rule, so the filter could mislead. The field stays in the data; the app no longer uses it.
- **Decision 4, map markers:** bus markers show an arrow pointing from the bus to its `next_stop` (no arrow when `next_stop` is empty or closer than `MAP_HEADING_MIN_M` 15 m). On Detail koridor the marker shows the plate number instead of "MJT K5". Stops are dots below zoom `MAP_STOP_ICON_ZOOM` 16 and halte icons from 16 up (15 was too dense on the Peta). Tapping a stop opens a sheet with the buses coming (server arrivals for all same-name stops within 150 m), a fresh queue report, the corridors and "Jadikan halte saya". The stop sheet is on the Peta only; stops on the Detail koridor map are not tappable.
- **Decision 5, Laporan search:** one field searches the bus plate, stop name and landmark, corridor and note. There is no street data, so stop names stand in for places. It searches the loaded page (newest `REPORTS_PAGE_SIZE` 50), not the whole history. The stop picker in the report form also has a search field (name and landmark, nearest first, up to `STOP_SEARCH_LIMIT` 20).
- **Decision 6, keyboard on Android:** Android already resizes the window for the keyboard, so `KeyboardAvoidingView` now acts on iOS only (on Android it shrank the screen twice, leaving an empty band). The report form scrolls the focused field into view after the keyboard opens. Same change in Akun and in modal sheets.
- **Decision 7, optional report photo:** Kamera or Galeri in the form. The camera permission is asked when the user taps Kamera; when denied, the form says so and offers the gallery, plus "Buka pengaturan" when Android will not ask again. The photo is resized to `REPORT_PHOTO_MAX_PX` 1280 on the long side and re-encoded as JPEG at `REPORT_PHOTO_QUALITY` 0.7 (`expo-image-manipulator`), which writes no EXIF block, so the camera's GPS position is not uploaded. With a photo the report goes as multipart form data with the file field `photo` (backend branch `feat/report-photo`, max 2 MB, thumbnail `400x0`). The list shows the thumbnail through `GET /api/v1/files/crowd_reports/{id}/{file}?thumb=400x0`.
- **Open for the backend:** the gateway has no `/api/v1/files/...` route yet, so report photos upload but do not show in the list ("Foto tidak bisa dimuat"). nginx's default `client_max_body_size` is 1 MB, below the 2 MB field limit; a 413 shows "Foto terlalu besar untuk server". The app's photos were about 13 KB in the emulator test, so real phone photos are expected well under 1 MB, but that is not yet measured.
- **Data note:** `nearby_landmark` holds text like "Shelter Metro Jabar Trans K3", not a landmark, so the stop picker does not display it; it stays searchable.
- **Tested on the Android emulator (2026-12-08), Expo Go, local backend:** FULL report on the Beranda bus turns it "Padat" with the report note and changes the next-bus advice, also after the next server refresh; QUEUE report shows on Beranda; Peta search "fd1", focus, fit, summary sheet, Back clears focus; stop sheet with arrivals; halte icons at zoom 16; plate labels and arrows on Detail koridor; Laporan search "macet"; stop picker search with the keyboard open; note field visible above the keyboard; camera denied message, camera photo preview, multipart upload stored a 960x1280 JPEG of 13 KB with no EXIF. `npm test`: 69 tests pass. **Not yet tested:** real phone (camera photos with GPS EXIF, upload size), gallery pick, photo display (needs the gateway route), Bahasa Indonesia and dark mode for the new parts, 1.3x font scale, iOS keyboard behaviour.

## 2026-12-08: Directions on the map, reports tied to the reporter's position

- **Context:** testing found three problems. Searching "halte" hid stops without "Halte" in the name (Alun-Alun Bandung). Some stops float away from any route line. A traffic report could only be tied to a stop, and queue and traffic reports could be sent from anywhere.
- **Decision 1, search:** "halte", "shelter", "selter" and "stop" are ignored in stop search, and "koridor", "corridor", "rute", "route" in corridor search. A query of only those words shows the nearest stops.
- **Finding, route lines:** 69 of 393 stops are more than 100 m from their corridor line, up to 1.2 km, all of them in the direction back to `origin`. The source has one route per direction, but `backend/sync_mjt_bandung.py` keeps only the route with the most stops as `polyline`. The return trip often runs on other streets (one-way roads), so its line is missing.
- **Decision 2, directions:** the backend adds `polyline_return` (towards `origin`). The overview map draws both lines of every corridor. A focused corridor on the Peta, and the Detail koridor screen, show one direction at a time with a two-option picker named by terminal ("Ke Baleendah", "Ke Bandung Electronic Centre"), not a swap icon. The first direction is the one of the user's shelter on that corridor, else towards `destination`. The choice made on the Peta carries over to Detail koridor. Detail koridor filters the map, bus list, advice and stop list by direction. Until the backend sends `polyline_return`, the return direction shows its stops and buses without a line.
- **Decision 3, traffic reports use the reporter's position (like Waze):** the location is the phone's GPS, with the nearest stop only as a reference ("Dekat Alun-Alun Bandung"). No stop is sent. Picking a point on the map was rejected, because it would allow reporting from home.
- **Decision 4, position rules against fake reports:** every report needs GPS inside Bandung. A queue report must come from within `REPORT_QUEUE_MAX_M` 300 m of the stop, a full-bus report from within `REPORT_BUS_MAX_M` 500 m of the bus (a rider can only judge a bus that is close). The form lists the buses nearest to the user with their distance, and disables "Kirim laporan" with the reason ("Bus ini 753 m dari kamu. Lapor bus penuh hanya bisa saat bus dalam jarak 500 m."). The form takes a fresh position when it opens. The app sends `location_mocked: true` when Android reports a mock location app. The same rules must run on the server (`pocketbase/pb_hooks/report_rules.js`), because app checks can be bypassed.
- **Decision 5, one report still changes live status:** the "Gabung" rule stays (the newest fresh report decides), but only reports with server `trust_score` of at least `REPORT_MIN_TRUST` 60 count. That leaves out reports from outside Bandung (55) and with a mocked location (30). Requiring two agreeing reports was considered and left out for now: with few users it would hide most real reports.
- **Known limits:** GPS can still be faked on a rooted phone or without the mock flag, so the rules reduce fake reports but do not stop them. The rate limit is per IP in nginx, not per account: the transit service does not know the user, because the gateway checks the token against the account service.
- **Fix:** the report form said "Halte terdekat" for any stop when GPS was on. It now says "Halte terdekat" only for the nearest stop, else "264 m dari kamu".
- **Tested on the Android emulator (2026-12-08), before the backend change:** "halte" shows the nearest stops; K3 focus starts on the user's direction; switching direction swaps stops and buses; the direction carries over to Detail koridor; the full-bus list sorted by distance and the block message for a bus 753 m away; the traffic form shows "Di lokasimu sekarang, Dekat Alun-Alun Bandung"; the stop distance label. `npm test`: 78 tests pass. **Not yet tested:** return lines (need `polyline_return`), server rejections (need the backend rules), the queue block on screen (covered by unit tests only), a mocked location, a real phone.

## 2026-12-08: Report distances in two tiers, GPS accuracy, traffic-level icons

- **Context:** a rider who reports a full bus a minute after it left the stop, or a rider inside the bus whose position lags the feed, can be more than 300 m from the bus position. Blocking them is an error the user cannot fix. A wide limit makes fake reports easier, so distance now decides how much a report counts, not only whether it is sent.
- **Research (how similar apps show rider reports):** Google Maps shows one predicted crowding level built from rider feedback and history, worded as an estimate ("usually standing room only"). Transit shows agency sensor data and shares rider reports for 10 minutes. Moovit bases the level on reports of the last 10 minutes and lets nearby riders confirm them. Waze shows a report at once; "Not there" from others shortens its life. None waits for a second report before showing one.
- **Decision 1, two tiers for full-bus reports:** a report is accepted up to `REPORT_BUS_MAX_M` 500 m from the bus. Up to `REPORT_BUS_TRUSTED_M` 300 m it gets the normal trust score and changes live status. Between 300 and 500 m the server gives it a trust score below `REPORT_MIN_TRUST` 60, so it is listed in Laporan but does not change live status. The form says so before sending ("Bus lebih dari 300 m dari kamu. Laporan tetap terkirim dan tampil di Laporan, tapi tidak mengubah status bus.").
- **Decision 2, queue reports within 150 m:** `REPORT_QUEUE_MAX_M` goes from 300 to 150 m. A queue can only be judged by someone at the stop.
- **Decision 3, GPS accuracy:** a position with an accuracy radius above `REPORT_GPS_ACCURACY_MAX_M` 100 m blocks sending, with the reason and "Coba lagi". Unknown accuracy is allowed, because some devices do not report it. This is an app check only; the server does not receive the accuracy.
- **Decision 4, reports live 10 minutes:** `REPORT_FRESH_MIN` goes from 15 to 10 minutes, as in Moovit and Transit. Crowding changes quickly.
- **Decision 5, one label per bus with the source shown:** the live card keeps the "Gabung" display: a fresh trusted report sets the level, the percent is hidden, and "Laporan pengguna, 4 mnt lalu, 2 laporan" says where it comes from. One report is enough. Confirming or rejecting a report ("Masih penuh" / "Sudah tidak") is left for later.
- **Decision 6, traffic-level icons:** Lancar, Tersendat and Macet use new icons `lalin-lancar`, `lalin-tersendat` and `lalin-macet` (1, 2 or 3 cars, and the same level bar as `penumpang-*`), so the level does not depend on colour alone. Drawn in `design/src/v4b.py`, exported with `export_rn_icons.py`.
- **Backend change needed (`report_rules.js`):** QUEUE within 150 m of the stop; FULL rejected beyond 500 m, trust below 60 between 300 and 500 m.
- **Tested on the Android emulator (2026-12-08):** the 300 to 500 m note with a bus 320 m away; the three traffic icons in light and dark mode. `npm test`: 81 tests pass. **Not yet tested:** the accuracy block on screen (unit tests only), the server tiers (need the backend change), a real phone.

## 2026-12-08: Location checks use the MJT service area, not Kota Bandung (deviation)

- **Context:** the server (`pocketbase/pb_hooks/report_rules.js`, backend PR #4) accepts reports from the whole Metro Jabar Trans service area: every stop plus about 1 km (lat -7.06 to -6.83, lng 107.45 to 107.79). The app still used Kota Bandung (lat -6.97 to -6.84, lng 107.54 to 107.72). A rider in Baleendah, Jatinangor or Majalaya was blocked from reporting by the app although the server would accept the report, and Beranda showed "Di luar Kota Bandung" with no nearest stop, although MJT stops are there.
- **Decision:** `BANDUNG_BOUNDS` in `src/config/constants.ts` uses the server's area. Reports, the Beranda nearest stop and the map start position all follow it. Texts say "Bandung Raya" or "area layanan Metro Jabar Trans" instead of "Kota Bandung".
- **Deviation from the brief:** the brief (section 0, job 1) says nearest shelters "within Kota Bandung bounds". The app's scope is now the MJT service area, because the corridors run outside the city and the server already uses this area.

## 2026-12-08: Server errors shown in the user's language

- **Context:** the report form showed the server's own text for a rejected report, which is always Indonesian. Sign-up showed PocketBase's field messages, which are always English. In the other language the user got mixed-language screens.
- **Decision:** the server keeps its Indonesian message for other API clients and adds a stable code: a rejected report answers `400` with `data.reason.code` (`too_far_stop`, `too_far_bus`, `outside_area`, `gps_required`, `vehicle_no_position`, `photo_too_large` and others, listed in `pocketbase/pb_hooks/report_rules.js`). The app maps each code to its own text in the chosen language (`reportRejectReason` in `src/logic/errors.ts`). Sign-up reads the PocketBase field codes (`validation_not_unique`, `validation_required` and others) and marks the field with the app's own text (`signUpProblems`). An unknown code, or a server without codes, gets a general message in the chosen language, never the server's text.
- **Not changed:** data such as stop names, report notes and the "(Contoh)" prefix of sample reports is content, not interface text, and stays as stored.

## 2026-12-08: Simpler base map with OpenFreeMap vector tiles

- **Context:** the standard OpenStreetMap tiles show every building, place and street name, which competes with the corridor lines, stops and bus markers. Dark mode was an inverted copy of the light tiles.
- **Decision:** the Leaflet map keeps all overlays (lines, stops, buses, user dot) and gets a MapLibre GL base layer (`@maplibre/maplibre-gl-leaflet`) with OpenFreeMap styles: Positron in light mode, Dark in dark mode. The app fetches the style and removes layers before drawing: buildings, airports, road shields, minor rail, names of small roads and paths, and small places (neighbourhoods, hamlets). Main-road and district names stay. The layer list and filters live in `src/config/mapStyle.ts`.
- **Why OpenFreeMap:** no API key and no view limit, and the style can be trimmed layer by layer. CARTO Positron was the alternative: raster tiles that cannot be trimmed, and it now needs an API key that would ship in the APK.
- **Versions:** `maplibre-gl` 5.24.1, because 6.x ships only an ES module and the Leaflet plugin needs the global script.
- **Fallback:** without WebGL, or when MapLibre or the style cannot load, the map uses the OSM raster tiles as before (inverted in dark mode), so the map is never blank.
- **Risks:** OpenFreeMap's public instance has no service guarantee. The MapLibre script is about 1 MB (about 280 KB compressed) and needs WebGL, so a low-end phone may draw the map more slowly. Not yet tested on a real phone.

## 2026-12-09: Map detail by zoom level, buses seen from above

- **Context:** at city zoom the Peta was crowded: every stop was a dot and every bus a white pill with its label, crowding icon and arrow.
- **Decision:**
  - Buses are drawn as a bus seen from above (`bus-atas` in the design icon set), in the corridor colour, turned to the direction of travel: 20 px below `MAP_DETAIL_ZOOM` 15, 28 px from it. The touch area stays 44 px.
  - The direction comes from the segment of the bus's own route line closest to it (`headingOnLine`), so it follows bends. An off-route bus takes the direction of its last move of at least `MAP_HEADING_MIN_M` 15 m (`headingFromMove`); before it has moved it points north. This replaces the arrow towards the next stop.
  - From `MAP_DETAIL_ZOOM` 15 each bus gets its label (corridor or plate) with a crowding badge (passenger icon, no badge for an off-route bus). Below it the crowding is only in the bus sheet.
  - A selected bus shows its label as a small message box above the bus, with an arrow pointing at it, at every zoom.
  - Stops appear only from `MAP_STOP_ZOOM` 16, as 22 px halte icons with a 44 px touch area. A selected stop stays visible at any zoom. This replaces the dots below `MAP_STOP_ICON_ZOOM` 16; zoom 17 was tried and hid the stops for too long.
- **Reason:** the user asked for a calmer map. Zoom 15 for stops was tried again and was too dense in the city centre, as found on 2026-12-08. The crowding badge keeps job 2 (crowding visible on the map) once the user zooms in.
- **Tested on the Android emulator (2026-12-09), Expo Go, local backend, light mode:** city zoom, zoom 15 labels and badges, selected bus message box with the bus sheet, stops at zoom 16. `npm test`: 97 tests pass. **Not yet tested:** dark mode for the bus markers, real phone, 1.3x font scale.

## 2026-12-09: Partner integration with JejakBandung and LokaCerita

- **Source:** the integration handoff from the backend side (Christian, 2026-12-09). It replaces the integration direction in the TST paper, which was written before the partner APIs existed: in the paper TransitKu only publishes data to the partners; now TransitKu also reads theirs.
- **Option A, decided by Nicholas:** the app calls both partner APIs directly with `EXPO_PUBLIC_*` keys from `mobile/.env.local` (git-ignored). No change to the STB gateway. Accepted risk: the keys ship inside the APK and can be read from it. Option B (a read-only proxy in `gateway/nginx.conf` that adds the key) stays available if a partner asks for it.
- **Expo Web:** JejakBandung answers the CORS preflight with 401, so its calls fail in a browser. Android (Expo Go and the APK) is not affected; the web build is not a target.
- **Data layer:** `src/services/partnerService.ts` (own axios client, 4 s timeout, no TransitKu key or login token sent to partners), `src/context/PartnerDataContext.tsx` (loaded once, reloaded when the app returns after 15 minutes or after a failed load; separate from the 15 s bus polling), mappers and rules in `src/logic/partners.ts`, types in `src/types/partner.ts`. Tunable values in `src/config/constants.ts` (`PARTNER_*`, `WALK_M_PER_MIN`).
- **Nearest stop = MJT only:** "Lihat bus ke halte terdekat" and the search results point to Metro Jabar Trans stops (`mjtStops`), as in the handoff, although the app also shows TMB.
- **Same place in both partners is one spot:** a LokaCerita point within its own story radius of a JejakBandung place is attached to that place as `story` (`mergePartnerSpots`). Today this joins Gedung Merdeka (LokaCerita) and Museum Konferensi Asia Afrika (JejakBandung), 64 m apart with a 100 m radius; Titik Nol Kilometer (155 m away) stays separate. Deviation from the handoff: `PartnerSpot` has an extra optional `story` field.
- **Errors, deviation from the handoff:** the handoff says the fetch functions return `[]` on failure. They throw instead, and `fetchPartnerSpots` collects both with `Promise.allSettled` into a per-partner state (`off`, `ready`, `error`). Reason: the place sheet must show "Tips belum bisa dimuat" with "Coba lagi" (designed state), which needs to know the call failed. Screens still hide partner blocks when a partner is off or failing, and the core app never shows a partner error.
- **Corridor order:** spots along a corridor are sorted by rating, then by distance to the route, as in the handoff. LokaCerita points have no rating and come after rated places.
- **Not yet tested:** real partner responses through the app (both partner APIs were down when this was built: JejakBandung 530 and 1033, LokaCerita 502). Unit tests cover the mappers with recorded field shapes.

## 2026-12-09: Partner place sheet and "Sekitar halte ini" (PR 2)

- **Place sheet is a modal sheet:** `PartnerSpotSheet` uses the shared `Sheet` (scrim, closes on back, scrim tap or pull). The design shows it as a map sheet without a scrim. Reason: the same sheet opens from Beranda, the Peta stop sheet and (PR 4) the corridor screen, so one modal component serves all of them. The tab bar sits under the scrim while it is open.
- **"Lihat bus ke halte terdekat"** closes the sheet and opens Peta with the `stop` parameter: the map centres on that MJT stop and opens its stop sheet with the arrivals. Without stop data the action is left out.
- **"Lihat semua di Peta" on Beranda moves to PR 3**, because it opens the "Wisata & Cerita" layer, which PR 3 builds.
- **Photo:** shown with its credit line only; while it loads a skeleton block takes its place, and a photo that fails to load is replaced by the category tile beside the title.
- **Peta stop sheet:** "Sekitar halte ini" (at most 4 rows) comes after "Jadikan halte saya", so the stop's own job stays first.
- **Local partner mock:** `scripts/partner-mock.js` (`npm run mock:partners -- <mode>`) serves the places and story points recorded on 2026-12-09 from `scripts/partner-mock-data.json`, with modes ok, slow, error, empty, jb-down and lc-down. Its reviews are sample data written for UI testing, every reviewer name starts with "Contoh"; the real API had no reviews at the time. Development only, not bundled into the app.
- **Expo web start-up fix:** `ThemeContext` called `Appearance.setColorScheme`, which react-native-web does not have, so the web build stopped at start-up. It is now called only where it exists.
- **Not yet tested:** the screens on a phone (with the mock or the real APIs). On web the partner data loads from the mock, but TransitKu's own API is blocked by CORS there (the browser reports `Access-Control-Allow-Origin` sent twice, `*, *`), so no stop loads and the partner blocks cannot be reached on web.

## 2026-12-09: Place search and "Wisata & Cerita" layer on Peta (PR 3)

- **Search:** the Peta search finds corridors and partner places ("Cari koridor atau tempat"). Places show only once the user types, at most `PARTNER_SEARCH_MAX` (8), under "Tujuan wisata & sejarah" (renamed "Wisata & sejarah" in PR 5). Each row shows the source, the nearest MJT stop with walking time and the corridors of that halte (same-name stops within `STOP_CLUSTER_RADIUS_M`). Logic: `spotSearchResults` in `src/logic/partners.ts`.
- **Tapping a place result opens the place sheet first**, the same as on Beranda; its "Lihat bus ke halte terdekat" then opens the stop. Deviation from the design (which went straight to the stop), decided by Nicholas: consistent with Beranda at the cost of one more tap.
- **Layer:** chip "Wisata & Cerita" at the top right, off by default and not kept after the app closes. Hidden when no partner data is loaded. Pins are drawn at every zoom and never move the map fit. Shape tells the source (`pinShape`): round JejakBandung, square LokaCerita, pill for a merged place with both icons. A pin opens the place sheet; the selected pin gets a 2dp primary border.
- **"Lihat semua di Peta"** on Beranda shows when more spots are near the stop than the 3 rows, and opens Peta with the layer on (`layer=partners`).
- **Not yet tested:** on a phone (with the mock or the real APIs). The map is a WebView, which the web build does not render.

## 2026-12-09: Destinations on Detail koridor (PR 4)

- **"Tujuan di sepanjang koridor":** chips above the corridor map, partner spots within `PARTNER_CORRIDOR_RADIUS_M` of the stops in the shown direction, best rated first, at most `PARTNER_CORRIDOR_MAX` (12). A chip opens the place sheet. The chips follow the direction picker, so the list changes with the direction. Hidden while the corridor loads and when there are no spots.
- **Stop rows** show a pin icon and "n tempat" for stops with spots within the same radius.
- **All corridors, TMB included:** the chips list places along the route the user is looking at, so they are shown on TMB corridors too. The "MJT only" rule (2026-12-09) stays for the nearest-stop lookups.
- **Not yet tested:** on a phone (with the mock or the real APIs).

## 2026-12-09: UI revisions for partner sheets, search and estimates (PR 5)

- **"Perkiraan" is a round i button (deviation, decided by Nicholas):** the dashed "Perkiraan" tag next to arrival times is replaced by a 24 info icon in a 48 touch target, beside "n mnt lagi" on Beranda, on the bus sheet and on the stop-sheet arrivals heading. It opens the same explanation sheet. The screen reader label still says "Perkiraan, lihat penjelasan". Trade-off: a sighted user no longer reads the word "estimate" on screen; the honest-status rule now relies on the icon and its explanation.
- **Search filter on Peta:** "Semua | Koridor | Wisata & sejarah", shown only when partner places are loaded. Semua lists corridors and at most `PARTNER_SEARCH_MAX` places for the query. Koridor lists corridors only. Wisata & sejarah lists every place, best rated first (`byRating`), even with an empty query, and filters them as the user types. The filter resets when the app restarts.
- **Map sheet has three positions:** small (`MAP_SHEET_COLLAPSED`), open (`MAP_SHEET_EXPANDED`) and full screen (just below the status bar). Drag to the nearest position, a fast flick moves one step, a tap on the handle switches small and open. Focusing or typing in the search field moves the sheet to full screen, so the field stays above the keyboard. Back from full screen returns to open first. Screen readers adjust it with increment and decrement.
- **Partner sheets:** kind, area, source and category are plain icon + text lines, not pills, so they no longer read as buttons. Key facts (hours, time, cost; address and story radius for LokaCerita) sit in one card with one row per fact and 32 icons, so long values wrap. Sections "Tentang tempat ini", "Cocok untuk" and "Tips pengunjung" are split by dividers. The story card uses the 48 story drawing. Category tiles use the detailed 48 drawings (56 tile in the sheet header, 48 tile with a 40 drawing in rows) instead of the 24 glyphs.
- **New icons** (design file frames "Revisi / Ikon"): `fakta-jam-32`, `fakta-lama-32`, `fakta-biaya-32`, `fakta-alamat-32`, `fakta-radius-32`, `fakta-cocok-32`, `info`, and the existing `mitra` 48 drawings now exported to `svgData.ts`.
- **Not yet tested:** on a phone. Dragging, the keyboard with the full-screen sheet, and 1.3x font scale in the filter need a device check.
- **"Permata tersembunyi" badge (decided by Nicholas):** solid LED yellow (`led`) with plate navy text and a new diamond icon (`permata`), at the right end of the rating line in the place sheet. Not the soft yellow of the "Sedang" crowd chip, so it does not read as a crowd level. Search rows keep their small tag.

## 2026-12-09: LokaCerita v2, descriptions and fun facts (PR 6)

- **New LokaCerita fields** (handoff v2 from Christian): `descriptionId`, `descriptionEn`, `funFactId`, `funFactEn`, `funFactSourceUrl`, mapped in `spotFromLokaCerita` and carried into `story` when a point joins a place. A source link is kept only when it is http or https. 12 Bandung points, all with radius 250 m. On the day of the refresh all 12 had a fun fact; the handoff listed 3 without one, so a point without a fact still shows no empty box.
- **Merge rule changed, deviation from the handoff (decided by Nicholas):** the handoff capped merging at 80 m. Instead a LokaCerita point joins a JejakBandung place only when the names match (ignoring case, accents and punctuation; Indonesian or English name) and the place is inside the story radius. Places with different names stay separate even when close. Pairs are joined closest first, so the input order cannot pair the wrong two. With the data of 2026-12-09: 9 points join their place, among them Saung Angklung Udjo at 103 m, which the 80 m cap would have split into two pins. Aula Barat ITB, Gedung Merdeka and Titik Nol Kilometer stay separate. This replaces the radius-only rule of 2026-12-09 above, which joined Gedung Merdeka to Museum Konferensi Asia Afrika.
- **Place sheet:** a story point shows its description in the app language, then "Fakta sejarah", the story card and the address and radius facts. A joined place shows "Fakta sejarah" after the story card; its own JejakBandung description stays (LokaCerita's is used only when it has none). One block design for both, decided by Nicholas instead of the two titles in the handoff: title, fact text, "Dari LokaCerita", and "Lihat sumber di <host>" so the user sees which site opens. The link opens the phone browser; if it cannot, an alert says so.
- **No preview line in "Sekitar halte ini"** (handoff item D, optional): left out to keep the rows short.
- **Mock data:** `npm run mock:refresh` re-records `scripts/partner-mock-data.json` from the live APIs with the keys in `.env.local` (keys never printed) and lists which points join a place.
- **Not yet tested:** on a phone with the live APIs or the mock, in both languages and themes, and opening a source link.
