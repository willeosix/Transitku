import {
  PARTNER_CORRIDOR_RADIUS_M,
  PARTNER_NEARBY_MAX,
  PARTNER_SEARCH_MAX,
  PARTNER_STOP_RADIUS_M,
  PARTNER_STORY_RADIUS_M,
  STOP_CLUSTER_RADIUS_M,
  WALK_M_PER_MIN,
} from '../config/constants';
import type { Language, Translate } from '../i18n';
import {
  PartnerCategory,
  PartnerReview,
  PartnerSpot,
  PartnerStory,
  PlaceType,
  RawJbPlace,
  RawJbReview,
  RawLcLocation,
} from '../types/partner';
import { Corridor, Stop } from '../types/transit';
import { distanceKm, LatLng } from './geo';
import { formatRupiah } from './format';
import { operatorOf } from './plate';
import { matchesQuery } from './search';

// ---------- anti-corruption layer: partner JSON -> PartnerSpot / PartnerReview ----------

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

const JB_CATEGORIES: ReadonlySet<string> = new Set([
  'alam',
  'sejarah',
  'kuliner',
  'seni-budaya',
  'hiburan',
  'makanan',
  'kerajinan',
  'fesyen',
]);
const LC_CATEGORIES: Readonly<Record<string, PartnerCategory>> = {
  history: 'sejarah',
  culture: 'seni-budaya',
  culinary: 'kuliner',
  legend: 'legenda',
  nature: 'alam',
};

function jbCategory(v: unknown): PartnerCategory {
  const s = str(v);
  return s && JB_CATEGORIES.has(s) ? (s as PartnerCategory) : 'lainnya';
}

/** Only https images: the app never loads plain-http content. */
function httpsUrl(v: unknown): string | undefined {
  const s = str(v);
  return s && s.startsWith('https://') ? s : undefined;
}

/** A JejakBandung place, or null when it lacks an id, a name or a valid position. */
export function spotFromJejakBandung(raw: RawJbPlace): PartnerSpot | null {
  const id = str(raw.id);
  const name = str(raw.nama);
  const latitude = num(raw.lat);
  const longitude = num(raw.lng);
  if (!id || !name || latitude === undefined || longitude === undefined) return null;
  const tipe = str(raw.tipe);
  const photoUrl = httpsUrl(raw.foto);
  return {
    id,
    source: 'jejakbandung',
    nameId: name,
    nameEn: name,
    placeType: tipe === 'aktivitas' || tipe === 'oleh-oleh' ? (tipe as PlaceType) : undefined,
    category: jbCategory(raw.kategori),
    description: str(raw.deskripsi),
    area: str(raw.area),
    address: str(raw.alamat),
    latitude,
    longitude,
    costMin: num(raw.biaya_min),
    costMax: num(raw.biaya_max),
    durationMin: num(raw.durasi_menit),
    openingHours: str(raw.jam_buka),
    kidFriendly: bool(raw.ramah_anak),
    seniorFriendly: bool(raw.ramah_lansia),
    touristFriendly: bool(raw.ramah_turis),
    photoUrl,
    // A photo without its credit is not shown, so keep the two together.
    photoCredit: photoUrl ? str(raw.foto_kredit) : undefined,
    photoSource: photoUrl ? str(raw.foto_sumber) : undefined,
    ratingScore: num(raw.skor_rating),
    reviewCount: num(raw.jumlah_ulasan),
    hiddenGem: bool(raw.hidden_gem),
  };
}

/** A LokaCerita story point, or null when it lacks an id, a name or a valid position. */
export function spotFromLokaCerita(raw: RawLcLocation): PartnerSpot | null {
  const id = str(raw.id);
  const nameId = str(raw.nameId) ?? str(raw.nameEn);
  const latitude = num(raw.latitude);
  const longitude = num(raw.longitude);
  if (!id || !nameId || latitude === undefined || longitude === undefined) return null;
  const category = str(raw.category);
  return {
    id,
    source: 'lokacerita',
    nameId,
    nameEn: str(raw.nameEn) ?? nameId,
    category: (category && LC_CATEGORIES[category]) || 'lainnya',
    address: str(raw.address),
    latitude,
    longitude,
    geofenceRadiusM: num(raw.radiusM),
    descriptionId: str(raw.descriptionId),
    descriptionEn: str(raw.descriptionEn),
    funFactId: str(raw.funFactId),
    funFactEn: str(raw.funFactEn),
    funFactSourceUrl: httpUrl(raw.funFactSourceUrl),
  };
}

/** A web link the app may open: http or https only (no javascript:, intent: or file: links). */
function httpUrl(v: unknown): string | undefined {
  const s = str(v);
  return s && /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(s) ? s : undefined;
}

