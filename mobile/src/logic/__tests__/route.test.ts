import { decodePolyline, distanceToLineM, headingFromMove, headingOnLine, markOffRoute, onRoute } from '../route';
import { Corridor } from '../../types/transit';
import { vehicle } from './fixtures';

/** Encodes points the way the MJT source does, so the tests use real line strings. */
function encode(points: [number, number][]): string {
  let out = '';
  let prev = [0, 0];
  for (const p of points) {
    for (let k = 0; k < 2; k++) {
      const value = Math.round(p[k] * 1e5) - Math.round(prev[k] * 1e5);
      let v = value < 0 ? ~(value << 1) : value << 1;
      while (v >= 0x20) {
        out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
        v >>= 5;
      }
      out += String.fromCharCode(v + 63);
    }
    prev = p;
  }
  return out;
}

// North-bound towards Alun-Alun along longitude 107.60; the return line runs 0.01 degree (about 1.1 km) east.
const k: Corridor = {
  id: 'K2',
  code: 'K2',
  name: 'K2',
  origin: 'Kota Baru',
  destination: 'Alun-Alun',
  fare: 4900,
  operating_hours: '',
  student_friendly: false,
  polyline: encode([[-6.95, 107.6], [-6.9, 107.6]]),
  polyline_return: encode([[-6.9, 107.61], [-6.95, 107.61]]),
};

describe('decodePolyline', () => {
  it('reads the encoded line format of the corridors', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      { latitude: 38.5, longitude: -120.2 },
      { latitude: 40.7, longitude: -120.95 },
      { latitude: 43.252, longitude: -126.453 },
    ]);
  });
});

describe('distanceToLineM', () => {
  it('measures to the nearest point of the line, not only its corners', () => {
    const line = decodePolyline(k.polyline!);
    expect(distanceToLineM({ latitude: -6.92, longitude: 107.6 }, line)).toBeLessThan(1);
    expect(distanceToLineM({ latitude: -6.92, longitude: 107.602 }, line)).toBeCloseTo(221, -1);
    expect(distanceToLineM({ latitude: -6.92, longitude: 107.6 }, [])).toBeNull();
  });
});

describe('markOffRoute', () => {
  it('marks a bus far from the line of its own direction and drops its next stop and ETA', () => {
    const [bus] = markOffRoute(
      [vehicle({ id: 'a', latitude: -6.92, longitude: 107.62, next_stop: 's3', eta_next_stop_min: 5 })],
      [k]
    );
    expect(bus).toMatchObject({ off_route: true, next_stop: '', eta_next_stop_min: 0 });
  });

  it('keeps a bus on its line, and uses the return line for the other direction', () => {
    const [onLine, returning] = markOffRoute(
      [
        vehicle({ id: 'a', latitude: -6.92, longitude: 107.601, next_stop: 's3' }),
        vehicle({ id: 'b', latitude: -6.92, longitude: 107.61, toward: 'Kota Baru' }),
      ],
      [k]
    );
    expect(onLine).toMatchObject({ off_route: false, next_stop: 's3' });
    expect(returning.off_route).toBe(false);
  });

  it('trusts the server flag, and never marks a bus whose line is unknown', () => {
    const [server, unknown] = markOffRoute(
      [
        vehicle({ id: 'a', latitude: -6.92, longitude: 107.6, off_route: true, next_stop: 's3' }),
        vehicle({ id: 'b', latitude: -6.92, longitude: 107.7, toward: 'Somewhere else' }),
      ],
      [k]
    );
    expect(server).toMatchObject({ off_route: true, next_stop: '' });
    expect(unknown.off_route).toBe(false);
  });
});

describe('onRoute', () => {
  it('counts only buses that serve their route now', () => {
    const buses = [vehicle({ id: 'a', off_route: false }), vehicle({ id: 'depot', off_route: true }), vehicle({ id: 'old' })];
    expect(onRoute(buses).map((v) => v.id)).toEqual(['a', 'old']);
  });
});

describe('headingOnLine', () => {
  // An L-shaped line: east along -6.9, then north along 107.62.
  const bend = [
    { latitude: -6.9, longitude: 107.6 },
    { latitude: -6.9, longitude: 107.62 },
    { latitude: -6.88, longitude: 107.62 },
  ];

  it('points along the segment the bus is on, so a bus before the bend heads east', () => {
    expect(headingOnLine({ latitude: -6.9001, longitude: 107.61 }, bend)).toBeCloseTo(90, 0);
  });

  it('follows the bend: a bus after it heads north', () => {
    expect(headingOnLine({ latitude: -6.89, longitude: 107.6201 }, bend)).toBeCloseTo(0, 0);
  });

  it('uses the last segment for a bus past the end of the line', () => {
    expect(headingOnLine({ latitude: -6.879, longitude: 107.62 }, bend)).toBeCloseTo(0, 0);
  });

  it('has no heading without two distinct points', () => {
    expect(headingOnLine({ latitude: -6.9, longitude: 107.6 }, [])).toBeNull();
    expect(headingOnLine({ latitude: -6.9, longitude: 107.6 }, [bend[0], bend[0]])).toBeNull();
  });
});

describe('headingFromMove', () => {
  it('gives the direction of a bus that moved far enough', () => {
    expect(headingFromMove({ latitude: -6.9, longitude: 107.6 }, { latitude: -6.9, longitude: 107.601 }, 15)).toBeCloseTo(90, 0);
  });

  it('ignores a move shorter than the minimum, which is GPS noise', () => {
    expect(headingFromMove({ latitude: -6.9, longitude: 107.6 }, { latitude: -6.90001, longitude: 107.6 }, 15)).toBeNull();
  });
});
