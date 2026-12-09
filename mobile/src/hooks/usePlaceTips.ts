import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPlaceTips } from '../services/partnerService';
import { PartnerReview } from '../types/partner';

export type TipsState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

/**
 * Verified visitor tips of a JejakBandung place, loaded only while its sheet is open
 * (pass null otherwise). A result for a place the user has already left is dropped.
 */
export function usePlaceTips(placeId: string | null) {
  const [tips, setTips] = useState<PartnerReview[]>([]);
  const [state, setState] = useState<TipsState>('idle');
  const current = useRef<string | null>(null);

  const load = useCallback(async (id: string) => {
    current.current = id;
    setState('loading');
    setTips([]);
    try {
      const result = await fetchPlaceTips(id);
      if (current.current !== id) return;
      // A review with neither a tip nor a comment has nothing to show here.
      const useful = result.filter((r) => r.tips || r.comment);
      setTips(useful);
      setState(useful.length > 0 ? 'ready' : 'empty');
    } catch {
      if (current.current === id) setState('error');
    }
  }, []);

  useEffect(() => {
    if (placeId) load(placeId);
    else {
      current.current = null;
      setState('idle');
      setTips([]);
    }
  }, [placeId, load]);

  const retry = useCallback(() => {
    if (placeId) load(placeId);
  }, [placeId, load]);

  return { tips, state, retry };
}