export function reviewFromJejakBandung(raw: RawJbReview): PartnerReview | null {
  const id = str(raw.id);
  if (!id) return null;
  return {
    id,
    reviewerName: str(raw.nama_pengulas) ?? '',
    rating: num(raw.rating) ?? 0,
    comment: str(raw.komentar) ?? '',
    suitableFor: str(raw.cocok_untuk),
    cost: num(raw.biaya),
    tips: str(raw.tips),
    verified: raw.terverifikasi === true,
    created: str(raw.created) ?? '',
  };
}

/** Maps a list and drops the items that could not be read. */
export function mapAll<R, T>(items: unknown, map: (raw: R) => T | null): T[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const item = map(raw as R);
    return item ? [item] : [];
  });
}

// ---------- merge: one spot per real place ----------

function storyOf(spot: PartnerSpot): PartnerStory {
  return {
    id: spot.id,
    nameId: spot.nameId,
    nameEn: spot.nameEn,
    category: spot.category,
    address: spot.address,
    latitude: spot.latitude,
    longitude: spot.longitude,
    radiusM: spot.geofenceRadiusM ?? 0,
    descriptionId: spot.descriptionId,
    descriptionEn: spot.descriptionEn,
    funFactId: spot.funFactId,
    funFactEn: spot.funFactEn,
    funFactSourceUrl: spot.funFactSourceUrl,
  };
}

const metresBetween = (a: LatLng, b: LatLng) => distanceKm(a, b) * 1000;

/** Name for comparing places: no case, accents or punctuation ("Saung Angklung Udjo" = "saung-angklung udjo"). */
function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const sameName = (place: PartnerSpot, point: PartnerSpot) => {
  const key = nameKey(place.nameId);
  return key === nameKey(point.nameId) || key === nameKey(point.nameEn);
};

/**
 * A LokaCerita point with the same name as a JejakBandung place, within its own story radius, is the
 * same place: it is attached to that place as `story` and not listed on its own. Nearby places with
 * different names stay separate spots even when they are close (Gedung Merdeka and Museum Konferensi
 * Asia Afrika, 64 m apart). Decided by Nicholas, 2026-12-09.
 * Closest pairs are joined first and each place takes at most one story point.
 */
export function mergePartnerSpots(places: readonly PartnerSpot[], points: readonly PartnerSpot[]): PartnerSpot[] {
  const merged = places.map((p) => ({ ...p }));
  const pairs: { place: PartnerSpot; point: PartnerSpot; m: number }[] = [];
  for (const point of points) {
    const radius = point.geofenceRadiusM ?? 0;
    for (const place of merged) {
      if (!sameName(place, point)) continue;
      const m = metresBetween(point, place);
      if (m <= radius) pairs.push({ place, point, m });
    }
  }
  pairs.sort((a, b) => a.m - b.m);
  const joined = new Set<PartnerSpot>();
  for (const { place, point } of pairs) {
    if (place.story || joined.has(point)) continue;
    place.story = storyOf(point);
    joined.add(point);
  }
  return [...merged, ...points.filter((p) => !joined.has(p))];
}

// ---------- queries used by the screens ----------

export function spotKey(spot: Pick<PartnerSpot, 'source' | 'id'>): string {
  return `${spot.source}:${spot.id}`;
}

export function spotDisplayName(spot: Pick<PartnerSpot, 'nameId' | 'nameEn'>, lang: Language): string {
  return lang === 'en' ? spot.nameEn || spot.nameId : spot.nameId;
}

/** True when the spot has a LokaCerita story, on its own or merged into a place. */
/** One language's text, falling back to the other when it is missing. */
const pick = (lang: Language, idText?: string, enText?: string) => (lang === 'en' ? enText ?? idText : idText ?? enText);

/**
 * The short description to show. A LokaCerita point uses its own text in the app language.
 * A JejakBandung place keeps its own (Indonesian) description, and uses the joined story's text only
 * when it has none.
 */
export function spotDescription(spot: PartnerSpot, lang: Language): string | undefined {
  if (spot.source === 'lokacerita') return pick(lang, spot.descriptionId, spot.descriptionEn);
  return spot.description ?? (spot.story ? pick(lang, spot.story.descriptionId, spot.story.descriptionEn) : undefined);
}

export interface FunFact {
  text: string;
  sourceUrl?: string;
}

