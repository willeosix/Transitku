export interface OperatingHours {
  /** Minutes after midnight. */
  open: number;
  close: number;
}

/** Parses "04:30 - 20:00 WIB" and "04:30 - 20.00 WIB" (the source mixes ":" and "."). */
export function parseOperatingHours(text?: string | null): OperatingHours | null {
  if (!text) return null;
  const match = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/.exec(text);
  if (!match) return null;
  const [h1, m1, h2, m2] = match.slice(1).map(Number);
  if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) return null;
  return { open: h1 * 60 + m1, close: h2 * 60 + m2 };
}

/** Whether `now` (local time of the device) is inside the hours. Unknown hours count as open. */
export function isWithinHours(hours: OperatingHours | null, now: Date): boolean {
  if (!hours) return true;
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (hours.close >= hours.open) return minutes >= hours.open && minutes <= hours.close;
  return minutes >= hours.open || minutes <= hours.close;
}

export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}
