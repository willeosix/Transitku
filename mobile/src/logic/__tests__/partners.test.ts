import { PARTNER_CORRIDOR_RADIUS_M, PARTNER_STOP_RADIUS_M, PARTNER_STORY_RADIUS_M } from '../../config/constants';
import { en } from '../../i18n/en';
import { id, StringKey } from '../../i18n/id';
import { interpolate } from '../../i18n/interpolate';
import { PartnerSpot } from '../../types/partner';
import { Corridor } from '../../types/transit';
import {
  byRating,
  costRange,
  filterPartnerSpots,
  formatCostRange,
  formatRating,
  hasStory,
  mapAll,
  mergePartnerSpots,
  mjtStops,
  nearbySpotsForStop,
  nearestStopForSpot,
  pinShape,
  reviewFromJejakBandung,
  spotCountByStop,
  spotDisplayName,
  spotFromJejakBandung,
  spotFromLokaCerita,
  spotSearchResults,
  spotsAlongCorridor,
  walkMinutes,
} from '../partners';
import { stop } from './fixtures';

// 0.001 degree of latitude is about 111 m.
const BASE = { latitude: -6.9, longitude: 107.6 };
const north = (m: number) => ({ latitude: BASE.latitude + m / 111_195, longitude: BASE.longitude });

function place(id: string, m: number, extra: Partial<PartnerSpot> = {}): PartnerSpot {
  return { id, source: 'jejakbandung', nameId: id, nameEn: id, category: 'sejarah', ...north(m), ...extra };
}
function point(id: string, m: number, extra: Partial<PartnerSpot> = {}): PartnerSpot {
  return { id, source: 'lokacerita', nameId: id, nameEn: `${id} EN`, category: 'sejarah', geofenceRadiusM: 100, ...north(m), ...extra };
}
// The dictionaries directly: the i18n provider module needs native storage, which Jest does not have.
const tId = (key: StringKey, params?: Record<string, string | number>) => interpolate(id[key], params);
const tEn = (key: StringKey, params?: Record<string, string | number>) => interpolate(en[key], params);

describe('spotFromJejakBandung', () => {
  const raw = {
    id: 'ykpm6u3roysodt5',
    nama: 'Gedung Sate',
    tipe: 'aktivitas',
    kategori: 'sejarah',
    lat: -6.9025,
    lng: 107.6191,
    biaya_min: 0,
    biaya_max: 10000,
    foto: 'https://upload.wikimedia.org/a.jpg',
    foto_kredit: 'Rahmatdenas, CC BY-SA 4.0, via Wikimedia Commons',
    skor_rating: 4.39,
    hidden_gem: false,
  };
  it('maps the Indonesian fields onto the neutral shape and copies the name to English', () => {
    const spot = spotFromJejakBandung(raw)!;
    expect(spot).toMatchObject({ source: 'jejakbandung', nameId: 'Gedung Sate', nameEn: 'Gedung Sate', placeType: 'aktivitas', category: 'sejarah', costMax: 10000, ratingScore: 4.39 });
    expect(spot.photoCredit).toContain('Wikimedia Commons');
  });
  it('drops a place without a position and turns an unknown category into lainnya', () => {
    expect(spotFromJejakBandung({ ...raw, lat: null })).toBeNull();
    expect(spotFromJejakBandung({ ...raw, kategori: 'spa' })!.category).toBe('lainnya');
  });
  it('keeps no photo credit when there is no https photo', () => {
    const spot = spotFromJejakBandung({ ...raw, foto: 'http://example.com/a.jpg' })!;
    expect(spot.photoUrl).toBeUndefined();
    expect(spot.photoCredit).toBeUndefined();
  });
});

describe('spotFromLokaCerita', () => {
  it('maps the English category and keeps both names and the story radius', () => {
    const spot = spotFromLokaCerita({ id: 'aula-barat-itb', nameId: 'Aula Barat ITB', nameEn: 'ITB West Hall', category: 'history', latitude: -6.89, longitude: 107.61, radiusM: 150 })!;
    expect(spot).toMatchObject({ source: 'lokacerita', nameId: 'Aula Barat ITB', nameEn: 'ITB West Hall', category: 'sejarah', geofenceRadiusM: 150 });
  });
});

