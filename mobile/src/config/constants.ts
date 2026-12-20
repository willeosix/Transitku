// Every tunable number of the app lives here. Change values here, not in screens.

/** Live data refresh interval for buses (the telemetry worker writes about every 15 s). */
export const LIVE_REFRESH_MS = 15_000;
/** Health check interval for the outage banner. */
export const HEALTH_REFRESH_MS = 60_000;
/** Bus positions older than this are shown as possibly out of date (backend uses 120 s too). */
export const STALE_DATA_SEC = 120;
/** HTTP timeout for API calls. */
export const API_TIMEOUT_MS = 15_000;

/** Page sizes. Stops: about 393 records for both directions, so 200 cut the list. */
export const STOPS_PAGE_SIZE = 500;
export const VEHICLES_PAGE_SIZE = 200;
export const CORRIDORS_PAGE_SIZE = 50;
export const REPORTS_PAGE_SIZE = 50;
/** Longest side of a report photo after resizing, in pixels. */
export const REPORT_PHOTO_MAX_PX = 1280;
/** JPEG quality of a report photo (0 to 1). Re-encoding also drops the EXIF data, GPS included. */
export const REPORT_PHOTO_QUALITY = 0.7;
/** PocketBase thumbnail size for report photos in lists (defined on the `photo` field). */
export const REPORT_PHOTO_THUMB = '400x0';

/** Stops with the same name within this distance count as one shelter on Beranda. */
export const STOP_CLUSTER_RADIUS_M = 150;
/** How many stops the "ganti halte" sheet offers. */
export const STOP_PICKER_COUNT = 8;
/** Most stops listed for a typed search in the stop picker. */
export const STOP_SEARCH_LIMIT = 20;
/** How many buses "Setelah itu" shows below the hero. */
export const NEXT_BUSES_COUNT = 2;

/** Crowding thresholds (load factor %), as in the project brief. */
export const CROWD_MEDIUM_FROM = 50;
export const CROWD_HIGH_FROM = 80;

/** Rider reports newer than this show on Beranda, Peta and Detail koridor (Moovit and Transit use 10 too). */
export const REPORT_FRESH_MIN = 10;
/**
 * Reports below this server trust score do not change live status (outside Bandung 55,
 * mocked location 30). Must match the scores in pocketbase/pb_hooks/report_rules.js.
 */
export const REPORT_MIN_TRUST = 60;
/** A queue report must come from within this distance of the stop (server rule too). */
export const REPORT_QUEUE_MAX_M = 150;
/**
 * A full-bus report must come from within this distance of the bus (server rule too). Wide on purpose:
 * the bus position lags the feed and a rider may report after the bus has pulled away.
 */
export const REPORT_BUS_MAX_M = 500;
/**
 * Full-bus reports from farther than this get a trust score below REPORT_MIN_TRUST on the server:
 * they are listed in Laporan but do not change live status.
 */
export const REPORT_BUS_TRUSTED_M = 300;
/** A position less accurate than this (GPS accuracy radius) cannot be used for a report. */
export const REPORT_GPS_ACCURACY_MAX_M = 100;
/**
 * Demo recordings only: EXPO_PUBLIC_REPORT_DEMO_MODE=on in mobile/.env.local. The form then skips every
 * location rule and says so. The server must run with REPORT_DEMO_MODE=on too, or it rejects far reports.
 * Expo inlines EXPO_PUBLIC_* at bundle time: restart `npx expo start -c` after changing it.
 */
export const REPORT_DEMO_MODE = (process.env.EXPO_PUBLIC_REPORT_DEMO_MODE ?? '').trim().toLowerCase() === 'on';

/** Crowd report limits, the same as the server rules (decisions.md 2026-12-07). */
export const REPORT_NOTE_MAX = 280;
export const REPORTER_NAME_MAX = 60;
/** Buses offered in the "Bus yang mana?" list. */
export const REPORT_BUS_CHOICES = 4;

/** Account rules. */
export const PASSWORD_MIN_LENGTH = 8;

/** Reminder: notify this many minutes before the estimated arrival. */
export const REMINDER_LEAD_MIN = 2;
/** Reminders are capped so a wrong estimate does not fire far in the future. */
export const REMINDER_MAX_SEC = 30 * 60;
export const REMINDER_MIN_SEC = 5;

