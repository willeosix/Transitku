import { REPORTER_NAME_MAX, REPORT_NOTE_MAX } from '../config/constants';
import { CreateCrowdReportPayload, CrowdReport, ReportType } from '../types/transit';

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
export function buildReportBody(payload: CreateCrowdReportPayload): Record<string, string | number> {
  const body: Record<string, string | number> = {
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
  return body;
}