describe('mapAll', () => {
  it('skips items that are not objects or cannot be read, and returns [] for a non-list', () => {
    expect(mapAll([null, 'x', { id: 'a', nameId: 'A', latitude: 1, longitude: 2 }, { id: 'b' }], spotFromLokaCerita)).toHaveLength(1);
    expect(mapAll(undefined, spotFromLokaCerita)).toEqual([]);
  });
});

describe('reviewFromJejakBandung', () => {
  it('reads tips and marks only terverifikasi=true as verified', () => {
    expect(reviewFromJejakBandung({ id: 'r1', nama_pengulas: 'Rina', rating: 5, tips: 'Datang pagi', terverifikasi: true })).toMatchObject({ reviewerName: 'Rina', tips: 'Datang pagi', verified: true });
    expect(reviewFromJejakBandung({ id: 'r2', terverifikasi: 'true' })!.verified).toBe(false);
  });
});

describe('mergePartnerSpots', () => {
  it('attaches a story point inside its own radius to the place and does not list it again', () => {
    const merged = mergePartnerSpots([place('kaa', 0)], [point('merdeka', 64)]);
    expect(merged).toHaveLength(1);
    expect(merged[0].story).toMatchObject({ id: 'merdeka', nameEn: 'merdeka EN', radiusM: 100 });
    expect(hasStory(merged[0])).toBe(true);
  });
  it('keeps a story point outside its radius as its own spot', () => {
    const merged = mergePartnerSpots([place('kaa', 0)], [point('titik-nol', 155)]);
    expect(merged.map((s) => s.id)).toEqual(['kaa', 'titik-nol']);
    expect(merged[0].story).toBeUndefined();
  });
  it('gives each place at most one story point and does not change the input', () => {
    const places = [place('kaa', 0)];
    const merged = mergePartnerSpots(places, [point('a', 20), point('b', 30)]);
    expect(merged.map((s) => s.id)).toEqual(['kaa', 'b']);
    expect(places[0].story).toBeUndefined();
  });
});

describe('nearbySpotsForStop', () => {
  it('uses the place radius for JejakBandung and the story radius for LokaCerita, nearest first', () => {
    const spots = [place('far', PARTNER_STOP_RADIUS_M + 20), place('near', 300), point('story-in', PARTNER_STORY_RADIUS_M - 20), point('story-out', PARTNER_STORY_RADIUS_M + 20)];
    const result = nearbySpotsForStop(BASE, spots);
    expect(result.map((r) => r.spot.id)).toEqual(['near', 'story-in']);
    expect(result[0].distanceM).toBeCloseTo(300, -1);
  });
  it('stops at maxItems and gives walking minutes of at least 1', () => {
    const spots = [place('a', 10), place('b', 20), place('c', 30)];
    const result = nearbySpotsForStop(BASE, spots, 2);
    expect(result.map((r) => r.spot.id)).toEqual(['a', 'b']);
    expect(result[0].walkMin).toBe(1);
  });
  it('returns nothing when there are no spots (partner offline)', () => {
    expect(nearbySpotsForStop(BASE, [])).toEqual([]);
  });
});

describe('walkMinutes', () => {
  it('rounds at 75 m per minute with a minimum of 1', () => {
    expect(walkMinutes(0)).toBe(1);
    expect(walkMinutes(375)).toBe(5);
  });
});

describe('spotsAlongCorridor', () => {
  const route = [stop({ id: 's1', ...north(0) }), stop({ id: 's2', ...north(1000) })];
  it('lists each spot once, even when it is near several stops, best rated first', () => {
    const between = place('between', 300, { ratingScore: 3.9 });
    const top = place('top', 1100, { ratingScore: 4.6 });
    const result = spotsAlongCorridor(route, [between, top, place('off', 1000 + PARTNER_CORRIDOR_RADIUS_M + 50)]);
    expect(result.map((r) => r.spot.id)).toEqual(['top', 'between']);
  });
  it('puts spots without a rating after rated ones, nearest first', () => {
    const result = spotsAlongCorridor(route, [point('story-b', 300), point('story-a', 100), place('rated', 200, { ratingScore: 4 })]);
    expect(result.map((r) => r.spot.id)).toEqual(['rated', 'story-a', 'story-b']);
  });
  it('treats the same id from two sources as two spots', () => {
    const result = spotsAlongCorridor(route, [place('x', 10), point('x', 20)]);
    expect(result).toHaveLength(2);
  });
});

