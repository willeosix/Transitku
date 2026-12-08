import { ageParts, distanceParts, formatRupiah, noBreakHyphens } from '../format';
import { isWithinBandung } from '../geo';
import { formatClock, isWithinHours, parseOperatingHours } from '../hours';
import { contrastRatio, operatorOf, plateTextColor } from '../plate';

describe('operating hours', () => {
  it('reads both "20:00" and "20.00" from the source', () => {
    expect(parseOperatingHours('04:30 - 20:00 WIB')).toEqual({ open: 270, close: 1200 });
    expect(parseOperatingHours('04:30 - 20.00 WIB')).toEqual({ open: 270, close: 1200 });
    expect(parseOperatingHours('')).toBeNull();
  });
  it('knows when no bus runs', () => {
    const hours = parseOperatingHours('06:00 - 13.00 WIB');
    expect(isWithinHours(hours, new Date(2026, 11, 7, 12, 59))).toBe(true);
    expect(isWithinHours(hours, new Date(2026, 11, 7, 13, 1))).toBe(false);
    expect(isWithinHours(null, new Date())).toBe(true);
    expect(formatClock(270)).toBe('04.30');
  });
});

describe('plate', () => {
  it('reads the operator from the corridor name', () => {
    expect(operatorOf({ name: 'Metro Jabar Trans K2: Kota Baru Parahyangan – Alun-Alun Kota Bandung' })).toBe('MJT');
    expect(operatorOf({ name: 'Trans Metro Bandung K1' })).toBe('TMB');
  });
  it('picks the plate text colour with the better contrast', () => {
    expect(plateTextColor('#2e3192')).toBe('#FFFFFF');
    expect(plateTextColor('#FFB21A')).toBe('#0A1430');
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21, 0);
  });
});

describe('format', () => {
  it('formats rupiah and distance in the user locale', () => {
    expect(formatRupiah(4900, 'id')).toBe('Rp4.900');
    expect(formatRupiah(4900, 'en')).toBe('Rp4,900');
    expect(distanceParts(0.096, 'id')).toEqual({ value: '96', unit: 'm' });
    expect(distanceParts(1.25, 'id')).toEqual({ value: '1,3', unit: 'km' });
  });
  it('rounds data age to the largest whole unit', () => {
    expect(ageParts(5).unit).toBe('now');
    expect(ageParts(12)).toEqual({ unit: 'sec', value: 12 });
    expect(ageParts(150)).toEqual({ unit: 'min', value: 2 });
  });
  it('keeps hyphenated stop names on one line', () => {
    expect(noBreakHyphens('Alun-Alun')).toBe('Alun\u2011Alun');
  });
  it('checks the Metro Jabar Trans service area, the same as the server', () => {
    expect(isWithinBandung({ latitude: -6.91, longitude: 107.61 })).toBe(true);
    // Jatinangor, Baleendah and Majalaya have MJT stops outside Kota Bandung.
    expect(isWithinBandung({ latitude: -6.93, longitude: 107.77 })).toBe(true);
    expect(isWithinBandung({ latitude: -7.0, longitude: 107.62 })).toBe(true);
    expect(isWithinBandung({ latitude: -7.04, longitude: 107.75 })).toBe(true);
    expect(isWithinBandung({ latitude: -6.2, longitude: 106.8 })).toBe(false);
  });
});

import { reminderDelaySec } from '../reminder';

describe('reminderDelaySec', () => {
  it('fires two minutes before the estimated arrival', () => {
    expect(reminderDelaySec(10)).toBe(480);
  });
  it('fires soon when the bus is almost there, and never beyond 30 minutes', () => {
    expect(reminderDelaySec(1)).toBe(5);
    expect(reminderDelaySec(90)).toBe(1800);
  });
});
