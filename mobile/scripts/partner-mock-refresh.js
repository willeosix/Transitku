// Re-records scripts/partner-mock-data.json from the live JejakBandung and LokaCerita APIs.
// Development only. Run from mobile/ so the keys come from .env.local and never appear in the output:
//
//   node --env-file=.env.local scripts/partner-mock-refresh.js
//
// It always calls the real partner servers (not the base URLs in .env.local, which may point at the mock).
// The sample reviews in the file are kept. It then prints, for each LokaCerita point, the nearest
// JejakBandung place and the distance, to check which pairs the app merges into one spot (same name, inside the story radius).

const fs = require('fs');
const path = require('path');

const JB = { base: 'https://jejakbandung.stei.site/api', key: process.env.EXPO_PUBLIC_JEJAKBANDUNG_API_KEY };
const LC = { base: 'https://derren.stei.site/api/v1', key: process.env.EXPO_PUBLIC_LOKACERITA_API_KEY };
const FILE = path.join(__dirname, 'partner-mock-data.json');
const key = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function getJson(url, key, label) {
  if (!key) throw new Error(`${label}: API key variable is empty (run with --env-file=.env.local from mobile/)`);
  const res = await fetch(url, { headers: { 'X-API-Key': key, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return res.json();
}

const items = (body) => (Array.isArray(body) ? body : body.items || body.data || []);

function metres(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

async function main() {
  const old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  // A partner that fails (key, server down) keeps its last recorded data, so the other one still refreshes.
  const fresh = async (label, load, kept) => {
    try {
      return items(await load());
    } catch (e) {
      console.warn(`${e.message}: kept the ${kept.length} recorded ${label} from the file`);
      return kept;
    }
  };
  const places = await fresh('places', () => getJson(`${JB.base}/places?perPage=100`, JB.key, 'JejakBandung'), old.places || []);
  const locations = await fresh('story points', () => getJson(`${LC.base}/locations?city=bandung`, LC.key, 'LokaCerita'), old.locations || []);
  const today = new Date().toISOString().slice(0, 10);
  const next = {
    _note:
      `Development fixture for scripts/partner-mock.js. places and locations were recorded from the JejakBandung and LokaCerita APIs ` +
      `(scripts/partner-mock-refresh.js, last run ${today}; a partner that failed keeps its earlier recording). ` +
      "Every review here is sample data written for UI testing (names start with 'Contoh').",
    places,
    locations,
    sampleReviews: old.sampleReviews || [],
  };
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2) + '\n');
  console.log(`Saved ${places.length} places and ${locations.length} story points to scripts/partner-mock-data.json\n`);

  console.log('LokaCerita point -> nearest JejakBandung place');
  for (const l of locations) {
    let best = null;
    for (const p of places) {
      const m = metres({ lat: l.latitude, lng: l.longitude }, { lat: p.lat, lng: p.lng });
      if (!best || m < best.m) best = { p, m };
    }
    // Same rule as mergePartnerSpots: same name and inside the story radius.
    const same = best && [key(l.nameId), key(l.nameEn)].includes(key(best.p.nama));
    const tag = best && same && best.m <= (l.radiusM || 0) ? 'merge' : 'alone';
    const fact = l.funFactId ? 'fact' : 'no fact';
    console.log(`  ${l.id.padEnd(38)} ${best ? `${best.p.nama} (${Math.round(best.m)} m)` : '-'}  [${tag}, ${fact}]`);
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
