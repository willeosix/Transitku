import { Corridor } from '../types/transit';

export type Operator = 'MJT' | 'TMB';

/**
 * Operator shown on the corridor plate. The API has no operator field; the corridor name starts
 * with the operator's full name. The code always comes from `code`, never from the name.
 */
export function operatorOf(corridor: Pick<Corridor, 'name'> | undefined | null): Operator {
  const name = (corridor?.name ?? '').toLowerCase();
  if (name.startsWith('trans metro bandung') || name.startsWith('tmb')) return 'TMB';
  return 'MJT';
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  if (la === null || lb === null) return null;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Plate text colour with the better contrast against an official corridor colour. */
export function plateTextColor(fill: string, light = '#FFFFFF', dark = '#0A1430'): string {
  const onLight = contrastRatio(fill, light);
  const onDark = contrastRatio(fill, dark);
  if (onLight === null || onDark === null) return light;
  return onLight >= onDark ? light : dark;
}

export function isHexColor(value?: string | null): value is string {
  return Boolean(value && /^#[0-9a-f]{6}$/i.test(value.trim()));
}
