import { REMINDER_LEAD_MIN, REMINDER_MAX_SEC, REMINDER_MIN_SEC } from '../config/constants';

/** Seconds until the reminder fires: a few minutes before the estimated arrival, within limits. */
export function reminderDelaySec(etaMinutes: number): number {
  const lead = Math.max(0, etaMinutes - REMINDER_LEAD_MIN) * 60;
  return Math.min(REMINDER_MAX_SEC, Math.max(REMINDER_MIN_SEC, Math.round(lead)));
}