describe('spotCountByStop', () => {
  it('counts spots per stop and leaves out stops with none', () => {
    const route = [stop({ id: 's1', ...north(0) }), stop({ id: 's2', ...north(5000) })];
    const counts = spotCountByStop(route, [place('a', 100), point('b', 200)]);
    expect([...counts]).toEqual([['s1', 2]]);
  });
});

describe('mjtStops and nearestStopForSpot', () => {
  const corridor = (id: string, name: string, mode?: string): Corridor => ({
    id, code: id, name, mode, origin: '', destination: '', fare: 0, operating_hours: '', student_friendly: false,
  });
  const corridors = [corridor('k2', 'Metro Jabar Trans K2'), corridor('t1', 'Trans Metro Bandung Koridor 1'), corridor('a1', 'Angkot Caheum', 'angkot')];
  const stops = [
    stop({ id: 'mjt-far', corridor: 'k2', ...north(400) }),
    stop({ id: 'tmb-near', corridor: 't1', ...north(50) }),
    stop({ id: 'angkot-near', corridor: 'a1', ...north(20) }),
  ];
  it('keeps only Metro Jabar Trans stops', () => {
    expect(mjtStops(stops, corridors).map((s) => s.id)).toEqual(['mjt-far']);
  });
  it('finds the nearest MJT stop with its distance and walking time', () => {
    const result = nearestStopForSpot(BASE, mjtStops(stops, corridors))!;
    expect(result.stop.id).toBe('mjt-far');
    expect(result.distanceM).toBeCloseTo(400, -1);
    expect(result.walkMin).toBe(5);
  });
  it('returns null without stops', () => {
    expect(nearestStopForSpot(BASE, [])).toBeNull();
  });
});

describe('filterPartnerSpots', () => {
  const spots = mergePartnerSpots(
    [place('kaa', 0, { nameId: 'Museum Konferensi Asia Afrika', nameEn: 'Museum Konferensi Asia Afrika', area: 'Braga' }), place('sate', 5000, { nameId: 'Gedung Sate', nameEn: 'Gedung Sate' })],
    [point('merdeka', 64, { nameId: 'Gedung Merdeka', nameEn: 'Merdeka Building' }), point('itb', 9000, { nameId: 'Aula Barat ITB', nameEn: 'ITB West Hall' })]
  );
  it('finds places in either language, also by the merged story point names', () => {
    expect(filterPartnerSpots(spots, 'gedung').map((s) => s.id)).toEqual(['kaa', 'sate']);
    expect(filterPartnerSpots(spots, 'west hall').map((s) => s.id)).toEqual(['itb']);
    expect(filterPartnerSpots(spots, 'merdeka building').map((s) => s.id)).toEqual(['kaa']);
    expect(filterPartnerSpots(spots, 'braga').map((s) => s.id)).toEqual(['kaa']);
  });
  it('finds nothing for an empty query', () => {
    expect(filterPartnerSpots(spots, '  ')).toEqual([]);
  });
});

describe('spotDisplayName', () => {
  it('uses the English name in English and falls back to the Indonesian one', () => {
    const lc = point('itb', 0, { nameId: 'Aula Barat ITB', nameEn: 'ITB West Hall' });
    expect(spotDisplayName(lc, 'en')).toBe('ITB West Hall');
    expect(spotDisplayName(lc, 'id')).toBe('Aula Barat ITB');
    expect(spotDisplayName({ nameId: 'Gedung Sate', nameEn: '' }, 'en')).toBe('Gedung Sate');
  });
});

