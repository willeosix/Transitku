import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { useAuth } from './AuthContext';

interface MyStopValue {
  /** Stop chosen by hand ("Jadikan halte saya" or the stop picker), or null to use the nearest stop. */
  myStopId: string | null;
  setMyStop: (stopId: string | null) => void;
}

const MyStopContext = createContext<MyStopValue | null>(null);

/** Kept per account (or "guest") so it survives restarts (decisions.md 2026-12-06). */
export function MyStopProvider({ children }: { children: React.ReactNode }) {
  const { user, isHydrating } = useAuth();
  const key = STORAGE_KEYS.myStopPrefix + (user?.id ?? 'guest');
  const [myStopId, setMyStopId] = useState<string | null>(null);

  useEffect(() => {
    if (isHydrating) return;
    AsyncStorage.getItem(key)
      .then((stored) => setMyStopId(stored || null))
      .catch(() => setMyStopId(null));
  }, [key, isHydrating]);

  const setMyStop = useCallback(
    (stopId: string | null) => {
      setMyStopId(stopId);
      const op = stopId ? AsyncStorage.setItem(key, stopId) : AsyncStorage.removeItem(key);
      op.catch(() => undefined);
    },
    [key]
  );

  const value = useMemo(() => ({ myStopId, setMyStop }), [myStopId, setMyStop]);
  return <MyStopContext.Provider value={value}>{children}</MyStopContext.Provider>;
}

export function useMyStop(): MyStopValue {
  const ctx = useContext(MyStopContext);
  if (!ctx) throw new Error('useMyStop must be used inside MyStopProvider');
  return ctx;
}
