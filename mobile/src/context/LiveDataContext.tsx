import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { HEALTH_REFRESH_MS, LIVE_REFRESH_MS, REPORT_FRESH_MIN, REPORT_MIN_TRUST } from '../config/constants';
import { dataAgeSec, latestUpdate } from '../logic/dataAge';
import { ApiErrorKind, classifyApiError } from '../logic/errors';
import { freshReports } from '../logic/liveReports';
import { markOffRoute } from '../logic/route';
import { getCorridors, getHealth, getRecentReports, getStops, getVehicles } from '../services/transitService';
import { Corridor, CrowdReport, HealthStatus, Stop, Vehicle } from '../types/transit';

export type LoadState = 'loading' | 'ready' | 'error';

interface LiveData {
  corridors: Corridor[];
  stops: Stop[];
  vehicles: Vehicle[];
  /** Rider reports of the last REPORT_FRESH_MIN minutes, newest first. Empty when they fail to load. */
  freshReports: CrowdReport[];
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
  /** Shows a report the user just sent without waiting for the next refresh. */
  addReport: (report: CrowdReport) => void;
}

const LiveDataContext = createContext<LiveData | null>(null);

/** One shared poller for Beranda, Peta and the report form, paused while the app is in the background. */
export function LiveDataProvider({ children }: { children: React.ReactNode }) {
  const [corridors, setCorridors] = useState<Corridor[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [reports, setReports] = useState<CrowdReport[]>([]);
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
    // Reports are extra: a failure there keeps the model values and does not mark live data as failed.
    getRecentReports(REPORT_FRESH_MIN)
      .then(setReports)
      .catch(() => undefined);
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

  const addReport = useCallback((report: CrowdReport) => {
    setReports((list) => [report, ...list.filter((r) => r.id !== report.id)]);
  }, []);

  // Recomputed once a minute (not on every clock tick) so maps and lists do not redraw for nothing.
  const minute = Math.floor(now.getTime() / 60_000);
  const fresh = useMemo(
    () => freshReports(reports, new Date(minute * 60_000 + 59_999), REPORT_FRESH_MIN, REPORT_MIN_TRUST),
    [reports, minute]
  );

  // Off-route buses lose their next stop and ETA here, so every screen treats them the same way.
  const markedVehicles = useMemo(() => markOffRoute(vehicles, corridors), [vehicles, corridors]);

  const value = useMemo<LiveData>(
    () => ({
      corridors,
      stops,
      vehicles: markedVehicles,
      freshReports: fresh,
      staticState,
      liveState,
      errorKind,
      lastAttempt,
      health,
      dataAge: dataAgeSec(latestUpdate(vehicles), now),
      now,
      reload,
      addReport,
    }),
    [corridors, stops, markedVehicles, fresh, staticState, liveState, errorKind, lastAttempt, health, now, reload, addReport]
  );

  return <LiveDataContext.Provider value={value}>{children}</LiveDataContext.Provider>;
}

export function useLiveData(): LiveData {
  const ctx = useContext(LiveDataContext);
  if (!ctx) throw new Error('useLiveData must be used inside LiveDataProvider');
  return ctx;
}
