import { bearingDeg } from '../geo';
import { filterCorridors, filterReports, filterStops, hasStopQuery, matchesQuery, searchKey } from '../search';
import { Corridor, CrowdReport } from '../../types/transit';
import { stop, vehicle } from './fixtures';

const k5: Corridor = {
  id: 'k5',
  code: 'K5',
  name: 'Metro Jabar Trans K5: Leuwipanjang – Dago',
  origin: 'Leuwipanjang',
  destination: 'Dago',
  fare: 4900,
  operating_hours: '05:00 - 21:00 WIB',
  student_friendly: false,
};
const fd1: Corridor = { ...k5, id: 'fd1', code: 'FD-1', name: 'Feeder FD-1', origin: 'Cibiru', destination: 'Gedebage' };

function base(): CrowdReport {
  return { id: 'x', vehicle: '', stop: '', reporter_name: '', report_type: 'QUEUE', reported_status: 'RED', note: '', created: '2026-12-08 08:00:00.000Z' };
}

describe('search', () => {
  it('treats "FD-1", "fd 1" and "Fd1" as the same text', () => {
    expect(searchKey('FD-1')).toBe('fd1');
    expect(searchKey('fd 1')).toBe('fd1');
    expect(searchKey('Café')).toBe('cafe');
  });

  it('needs every word of the query, in any field', () => {
    expect(matchesQuery(['K5', 'Dago'], 'dago k5')).toBe(true);
    expect(matchesQuery(['K5', 'Dago'], 'dago k2')).toBe(false);
    expect(matchesQuery(['K5'], '   ')).toBe(true);
  });

  it('finds a corridor by code, terminal or name', () => {
    expect(filterCorridors([k5, fd1], 'fd1').map((k) => k.id)).toEqual(['fd1']);
    expect(filterCorridors([k5, fd1], 'dago').map((k) => k.id)).toEqual(['k5']);
    expect(filterCorridors([k5, fd1], '')).toHaveLength(2);
  });

  it('ignores "halte" so stops without it in the name still match', () => {
    const stops = [stop({ id: 's1', name: 'Alun-Alun Bandung' }), stop({ id: 's2', name: 'Halte Dago', toward: 'Kota Baru' })];
    expect(filterStops(stops, 'halte').map((s) => s.id)).toEqual(['s1', 's2']);
    expect(filterStops(stops, 'halte alun').map((s) => s.id)).toEqual(['s1']);
    expect(hasStopQuery('Halte ')).toBe(false);
    expect(hasStopQuery('halte dago')).toBe(true);
  });

  it('finds a stop by its landmark', () => {
    const stops = [stop({ id: 's1', name: 'Halte Dago', nearby_landmark: 'ITB' }), stop({ id: 's2', name: 'Halte Cibiru' })];
    expect(filterStops(stops, 'itb').map((s) => s.id)).toEqual(['s1']);
  });

  it('finds a report by plate, stop, corridor or note', () => {
    const base: CrowdReport = {
      id: 'r1',
      vehicle: 'v1',
      stop: 's1',
      reporter_name: 'Rina',
      report_type: 'FULL',
      reported_status: 'RED',
      note: 'Pintu belakang macet',
      created: '2026-12-08 08:00:00.000Z',
      expand: { vehicle: vehicle({ id: 'v1', plate_number: 'D 7012 AB', corridor: 'k5' }), stop: stop({ id: 's1', name: 'Halte Dago' }) },
    };
    const other: CrowdReport = { ...base, id: 'r2', note: '', expand: {} };
    const byId = new Map([[k5.id, k5]]);
    const ids = (q: string) => filterReports([base, other], q, byId).map((r) => r.id);
    expect(ids('d7012')).toEqual(['r1']);
    expect(ids('halte dago')).toEqual(['r1']);
    expect(ids('k5')).toEqual(['r1']);
    expect(ids('pintu')).toEqual(['r1']);
    expect(ids('')).toEqual(['r1', 'r2']);
  });

  it('reads "halte" as "reported at a stop", whatever the stop is called', () => {
    const atStop = { ...base(), id: 'a', stop: 's1', note: '', expand: { stop: stop({ id: 's1', name: 'Alun-Alun Bandung' }) } };
    const onRoad = { ...base(), id: 'b', stop: '', note: '', expand: {} };
    const ids = (q: string) => filterReports([atStop, onRoad], q, new Map(), (r) => (r.id === 'b' ? 'Gedung Merdeka' : undefined)).map((r) => r.id);
    expect(ids('halte')).toEqual(['a']);
    expect(ids('halte alun')).toEqual(['a']);
    expect(ids('merdeka')).toEqual(['b']);
  });
});

describe('bearingDeg', () => {
  const at = { latitude: -6.9, longitude: 107.6 };
  it('points north, east, south and west', () => {
    expect(bearingDeg(at, { latitude: -6.89, longitude: 107.6 })).toBeCloseTo(0, 0);
    expect(bearingDeg(at, { latitude: -6.9, longitude: 107.61 })).toBeCloseTo(90, 0);
    expect(bearingDeg(at, { latitude: -6.91, longitude: 107.6 })).toBeCloseTo(180, 0);
    expect(bearingDeg(at, { latitude: -6.9, longitude: 107.59 })).toBeCloseTo(270, 0);
  });
});
