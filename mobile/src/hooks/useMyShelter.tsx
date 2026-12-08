import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LoadState, useLiveData } from '../context/LiveDataContext';
import { useLocation } from '../context/LocationContext';
import { useMyStop } from '../context/MyStopContext';
import { ApiErrorKind, classifyApiError } from '../logic/errors';
import { Arrival, mergeArrivals } from '../logic/eta';
import { distanceKm } from '../logic/geo';
import { nearestStops, shelterStops } from '../logic/stops';
import { getStopArrivals } from '../services/transitService';
import { Stop } from '../types/transit';

export interface MyShelter {
  /** The stop record Beranda is about, or null when it is not known. */
  anchor: Stop | null;
  /** True when the stop was chosen by hand, not the nearest one. */
  chosen: boolean;
  /** Walking distance from the user, when the position is known. */
  distanceKm: number | null;
  /** Same-name stop records of other corridors on the user's side of the road. */
  shelter: Stop[];
  /** Buses coming to the shelter with the server's ETA, soonest first. */
  arrivals: Arrival[];
  /** Loading only until the first answer for this shelter; later refreshes keep the last list. */
  arrivalsState: LoadState;
  arrivalsError: ApiErrorKind | null;
}

const MyShelterContext = createContext<MyShelter | null>(null);

/**
 * Beranda's stop: the stop chosen by hand, else the nearest stop to the GPS position in Bandung.
 * Arrivals are fetched once per live refresh and shared by Beranda, the Peta bus sheet and the report form.
 */
export function MyShelterProvider({ children }: { children: React.ReactNode }) {
  const { stops, vehicles } = useLiveData();
  const { position, inBandung } = useLocation();
  const { myStopId, setMyStop } = useMyStop();
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  const [arrivalsState, setArrivalsState] = useState<LoadState>('loading');
  const [arrivalsError, setArrivalsError] = useState<ApiErrorKind | null>(null);
  const loadedKey = useRef<string | null>(null);
  const requestId = useRef(0);

  const chosenStop = useMemo(
    () => (myStopId ? stops.find((s) => s.id === myStopId) ?? null : null),
    [myStopId, stops]
  );

  // A stored stop that no longer exists falls back to the nearest stop.
  useEffect(() => {
    if (myStopId && stops.length > 0 && !chosenStop) setMyStop(null);
  }, [myStopId, stops, chosenStop, setMyStop]);

  const place = useMemo(() => {
    let anchor: Stop | null = chosenStop;
    if (!anchor && position && inBandung) {
      anchor = nearestStops(stops, position, 1)[0]?.stop ?? null;
    }
    if (!anchor) return { anchor: null, distance: null, shelter: [] as Stop[] };
    return {
      anchor,
      distance: position ? distanceKm(position, anchor) : null,
      shelter: shelterStops(stops, anchor, position && !chosenStop ? position : anchor),
    };
  }, [chosenStop, position, inBandung, stops]);

  const shelterKey = place.shelter.map((s) => s.id).join(',');

  // Refetch when the shelter changes and on every live refresh (a new `vehicles` list).
  useEffect(() => {
    if (place.shelter.length === 0) {
      loadedKey.current = null;
      setArrivals([]);
      setArrivalsState('loading');
      return;
    }
    if (vehicles.length === 0 && loadedKey.current !== shelterKey) return;
    const id = ++requestId.current;
    if (loadedKey.current !== shelterKey) setArrivalsState('loading');
    const shelter = place.shelter;
    Promise.allSettled(shelter.map((stop) => getStopArrivals(stop.id))).then((results) => {
      if (id !== requestId.current) return;
      const ok = results.flatMap((r, i) => (r.status === 'fulfilled' ? [{ stop: shelter[i], items: r.value }] : []));
      if (ok.length === 0) {
        const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        setArrivalsError(classifyApiError(failure?.reason));
        // Keep the last good list on a failed refresh; only a first load turns into the error state.
        if (loadedKey.current !== shelterKey) setArrivalsState('error');
        return;
      }
      loadedKey.current = shelterKey;
      setArrivals(mergeArrivals(ok, vehicles));
      setArrivalsError(null);
      setArrivalsState('ready');
    });
    // `place.shelter` is represented by `shelterKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelterKey, vehicles]);

  const value = useMemo<MyShelter>(
    () => ({
      anchor: place.anchor,
      chosen: Boolean(chosenStop),
      distanceKm: place.distance,
      shelter: place.shelter,
      arrivals: loadedKey.current === shelterKey ? arrivals : [],
      arrivalsState,
      arrivalsError,
    }),
    [place, chosenStop, arrivals, arrivalsState, arrivalsError, shelterKey]
  );

  return <MyShelterContext.Provider value={value}>{children}</MyShelterContext.Provider>;
}

export function useMyShelter(): MyShelter {
  const ctx = useContext(MyShelterContext);
  if (!ctx) throw new Error('useMyShelter must be used inside MyShelterProvider');
  return ctx;
}
