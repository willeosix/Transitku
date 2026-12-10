import {
  REPORTER_NAME_MAX,
  REPORT_BUS_MAX_M,
  REPORT_BUS_TRUSTED_M,
  REPORT_DISTANCE_EXEMPT_EMAILS,
  REPORT_GPS_ACCURACY_MAX_M,
  REPORT_NOTE_MAX,
  REPORT_QUEUE_MAX_M,
} from '../config/constants';
import { CreateCrowdReportPayload, CrowdReport, ReportType } from '../types/transit';
import { distanceKm, isWithinBandung, LatLng } from './geo';

/**
 * Demo only: the login may report from any distance to the stop or bus. The server decides with its
 * own list (REPORT_DISTANCE_EXEMPT_EMAILS); when that list is empty, the server still rejects a far
 * report and the form shows the server's reason.
 */
export function isDistanceExempt(email: string | null | undefined): boolean {
  const normalized = (email ?? '').trim().toLowerCase();
  return normalized.length > 0 && REPORT_DISTANCE_EXEMPT_EMAILS.includes(normalized);
}

/** Why a report cannot be sent from where the user is. The server checks the same rules. */
export type ReportBlock =
  | { kind: 'noGps' }
  | { kind: 'outside' }
  | { kind: 'inaccurate'; meters: number }
  | { kind: 'tooFar'; target: 'stop' | 'bus'; meters: number; maxMeters: number };

/**
 * Every report needs the user's position inside Bandung. A queue report must come from near the
 * stop, a full-bus report from near the bus. A traffic report is about the user's own position.
 * `target` is the chosen stop (QUEUE) or bus (FULL); null when none is chosen yet.
 * `accuracyM` is the GPS accuracy radius; a rough fix cannot prove where the user is.
 * Unknown accuracy (null) is allowed, because some devices do not report it.
 * `skipDistance` is true for the demo login (isDistanceExempt): no distance limit to the stop or bus.
 */
export function reportBlock(
  type: ReportType,
  gps: LatLng | null,
  target: LatLng | null,
  accuracyM: number | null = null,
  skipDistance = false
): ReportBlock | null {
  if (!gps) return { kind: 'noGps' };
  if (!isWithinBandung(gps)) return { kind: 'outside' };
  if (accuracyM !== null && accuracyM > REPORT_GPS_ACCURACY_MAX_M) {
    return { kind: 'inaccurate', meters: Math.round(accuracyM) };
  }
  if (skipDistance || !target || type === 'TRAFFIC') return null;
  const maxMeters = type === 'QUEUE' ? REPORT_QUEUE_MAX_M : REPORT_BUS_MAX_M;
  const meters = Math.round(distanceKm(gps, target) * 1000);
  return meters > maxMeters ? { kind: 'tooFar', target: type === 'QUEUE' ? 'stop' : 'bus', meters, maxMeters } : null;
}

/**
 * True when a full-bus report is allowed but too far from the bus to change live status
 * (the server gives it a trust score below REPORT_MIN_TRUST). The form says so before sending.
 * Never true for the demo login, whose far reports keep the normal score.
 */
export function isListOnlyReport(
  type: ReportType,
  gps: LatLng | null,
  target: LatLng | null,
  skipDistance = false
): boolean {
  if (skipDistance || type !== 'FULL' || !gps || !target) return false;
  const meters = distanceKm(gps, target) * 1000;
  return meters > REPORT_BUS_TRUSTED_M && meters <= REPORT_BUS_MAX_M;
}

/** The server stores a report without GPS as latitude 0 and longitude 0. */
export function hasGps(report: Pick<CrowdReport, 'latitude' | 'longitude'>): boolean {
  const lat = report.latitude;
  const lng = report.longitude;
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return !(lat === 0 && lng === 0);
}

export type ReportField = 'report_type' | 'vehicle' | 'stop' | 'location' | 'note' | 'reporter_name';
export type ReportErrorCode = 'required' | 'too_long' | 'incomplete';
export type ReportErrors = Partial<Record<ReportField, ReportErrorCode>>;

const REPORT_TYPES: readonly ReportType[] = ['FULL', 'QUEUE', 'TRAFFIC'];

/**
 * The same rules the server checks (decisions.md 2026-12-07), so the form can show them inline:
 * type required, FULL needs a bus, latitude and longitude together or not at all, length limits.
 * QUEUE needs a stop: that is the app's own rule (decisions.md 2026-12-06, Decision 2).
 */
export function validateReport(payload: Partial<CreateCrowdReportPayload>): ReportErrors {
  const errors: ReportErrors = {};
  if (!payload.report_type || !REPORT_TYPES.includes(payload.report_type)) {
    errors.report_type = 'required';
  }
  if (payload.report_type === 'FULL' && !payload.vehicle) errors.vehicle = 'required';
  if (payload.report_type === 'QUEUE' && !payload.stop) errors.stop = 'required';
  const hasLat = typeof payload.latitude === 'number';
  const hasLng = typeof payload.longitude === 'number';
  if (hasLat !== hasLng) errors.location = 'incomplete';
  if ((payload.note ?? '').trim().length > REPORT_NOTE_MAX) errors.note = 'too_long';
  if ((payload.reporter_name ?? '').trim().length > REPORTER_NAME_MAX) errors.reporter_name = 'too_long';
  return errors;
}

export function isValidReport(payload: Partial<CreateCrowdReportPayload>): boolean {
  return Object.keys(validateReport(payload)).length === 0;
}

/** Body sent to the server. `trust_score` and `is_verified` are set by the server and never sent. */
export function buildReportBody(payload: CreateCrowdReportPayload): Record<string, string | number | boolean> {
  const body: Record<string, string | number | boolean> = {
    report_type: payload.report_type,
    reported_status: payload.reported_status,
    reporter_name: payload.reporter_name.trim(),
    note: payload.note.trim(),
  };
  if (payload.vehicle) body.vehicle = payload.vehicle;
  if (payload.stop) body.stop = payload.stop;
  if (typeof payload.latitude === 'number' && typeof payload.longitude === 'number') {
    body.latitude = payload.latitude;
    body.longitude = payload.longitude;
  }
  if (payload.location_mocked) body.location_mocked = true;
  return body;
}