/** LokaCerita's fun fact for a story point or for the story joined to a place, or null when there is none. */
export function spotFunFact(spot: PartnerSpot, lang: Language): FunFact | null {
  const texts = spot.source === 'lokacerita' ? spot : spot.story;
  const text = texts ? pick(lang, texts.funFactId, texts.funFactEn) : undefined;
  return text ? { text, sourceUrl: texts?.funFactSourceUrl } : null;
}

/** Host name of a source link without "www.", to say where "Lihat sumber" leads. */
export function linkHost(url: string): string {
  const host = url.replace(/^https?:\/\//i, '').split(/[/?#:]/)[0];
  return host.replace(/^www\./i, '');
}

export function hasStory(spot: PartnerSpot): boolean {
  return spot.source === 'lokacerita' || Boolean(spot.story);
}

export interface SpotDistance {
  spot: PartnerSpot;
  distanceM: number;
  walkMin: number;
}

export function walkMinutes(distanceM: number): number {
  return Math.max(1, Math.round(distanceM / WALK_M_PER_MIN));
}

function radiusFor(spot: PartnerSpot): number {
  return spot.source === 'lokacerita' ? PARTNER_STORY_RADIUS_M : PARTNER_STOP_RADIUS_M;
}

/** Spots within walking radius of a stop, nearest first. */
export function nearbySpotsForStop(
  stop: LatLng,
  spots: readonly PartnerSpot[],
  maxItems: number = PARTNER_NEARBY_MAX
): SpotDistance[] {
  return spots
    .map((spot) => ({ spot, distanceM: Math.round(metresBetween(stop, spot)) }))
    .filter(({ spot, distanceM }) => distanceM <= radiusFor(spot))
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, Math.max(0, maxItems))
    .map((d) => ({ ...d, walkMin: walkMinutes(d.distanceM) }));
}

/**
 * Spots within PARTNER_CORRIDOR_RADIUS_M of any stop of a corridor, each once, best rated first
 * (spots without a rating after rated ones), then nearest to the route.
 */
export function spotsAlongCorridor(corridorStops: readonly Stop[], spots: readonly PartnerSpot[]): SpotDistance[] {
  const found = new Map<string, SpotDistance>();
  for (const spot of spots) {
    let nearest = Infinity;
    for (const stop of corridorStops) nearest = Math.min(nearest, metresBetween(stop, spot));
    if (nearest > PARTNER_CORRIDOR_RADIUS_M) continue;
    const key = spotKey(spot);
    const distanceM = Math.round(nearest);
    const prev = found.get(key);
    if (!prev || distanceM < prev.distanceM) found.set(key, { spot, distanceM, walkMin: walkMinutes(distanceM) });
  }
  return [...found.values()].sort(
    (a, b) => (b.spot.ratingScore ?? -1) - (a.spot.ratingScore ?? -1) || a.distanceM - b.distanceM
  );
}

/** Number of spots within PARTNER_CORRIDOR_RADIUS_M of each stop (stops with none are left out). */
export function spotCountByStop(stops: readonly Stop[], spots: readonly PartnerSpot[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const stop of stops) {
    const n = spots.filter((spot) => metresBetween(stop, spot) <= PARTNER_CORRIDOR_RADIUS_M).length;
    if (n > 0) counts.set(stop.id, n);
  }
  return counts;
}

/** Stops of Metro Jabar Trans corridors only (decided 2026-12-09: partner features point to MJT stops). */
export function mjtStops(stops: readonly Stop[], corridors: readonly Corridor[]): Stop[] {
  // operatorOf() falls back to MJT, so the angkot and KRL seed rows are left out by their mode.
  const notBus = /angkot|krl|kereta|train/i;
  const mjt = new Set(
    corridors.filter((k) => operatorOf(k) === 'MJT' && !notBus.test(k.mode ?? '')).map((k) => k.id)
  );
  return stops.filter((s) => mjt.has(s.corridor));
}

export interface StopDistance {
  stop: Stop;
  distanceM: number;
  walkMin: number;
}

/** The stop nearest to a spot, or null when there are no stops. Pass MJT stops (`mjtStops`). */
export function nearestStopForSpot(spot: LatLng, stops: readonly Stop[]): StopDistance | null {
  let best: { stop: Stop; m: number } | null = null;
  for (const stop of stops) {
    const m = metresBetween(spot, stop);
    if (!best || m < best.m) best = { stop, m };
  }
  if (!best) return null;
  const distanceM = Math.round(best.m);
  return { stop: best.stop, distanceM, walkMin: walkMinutes(distanceM) };
}

/**
 * Spots whose names, area, address or category match every word of the query, in either
 * language; a merged spot is also found by its story point's names. An empty query finds none:
 * the search list shows places only once the user types.
 */
