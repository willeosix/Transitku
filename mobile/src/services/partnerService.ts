import axios from 'axios';
import { JB_PLACES_PAGE_SIZE, LC_CITY, PARTNER_TIMEOUT_MS, PARTNER_TIPS_COUNT } from '../config/constants';
import {
  mapAll,
  mergePartnerSpots,
  reviewFromJejakBandung,
  spotFromJejakBandung,
  spotFromLokaCerita,
} from '../logic/partners';
import { PartnerLoadState, PartnerReview, PartnerSource, PartnerSpot } from '../types/partner';

// Partner APIs are called straight from the app (option A in the handoff, decided 2026-12-09).
// Keys come from mobile/.env.local (ignored by git). Expo inlines EXPO_PUBLIC_* at bundle time,
// so restart `npx expo start` after changing them. An empty key switches that partner off.
const trimSlash = (url: string) => url.replace(/\/+$/, '');
const JB = {
  base: trimSlash(process.env.EXPO_PUBLIC_JEJAKBANDUNG_BASE_URL || 'https://jejakbandung.stei.site/api'),
  key: process.env.EXPO_PUBLIC_JEJAKBANDUNG_API_KEY || '',
};
const LC = {
  base: trimSlash(process.env.EXPO_PUBLIC_LOKACERITA_BASE_URL || 'https://derren.stei.site/api/v1'),
  key: process.env.EXPO_PUBLIC_LOKACERITA_API_KEY || '',
};

/** Separate client: no TransitKu key or login token goes to a partner, and a short timeout. */
const partnerHttp = axios.create({
  timeout: PARTNER_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

export function partnerConfigured(source: PartnerSource): boolean {
  const p = source === 'jejakbandung' ? JB : LC;
  return Boolean(p.base && p.key);
}

/** JejakBandung places. Throws on a network or server error. */
export async function fetchJejakBandungPlaces(): Promise<PartnerSpot[]> {
  const { data } = await partnerHttp.get(`${JB.base}/places`, {
    params: { perPage: JB_PLACES_PAGE_SIZE },
    headers: { 'X-API-Key': JB.key },
  });
  return mapAll(data?.items, spotFromJejakBandung);
}

/** LokaCerita story points in Bandung. Throws on a network or server error. */
export async function fetchLokaCeritaLocations(): Promise<PartnerSpot[]> {
  const { data } = await partnerHttp.get(`${LC.base}/locations`, {
    params: { city: LC_CITY },
    headers: { 'X-API-Key': LC.key },
  });
  return mapAll(data?.items, spotFromLokaCerita);
}

export interface PartnerSpotsResult {
  spots: PartnerSpot[];
  state: Record<PartnerSource, PartnerLoadState>;
}

/**
 * Both partners in parallel; one failing never hides the other. A partner without a key is
 * 'off' and is not called. Never throws.
 */
export async function fetchPartnerSpots(): Promise<PartnerSpotsResult> {
  const jbOn = partnerConfigured('jejakbandung');
  const lcOn = partnerConfigured('lokacerita');
  const [jb, lc] = await Promise.allSettled([
    jbOn ? fetchJejakBandungPlaces() : Promise.resolve([]),
    lcOn ? fetchLokaCeritaLocations() : Promise.resolve([]),
  ]);
  const places = jb.status === 'fulfilled' ? jb.value : [];
  const points = lc.status === 'fulfilled' ? lc.value : [];
  const stateOf = (on: boolean, r: PromiseSettledResult<unknown>): PartnerLoadState =>
    !on ? 'off' : r.status === 'fulfilled' ? 'ready' : 'error';
  return {
    spots: mergePartnerSpots(places, points),
    state: { jejakbandung: stateOf(jbOn, jb), lokacerita: stateOf(lcOn, lc) },
  };
}

/** PocketBase record ids are 15 lowercase letters and digits; anything else never reaches the filter. */
const PB_ID = /^[a-z0-9]{1,32}$/;

/**
 * Newest verified reviews of a JejakBandung place, loaded when its sheet opens.
 * Throws on a network or server error so the sheet can offer "Coba lagi".
 */
export async function fetchPlaceTips(placeId: string): Promise<PartnerReview[]> {
  if (!partnerConfigured('jejakbandung') || !PB_ID.test(placeId)) return [];
  const { data } = await partnerHttp.get(`${JB.base}/reviews`, {
    params: {
      filter: `(place="${placeId}" && terverifikasi=true)`,
      sort: '-created',
      perPage: PARTNER_TIPS_COUNT,
    },
    headers: { 'X-API-Key': JB.key },
  });
  return mapAll(data?.items, reviewFromJejakBandung).filter((r) => r.verified);
}
