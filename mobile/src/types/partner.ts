// Partner data (JejakBandung places, LokaCerita story points) in TransitKu's own shape.
// Screens use these types only; the partners' raw JSON stays in the anti-corruption layer
// (`src/logic/partners.ts` mappers and `src/services/partnerService.ts`).

export type PartnerSource = 'jejakbandung' | 'lokacerita';

export type PlaceType = 'aktivitas' | 'oleh-oleh';

/**
 * One category set for both partners. JejakBandung's words are kept; LokaCerita's English
 * words are mapped onto them (history -> sejarah, culture -> seni-budaya, culinary -> kuliner),
 * plus `legenda` for its local legends. Anything unknown becomes `lainnya`.
 */
export type PartnerCategory =
  | 'alam'
  | 'sejarah'
  | 'kuliner'
  | 'seni-budaya'
  | 'hiburan'
  | 'makanan'
  | 'kerajinan'
  | 'fesyen'
  | 'legenda'
  | 'lainnya';

/** LokaCerita's short texts (v2, 2026-12-09). Any of them can be missing; the fact source is an http(s) link. */
export interface StoryTexts {
  descriptionId?: string;
  descriptionEn?: string;
  funFactId?: string;
  funFactEn?: string;
  funFactSourceUrl?: string;
}

/** A LokaCerita story point. Its story and quiz open in the LokaCerita app inside `radiusM`. */
export interface PartnerStory extends StoryTexts {
  id: string;
  nameId: string;
  nameEn: string;
  category: PartnerCategory;
  address?: string;
  latitude: number;
  longitude: number;
  radiusM: number;
}

/** `StoryTexts` are filled for LokaCerita points only; a merged place carries them in `story`. */
export interface PartnerSpot extends StoryTexts {
  id: string;
  source: PartnerSource;
  nameId: string;
  /** JejakBandung has Indonesian names only, so there it equals `nameId`. */
  nameEn: string;
  placeType?: PlaceType;
  category: PartnerCategory;
  description?: string;
  area?: string;
  address?: string;
  latitude: number;
  longitude: number;
  costMin?: number;
  costMax?: number;
  durationMin?: number;
  openingHours?: string;
  kidFriendly?: boolean;
  seniorFriendly?: boolean;
  touristFriendly?: boolean;
  photoUrl?: string;
  /** Attribution that must be shown under the photo (Wikimedia Commons licence). */
  photoCredit?: string;
  photoSource?: string;
  ratingScore?: number;
  reviewCount?: number;
  hiddenGem?: boolean;
  /** LokaCerita points only: radius in metres in which the story unlocks. */
  geofenceRadiusM?: number;
  /**
   * The LokaCerita point at the same place, when a JejakBandung place and a LokaCerita point
   * were merged into one spot (decisions.md 2026-12-09). JejakBandung spots only.
   */
  story?: PartnerStory;
}

/** A verified visitor review from JejakBandung (the visitor checked in by GPS). */
export interface PartnerReview {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string;
  suitableFor?: string;
  cost?: number;
  tips?: string;
  verified: boolean;
  created: string;
}

/** Load result per partner, so screens can tell "not configured" from "failed". */
export type PartnerLoadState = 'off' | 'loading' | 'ready' | 'error';

// ---- Raw partner JSON (only the fields TransitKu reads). ----

export interface RawJbPlace {
  id?: unknown;
  nama?: unknown;
  tipe?: unknown;
  kategori?: unknown;
  deskripsi?: unknown;
  area?: unknown;
  alamat?: unknown;
  lat?: unknown;
  lng?: unknown;
  biaya_min?: unknown;
  biaya_max?: unknown;
  durasi_menit?: unknown;
  jam_buka?: unknown;
  ramah_anak?: unknown;
  ramah_lansia?: unknown;
  ramah_turis?: unknown;
  foto?: unknown;
  foto_kredit?: unknown;
  foto_sumber?: unknown;
  skor_rating?: unknown;
  jumlah_ulasan?: unknown;
  hidden_gem?: unknown;
}

export interface RawJbReview {
  id?: unknown;
  nama_pengulas?: unknown;
  rating?: unknown;
  komentar?: unknown;
  cocok_untuk?: unknown;
  biaya?: unknown;
  tips?: unknown;
  terverifikasi?: unknown;
  created?: unknown;
}

export interface RawLcLocation {
  id?: unknown;
  nameId?: unknown;
  nameEn?: unknown;
  address?: unknown;
  category?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  radiusM?: unknown;
  descriptionId?: unknown;
  descriptionEn?: unknown;
  funFactId?: unknown;
  funFactEn?: unknown;
  funFactSourceUrl?: unknown;
}