/** Snackbar duration (undo, report sent). */
export const SNACKBAR_MS = 4_000;

/** Map. */
export const MAP_STOP_MARKER_LIMIT = 500;
export const MAP_FIT_MAX_ZOOM = 15;
/** From this zoom each bus gets its label and crowding badge; below it only the bus seen from above. */
export const MAP_DETAIL_ZOOM = 15;
/** From this zoom the stops appear as halte icons. Bandung stops sit close together, so only at street level. */
export const MAP_STOP_ZOOM = 16;
/**
 * A bus farther than this from the line of its own direction is off its route (depot trip, detour).
 * Same value as OFF_ROUTE_KM in backend/transit_logic.py.
 */
export const OFF_ROUTE_M = 300;
/** A bus off its line takes its direction from its last move, only when it moved at least this far (GPS noise). */
export const MAP_HEADING_MIN_M = 15;
/** Peta list sheet: open height, and the pulled-down height that keeps its title visible. */
export const MAP_SHEET_EXPANDED = 360;
export const MAP_SHEET_COLLAPSED = 80;
/** Sheet motion: snap duration, flick speed that decides the direction, and drag distance below which it is a tap. */
export const SHEET_ANIM_MS = 250;
export const SHEET_SNAP_VELOCITY = 0.5;
export const SHEET_TAP_SLOP = 4;
/** Pulling a modal sheet down this far (dp) closes it. */
export const SHEET_DISMISS_DISTANCE = 80;
/** Zoom when the map opens on the user's position (a few blocks around them). */
export const MAP_USER_ZOOM = 15;

/**
 * Metro Jabar Trans service area: every stop (Bandung Raya, out to Baleendah, Jatinangor and Majalaya)
 * plus about 1 km. Must match BANDUNG_BOUNDS in pocketbase/pb_hooks/report_rules.js, which accepts reports
 * from this area only.
 */
export const BANDUNG_BOUNDS = {
  minLat: -7.06,
  maxLat: -6.83,
  minLng: 107.45,
  maxLng: 107.79,
} as const;

export const BANDUNG_CENTER = {
  latitude: -6.9147,
  longitude: 107.6098,
} as const;

/** Storage keys. */
export const STORAGE_KEYS = {
  authToken: '@transitku/auth_token',
  authUser: '@transitku/auth_user',
  favoriteCorridors: '@transitku/favorite_corridors',
  language: '@transitku/language',
  theme: '@transitku/theme',
  myStopPrefix: '@transitku/my_stop/',
  reportDraft: '@transitku/report_draft',
} as const;

// Partner APIs (JejakBandung places, LokaCerita story points). Their data is small and changes rarely.
/** Timeout for partner calls: short, so a slow partner never holds up the app. */
export const PARTNER_TIMEOUT_MS = 4000;
/** Partner data is loaded once and reused for this long (reloaded when the app returns after it). */
export const PARTNER_CACHE_MS = 15 * 60 * 1000;
/** A JejakBandung place counts as "around this stop" within this walking-distance radius. */
export const PARTNER_STOP_RADIUS_M = 500;
/** A LokaCerita story point counts as "around this stop" within this radius. */
export const PARTNER_STORY_RADIUS_M = 400;
/** A place counts as "along the corridor" within this radius of any of its stops. */
export const PARTNER_CORRIDOR_RADIUS_M = 400;
/** Places listed around one stop (map stop sheet). */
export const PARTNER_NEARBY_MAX = 4;
/** Places listed around the user's stop on Beranda; the rest are one tap away on Peta. */
export const PARTNER_HOME_MAX = 3;
/** Verified visitor tips shown in the place sheet. */
export const PARTNER_TIPS_COUNT = 2;
/** Most partner places listed under the corridor results in the Peta search. */
export const PARTNER_SEARCH_MAX = 8;
/** Most destination chips on Detail koridor (best rated first). */
export const PARTNER_CORRIDOR_MAX = 12;
/** JejakBandung page size: about 25 places today, so one page holds them all. */
export const JB_PLACES_PAGE_SIZE = 100;
/** LokaCerita city filter. */
export const LC_CITY = 'bandung';
/** Walking pace for "n mnt jalan" (about 4.5 km/h). */
export const WALK_M_PER_MIN = 75;
