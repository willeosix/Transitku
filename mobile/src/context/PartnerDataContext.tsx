import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { PARTNER_CACHE_MS } from '../config/constants';
import { fetchPartnerSpots } from '../services/partnerService';
import { PartnerLoadState, PartnerSource, PartnerSpot } from '../types/partner';

interface PartnerData {
  /** JejakBandung places and LokaCerita story points, merged where they are the same place. */
  spots: PartnerSpot[];
  /** True only until the first load finishes. */
  loading: boolean;
  /** Per partner: 'off' without a key, 'error' when its last load failed. Screens hide what is missing. */
  state: Record<PartnerSource, PartnerLoadState>;
  /** Loads again now, ignoring the cache age. */
  reload: () => Promise<void>;
}

const PartnerDataContext = createContext<PartnerData | null>(null);

/**
 * Partner data, kept apart from LiveDataContext so the 15 s bus polling never calls the partners.
 * Loaded once at start; loaded again when the app comes back to the front after PARTNER_CACHE_MS,
 * or sooner when the last load had a failed partner.
 */
export function PartnerDataProvider({ children }: { children: React.ReactNode }) {
  const [spots, setSpots] = useState<PartnerSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<Record<PartnerSource, PartnerLoadState>>({
    jejakbandung: 'loading',
    lokacerita: 'loading',
  });
  const loadedAt = useRef(0);
  const hadError = useRef(false);
  const busy = useRef(false);

  const reload = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await fetchPartnerSpots();
      // A failed partner keeps the spots it had before, so a short outage does not empty the screens.
      setSpots((prev) => {
        const failed = (s: PartnerSource) => result.state[s] === 'error';
        if (!failed('jejakbandung') && !failed('lokacerita')) return result.spots;
        const kept = prev.filter((p) => failed(p.source) && !result.spots.some((n) => n.source === p.source && n.id === p.id));
        return [...result.spots, ...kept];
      });
      setState(result.state);
      hadError.current = result.state.jejakbandung === 'error' || result.state.lokacerita === 'error';
      loadedAt.current = Date.now();
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      const stale = Date.now() - loadedAt.current > PARTNER_CACHE_MS;
      if (stale || hadError.current) reload();
    });
    return () => sub.remove();
  }, [reload]);

  const value = useMemo<PartnerData>(() => ({ spots, loading, state, reload }), [spots, loading, state, reload]);
  return <PartnerDataContext.Provider value={value}>{children}</PartnerDataContext.Provider>;
}

export function usePartnerData(): PartnerData {
  const ctx = useContext(PartnerDataContext);
  if (!ctx) throw new Error('usePartnerData must be used inside PartnerDataProvider');
  return ctx;
}
