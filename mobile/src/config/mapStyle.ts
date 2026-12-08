/**
 * Base map: OpenFreeMap vector tiles drawn by MapLibre GL inside the Leaflet map (decisions.md 2026-12-08).
 * The styles are trimmed so the map shows streets and area names, not every building and place.
 * Layer ids come from the OpenFreeMap styles; check them again when a style changes.
 */

/** maplibre-gl 6 ships only an ES module, but the Leaflet plugin needs the global `maplibregl` script. */
export const MAPLIBRE_VERSION = '5.24.1';
export const MAPLIBRE_LEAFLET_VERSION = '0.1.4';

export const MAP_STYLE_URL = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export const MAP_ATTRIBUTION =
  '<a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Layers left out of each style: buildings, small-road names, shields, airports, minor rail and small places. */
export const MAP_HIDDEN_LAYERS = {
  light: [
    'building',
    'highway-name-path',
    'highway-name-minor',
    'highway-shield-non-us',
    'highway-shield-us-interstate',
    'road_shield_us',
    'airport',
    'aeroway-taxiway',
    'aeroway-runway-casing',
    'aeroway-area',
    'aeroway-runway',
    'railway_service',
    'railway_service_dashline',
  ],
  dark: [
    'building',
    'place_other',
    'road_oneway',
    'road_oneway_opposite',
    'aeroway-taxiway',
    'aeroway-runway-casing',
    'aeroway-area',
    'aeroway-runway',
    'railway_minor',
    'railway_minor_dashline',
  ],
} as const;

/** MapLibre filters that replace a layer's own filter, to keep only the main labels. */
const MAJOR_ROAD_CLASS = ['match', ['get', 'class'], ['primary', 'secondary', 'tertiary', 'trunk'], true, false];
export const MAP_LAYER_FILTERS: Record<'light' | 'dark', Record<string, unknown>> = {
  // Only district names (suburb); neighbourhoods and hamlets are left out.
  light: { label_other: ['==', ['get', 'class'], 'suburb'] },
  // Street names of main roads only, as in the light style.
  dark: { highway_name_other: MAJOR_ROAD_CLASS },
};

/** Raster tiles used when the phone has no WebGL or the vector map cannot load. */
export const MAP_FALLBACK_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
