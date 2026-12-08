import { useEffect, useRef, useState } from 'react';
import { LoadState, useLiveData } from '../context/LiveDataContext';
import { ApiErrorKind, classifyApiError } from '../logic/errors';
import { Arrival, mergeArrivals } from '../logic/eta';
import { getStopArrivals } from '../services/transitService';
import { Stop } from '../types/transit';

/**
 * Buses coming to a group of same-name stops (one halte), soonest first.
 * Refetched on every live refresh; a failed refresh keeps the last good list.
 */
export function useStopArrivals(stops: readonly Stop[]): {
  arrivals: Arrival[];
  state: LoadState;
  error: ApiErrorKind | null;
} {
  const { vehicles } = useLiveData();
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<ApiErrorKind | null>(null);
  const loadedKey = useRef<string | null>(null);
  const requestId = useRef(0);
  const key = stops.map((s) => s.id).join(',');

  useEffect(() => {
    if (stops.length === 0) return;
    const id = ++requestId.current;
    if (loadedKey.current !== key) {
      setArrivals([]);
      setState('loading');
    }
    const group = [...stops];
    Promise.allSettled(group.map((stop) => getStopArrivals(stop.id))).then((results) => {
      if (id !== requestId.current) return;
      const ok = results.flatMap((r, i) => (r.status === 'fulfilled' ? [{ stop: group[i], items: r.value }] : []));
      if (ok.length === 0) {
        const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        setError(classifyApiError(failure?.reason));
        if (loadedKey.current !== key) setState('error');
        return;
      }
      loadedKey.current = key;
      setArrivals(mergeArrivals(ok, vehicles));
      setError(null);
      setState('ready');
    });
    // `stops` is represented by `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, vehicles]);

  return { arrivals, state, error };
}
