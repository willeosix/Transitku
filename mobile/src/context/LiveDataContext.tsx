import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { HEALTH_REFRESH_MS, LIVE_REFRESH_MS } from '../config/constants';
import { dataAgeSec, latestUpdate } from '../logic/dataAge';
import { ApiErrorKind, classifyApiError } from '../logic/errors';
import { getCorridors, getHealth, getStops, getVehicles } from '../services/transitService';
import { Corridor, HealthStatus, Stop, Vehicle } from '../types/transit';

export type LoadState = 'loading' | 'ready' | 'error';

interface LiveData {
  corridors: Corridor[];
  stops: Stop[];
  vehicles: Vehicle[];
  /** Static data (corridors and stops) and live buses load separately. */
  staticState: LoadState;
  liveState: LoadState;
  errorKind: ApiErrorKind | null;
  lastAttempt: Date | null;
  health: HealthStatus;
  /** Seconds since the newest bus update, from `vehicles.updated`. */
  dataAge: number | null;
  now: Date;
  reload: () => Promise<void>;
}

const LiveDataContext = createContext<LiveData | null>(null);

/** One shared poller for Beranda, Peta and the report form, paused while the app is in the background. */
export function LiveDataProvider({ children }: { children: React.ReactNode }) {
  const [corridors, setCorridors] = useState<Corridor[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [staticState, setStaticState] = useState<LoadState>('loading');
  const [liveState, setLiveState] = useState<LoadState>('loading');
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
  const [lastAttempt, setLastAttempt] = useState<Date | null>(null);
  const [health, setHealth] = useState<HealthStatus>('unknown');
  const [now, setNow] = useState(() => new Date());
  const active = useRef(true);
  const staticLoaded = useRef(false);

  const loadStatic = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([getCorridors(), getStops()]);
      setCorridors(c);
      setStops(s);
      staticLoaded.current = true;
      setStaticState('ready');
      return true;
    } catch (error) {
      setErrorKind(classifyApiError(error));
      if (!staticLoaded.current) setStaticState('error');
      return false;
    }
  }, []);

  const loadLive = useCallback(async () => {
    setLastAttempt(new Date());
    try {
      const v = await getVehicles();
      setVehicles(v);
      setLiveState('ready');
      setErrorKind(null);
    } catch (error) {
      setErrorKind(classifyApiError(error));
      setLiveState('error');
    }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const result = await getHealth();
      setHealth(result.status ?? 'unknown');
    } catch {
      setHealth('unknown');
    }
  }, []);

  const reload = useCallback(async () => {
    if (!staticLoaded.current) setStaticState('loading');
    setLiveState((s) => (s === 'error' ? 'loading' : s));
    const ok = staticLoaded.current || (await loadStatic());
    if (ok) await loadLive();
    else setLiveState('error');
    loadHealth();
  }, [loadStatic, loadLive, loadHealth]);

  useEffect(() => {
    reload();
    const live = setInterval(() => {
      if (!active.current) return;
      if (staticLoaded.current) loadLive();
      else reload();
    }, LIVE_REFRESH_MS);
    const healthTimer = setInterval(() => active.current && loadHealth(), HEALTH_REFRESH_MS);
    const clock = setInterval(() => active.current && setNow(new Date()), 5000);
    const sub = AppState.addEventListener('change', (state) => {
      const wasActive = active.current;
      active.current = state === 'active';
      if (active.current && !wasActive) reload();
    });
    return () => {
      clearInterval(live);
      clearInterval(healthTimer);
      clearInterval(clock);
      sub.remove();
    };
  }, [reload, loadLive, loadHealth]);

  const value = useMemo<LiveData>(
    () => ({
      corridors,
      stops,
      vehicles,
      staticState,
      liveState,
      errorKind,
      lastAttempt,
      health,
      dataAge: dataAgeSec(latestUpdate(vehicles), now),
      now,
      reload,
    }),
    [corridors, stops, vehicles, staticState, liveState, errorKind, lastAttempt, health, now, reload]
  );

  return <LiveDataContext.Provider value={value}>{children}</LiveDataContext.Provider>;
}

export function useLiveData(): LiveData {
  const ctx = useContext(LiveDataContext);
  if (!ctx) throw new Error('useLiveData must be used inside LiveDataProvider');
  return ctx;
}