export function filterPartnerSpots(spots: readonly PartnerSpot[], query: string): PartnerSpot[] {
  if (!query.trim()) return [];
  return spots.filter((s) =>
    matchesQuery([s.nameId, s.nameEn, s.area, s.address, s.category, s.story?.nameId, s.story?.nameEn], query)
  );
}

/** Best rated first, spots without a rating after rated ones, then by name. */
export function byRating(spots: readonly PartnerSpot[]): PartnerSpot[] {
  return [...spots].sort(
    (a, b) => (b.ratingScore ?? -1) - (a.ratingScore ?? -1) || a.nameId.localeCompare(b.nameId, 'id')
  );
}

export interface SpotSearchResult {
  spot: PartnerSpot;
  /** Nearest MJT stop, or null while stops are not loaded. */
  nearest: StopDistance | null;
  /** Corridors serving that stop (all directions of the same halte), in corridor order. */
  corridorIds: string[];
}

/**
 * Place rows for the Peta search (Ide 2): matching spots, each with its nearest MJT stop and the
 * corridors that stop at that halte. Same-name stops within STOP_CLUSTER_RADIUS_M are one halte.
 */
export function spotSearchResults(
  spots: readonly PartnerSpot[],
  query: string,
  stops: readonly Stop[],
  corridors: readonly Corridor[],
  maxItems: number = PARTNER_SEARCH_MAX,
  /** With an empty query, list every spot (best rated first) instead of none: the "Wisata & sejarah" tab. */
  listAllWhenEmpty = false
): SpotSearchResult[] {
  const found = !query.trim() && listAllWhenEmpty ? byRating(spots) : filterPartnerSpots(spots, query);
  const matched = found.slice(0, Math.max(0, maxItems));
  if (matched.length === 0) return [];
  const mjt = mjtStops(stops, corridors);
  const order = new Map(corridors.map((k, i) => [k.id, i]));
  return matched.map((spot) => {
    const nearest = nearestStopForSpot(spot, mjt);
    if (!nearest) return { spot, nearest: null, corridorIds: [] };
    const ids = new Set(
      mjt
        .filter((s) => s.name === nearest.stop.name && metresBetween(s, nearest.stop) <= STOP_CLUSTER_RADIUS_M)
        .map((s) => s.corridor)
    );
    const corridorIds = Array.from(ids).sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    return { spot, nearest, corridorIds };
  });
}

// ---------- map layer ----------

/** Pin shape tells the source, so it never rests on colour alone (design-system section 11). */
export type PinShape = 'round' | 'square' | 'pill';

export function pinShape(spot: PartnerSpot): PinShape {
  if (spot.source === 'lokacerita') return 'square';
  return hasStory(spot) ? 'pill' : 'round';
}

// ---------- formatting ----------

export type CostRange =
  | { kind: 'free' }
  | { kind: 'exact'; value: number }
  | { kind: 'freeUpTo'; max: number }
  | { kind: 'range'; min: number; max: number };

/** Reads JejakBandung's cost fields; null when the place gives no cost. */
export function costRange(costMin?: number, costMax?: number): CostRange | null {
  const min = costMin !== undefined && costMin >= 0 ? costMin : undefined;
  const max = costMax !== undefined && costMax >= 0 ? costMax : undefined;
  if (min === undefined && max === undefined) return null;
  const lo = min ?? 0;
  const hi = max ?? lo;
  if (hi === 0) return { kind: 'free' };
  if (lo === hi || hi < lo) return { kind: 'exact', value: Math.max(lo, hi) };
  if (lo === 0) return { kind: 'freeUpTo', max: hi };
  return { kind: 'range', min: lo, max: hi };
}

/** "Gratis", "Rp20.000", "Gratis sampai Rp10.000" or "Rp20.000 sampai Rp100.000" (English: "Free ... to ..."). */
export function formatCostRange(costMin: number | undefined, costMax: number | undefined, locale: string, t: Translate): string | null {
  const range = costRange(costMin, costMax);
  if (!range) return null;
  switch (range.kind) {
    case 'free':
      return t('partner.cost.free');
    case 'exact':
      return formatRupiah(range.value, locale);
    case 'freeUpTo':
      return t('partner.cost.freeUpTo', { max: formatRupiah(range.max, locale) });
    case 'range':
      return t('partner.cost.range', { min: formatRupiah(range.min, locale), max: formatRupiah(range.max, locale) });
  }
}

/** Rating with one decimal in the user's locale: "4,4" or "4.4". */
export function formatRating(score: number, locale: string): string {
  const fixed = (Math.round(score * 10) / 10).toFixed(1);
  return locale.startsWith('id') ? fixed.replace('.', ',') : fixed;
}
