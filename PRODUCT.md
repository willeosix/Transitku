# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users
Primary: routine commuters in Kota Bandung who ride Metro Jabar Trans buses (students, workers). They open the app before leaving home, office, or campus, and again while waiting at a shelter: one hand, outdoors, often in strong daylight or rain, often on slow or unstable mobile data. Their question is "is the next bus full, and when does it arrive?"

Secondary (later phase, via partner integrations): visitors reaching tourism spots (JejakBandung, Tourism theme) and students using learning content (LokaCerita, Education theme). Their needs are served as additions around the commuter core, not as a separate front door.

## Product Purpose
Reduce commuter uncertainty so people stay on public transport instead of switching to ride-hailing when a bus is late or packed. The DDD paper's survey of 38 active commuters found 92.1% rate occupancy information as crucial before departing, and 57.9% switch to ojek/taksi online when the awaited vehicle is late or arrives full.

Success: within a glance, the user knows where the next bus is, how full it is, when it arrives, and, when it is full, how long until the following one.

## Positioning
One place that joins live Metro Jabar Trans vehicle positions with a three-level crowding status (GREEN <50%, YELLOW 50–80%, RED >80%) plus a percentage, per-shelter ETA, headway to the next bus, and commuter crowd reports, and exposes the same data as an open API to partner groups.

## Operating Context
- Network: Metro Jabar Trans Bandung, 8 corridors (K1–K6, FD-1, FD-2), 202 official shelters, about 32 buses live. Shelters carry a zone tag (tourism, campus, general).
- Service area bounded to Kota Bandung (lat -6.97 to -6.84, lon 107.54 to 107.72). Users outside get a warning.
- Data refreshes every 15 seconds on the backend.
- Rituals: checking before leaving, waiting at a shelter, deciding whether to board a crowded bus or wait for the next one, reporting conditions on the spot.

## Capabilities and Constraints
- Existing features (redesign keeps all of them): nearest shelters by GPS; corridor list with filters (bus live, student-friendly; KRL and Angkot marked "coming soon"); live OSM map (Leaflet in WebView) with corridor polylines, shelters, buses colored by status; corridor detail with shelter sequence, live vehicles, next-bus recommendation with headway when the nearest is RED, departure reminder notification; crowd reports list and GPS-tagged report form (FULL / QUEUE / TRAFFIC; sending needs login); login, register, demo account, favorite corridors synced to server, logout.
- Data truth, must be shown honestly:
  - Vehicle GPS positions are live from Metro Jabar Trans.
  - load_factor, passenger count, crowding status, and headway are estimates computed by the backend from time of day, rain (Open-Meteo), and a per-vehicle offset, not measured by sensors. ETA is the distance from the bus to its next stop in its own direction (`next_stop`) over its GPS speed, along straight lines between stops, so it can be short on curved roads. Estimates carry a one-word label that opens a short explanation on tap.
  - Crowd reports: the server sets `trust_score` from GPS only and `is_verified` is always false, because nobody reviews reports. A report without GPS has no location; the backend never fills one in.
  - Sample crowd reports: the backend no longer creates any. Two old samples may remain on the live server ("Raka Komuter", "Nadia Mahasiswa"); the setup script marks them unverified and prefixes their note with "(Contoh)". There is no separate data flag for samples.
- Course requirements (II3140 PWAM): at least 4 screens with stack + tab navigation, login, form with validation, loading / error / empty states, partner API outages must not crash the app, Jest tests, release APK via EAS with branded icon and splash, https API.
- Languages: Bahasa Indonesia (default) and English. Themes: light and dark.
- Stack: Expo SDK 58, React Native 0.88, Expo Router, TypeScript. Backend owned by Christian; Nicholas may change it by agreement (since 2026-12-07). API changes are recorded in `docs/openapi.yaml` and `mobile/docs/decisions.md`.
- Undecided: partner content and its placement (waiting for partner API docs).

## Brand Commitments
- Name: TransitKu.
- Official Metro Jabar Trans corridor colors and codes (from the API) identify routes and stay as data, not decoration.

## Evidence on Hand
- DDD paper (Tugas 1) survey figures above.
- Live data via `https://aglio.stei.site/api/v1`; demo account in root README.md.
- No real testimonials, ratings, or ridership figures exist. Do not fabricate them.

## Product Principles
1. Answer "full or not, and when" in one glance; everything else is one tap away.
2. Honest data: always distinguish live, estimated, and sample information.
3. Works on bad signal and with permissions denied: cached last state, clear offline status, a path forward.
4. Routine commuters first; tourism and education content appears as context around a trip, never crowding the core task.
5. Never encode meaning by color alone; crowding always pairs color with a label and shape.

## Accessibility & Inclusion
Outdoor legibility in strong daylight: text contrast at least 4.5:1, UI boundaries 3:1. Color-blind-safe crowding status (icon + word + color). Must hold at 1.3× and 2× font scale, in both languages, in light and dark themes. Touch targets at least 48dp for one-handed use.
