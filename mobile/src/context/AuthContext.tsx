import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getStoredAuth,
  loginUser,
  logoutUser,
  registerUser,
  saveFavoriteCorridors,
} from '../services/authService';
import { AuthUser, LoginPayload, RegisterPayload } from '../types/transit';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  favoriteCorridors: string[];
  isHydrating: boolean;
  signIn: (payload: LoginPayload) => Promise<void>;
  signUp: (payload: RegisterPayload) => Promise<void>;
  signOut: () => Promise<void>;
  /** Called after a 401: the stored token is no longer valid. */
  expireSession: () => Promise<void>;
  toggleFavoriteCorridor: (corridorId: string) => Promise<void>;
  setFavoriteCorridors: (ids: string[]) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [favoriteCorridors, setFavorites] = useState<string[]>([]);
  const [isHydrating, setIsHydrating] = useState(true);
  const favoritesRef = useRef<string[]>([]);
  favoritesRef.current = favoriteCorridors;

  useEffect(() => {
    let active = true;
    getStoredAuth()
      .then((stored) => {
        if (!active) return;
        setToken(stored.token);
        setUser(stored.user);
        setFavorites(stored.favoriteCorridors);
      })
      .finally(() => {
        if (active) setIsHydrating(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (payload: LoginPayload) => {
    const result = await loginUser(payload);
    setToken(result.token);
    setUser(result.record);
    setFavorites(Array.isArray(result.record.favorite_corridors) ? result.record.favorite_corridors : []);
  }, []);

  const signUp = useCallback(
    async (payload: RegisterPayload) => {
      await registerUser(payload);
      await signIn({ identity: payload.email, password: payload.password });
    },
    [signIn]
  );

  const signOut = useCallback(async () => {
    await logoutUser();
    setToken(null);
    setUser(null);
    setFavorites([]);
  }, []);

  const setFavoriteCorridors = useCallback(
    async (ids: string[]) => {
      setFavorites(ids);
      await saveFavoriteCorridors(ids, user);
    },
    [user]
  );

  const toggleFavoriteCorridor = useCallback(
    async (corridorId: string) => {
      const current = favoritesRef.current;
      const next = current.includes(corridorId)
        ? current.filter((id) => id !== corridorId)
        : [...current, corridorId];
      await setFavoriteCorridors(next);
    },
    [setFavoriteCorridors]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      favoriteCorridors,
      isHydrating,
      signIn,
      signUp,
      signOut,
      expireSession: signOut,
      toggleFavoriteCorridor,
      setFavoriteCorridors,
    }),
    [user, token, favoriteCorridors, isHydrating, signIn, signUp, signOut, toggleFavoriteCorridor, setFavoriteCorridors]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