describe('costRange and formatCostRange', () => {
  it('says free when the maximum is 0', () => {
    expect(costRange(0, 0)).toEqual({ kind: 'free' });
    expect(formatCostRange(0, 0, 'id-ID', tId)).toBe('Gratis');
    expect(formatCostRange(0, 0, 'en-GB', tEn)).toBe('Free');
  });
  it('words a range from 0 as free up to the maximum', () => {
    expect(formatCostRange(0, 10000, 'id-ID', tId)).toBe('Gratis sampai Rp10.000');
    expect(formatCostRange(0, 10000, 'en-GB', tEn)).toBe('Free to Rp10,000');
  });
  it('gives one value when both ends match and a range otherwise', () => {
    expect(formatCostRange(20000, 20000, 'id-ID', tId)).toBe('Rp20.000');
    expect(formatCostRange(25000, 100000, 'id-ID', tId)).toBe('Rp25.000 sampai Rp100.000');
  });
  it('returns null when the place gives no cost', () => {
    expect(formatCostRange(undefined, undefined, 'id-ID', tId)).toBeNull();
  });
});

describe('formatRating', () => {
  it('shows one decimal with the locale separator', () => {
    expect(formatRating(4.39, 'id-ID')).toBe('4,4');
    expect(formatRating(4, 'en-GB')).toBe('4.0');
  });
});

describe('spotSearchResults', () => {
  const corridor = (id: string, name: string): Corridor => ({
    id, code: id, name, origin: '', destination: '', fare: 0, operating_hours: '', student_friendly: false,
  });
  const corridors = [corridor('k1', 'Metro Jabar Trans K1'), corridor('k2', 'Metro Jabar Trans K2'), corridor('t1', 'Trans Metro Bandung Koridor 1')];
  // One halte served by K2 and K1 (two records 40 m apart), a TMB stop nearer, another MJT halte far away.
  const stops = [
    stop({ id: 'braga-k2', name: 'Braga', corridor: 'k2', ...north(300) }),
    stop({ id: 'braga-k1', name: 'Braga', corridor: 'k1', ...north(340) }),
    stop({ id: 'tmb', name: 'Braga', corridor: 't1', ...north(100) }),
    stop({ id: 'far', name: 'Dago', corridor: 'k1', ...north(3000) }),
  ];
  const spots = [place('Jalan Braga', 0, { area: 'Sumur Bandung' }), place('Gedung Sate', 5000)];

  it('lists matching places with their nearest MJT stop and every corridor of that halte', () => {
    const [row] = spotSearchResults(spots, 'braga', stops, corridors);
    expect(row.spot.id).toBe('Jalan Braga');
    expect(row.nearest?.stop.id).toBe('braga-k2');
    expect(row.corridorIds).toEqual(['k1', 'k2']);
  });
  it('finds nothing for an empty query', () => {
    expect(spotSearchResults(spots, '  ', stops, corridors)).toEqual([]);
  });
  it('keeps the place without a stop while stops are not loaded', () => {
    expect(spotSearchResults(spots, 'braga', [], corridors)).toEqual([{ spot: spots[0], nearest: null, corridorIds: [] }]);
  });
  it('lists every place best rated first for an empty query when asked to', () => {
    const rated = [place('B', 0, { ratingScore: 4.1 }), place('A', 0), place('C', 0, { ratingScore: 4.6 })];
    expect(spotSearchResults(rated, '', stops, corridors, 10, true).map((r) => r.spot.id)).toEqual(['C', 'B', 'A']);
  });
  it('stops at the given number of results', () => {
    const many = [1, 2, 3].map((n) => place(`Museum ${n}`, n * 10));
    expect(spotSearchResults(many, 'museum', stops, corridors, 2)).toHaveLength(2);
  });
});

describe('pinShape', () => {
  it('is round for a place, square for a story point and a pill for both merged', () => {
    const merged = mergePartnerSpots([place('KAA', 0)], [point('Gedung Merdeka', 60)]);
    expect(pinShape(place('Braga', 0))).toBe('round');
    expect(pinShape(point('Aula Barat', 0))).toBe('square');
    expect(pinShape(merged[0])).toBe('pill');
  });
});

describe('byRating', () => {
  it('puts unrated places last and sorts ties by name', () => {
    const spots = [place('Taman', 0), place('Museum', 0, { ratingScore: 4.4 }), place('Alun', 0), place('Braga', 0, { ratingScore: 4.4 })];
    expect(byRating(spots).map((s) => s.id)).toEqual(['Braga', 'Museum', 'Alun', 'Taman']);
  });
});
