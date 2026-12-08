/** Locale-independent formatting helpers. Words come from the i18n layer. */

export function formatRupiah(amount: number, locale: string): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const grouped = safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, locale.startsWith('id') ? '.' : ',');
  return `Rp${grouped}`;
}

export type DistanceParts = { value: string; unit: 'm' | 'km' };

export function distanceParts(km: number, locale: string): DistanceParts | null {
  if (!Number.isFinite(km) || km < 0) return null;
  if (km < 1) return { value: String(Math.round(km * 1000)), unit: 'm' };
  const text = km.toFixed(1);
  return { value: locale.startsWith('id') ? text.replace('.', ',') : text, unit: 'km' };
}

export type AgeUnit = 'now' | 'sec' | 'min' | 'hour' | 'day';

/** Splits an age in seconds into the largest whole unit. Under 10 s counts as "now". */
export function ageParts(seconds: number): { unit: AgeUnit; value: number } {
  if (seconds < 10) return { unit: 'now', value: 0 };
  if (seconds < 60) return { unit: 'sec', value: Math.floor(seconds) };
  if (seconds < 3600) return { unit: 'min', value: Math.floor(seconds / 60) };
  if (seconds < 86400) return { unit: 'hour', value: Math.floor(seconds / 3600) };
  return { unit: 'day', value: Math.floor(seconds / 86400) };
}

/** Non-breaking hyphens so names like "Alun-Alun" never wrap at the hyphen. */
export function noBreakHyphens(text: string): string {
  return text.replace(/-/g, '\u2011');
}

export function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : '?';
}
