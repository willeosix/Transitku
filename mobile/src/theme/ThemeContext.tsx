import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { STORAGE_KEYS } from '../config/constants';
import { darkColors, lightColors, ThemeColors } from './tokens';

export type Scheme = 'light' | 'dark';
/** What the user picked in Akun. "system" follows the phone (app.json userInterfaceStyle: automatic). */
export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeValue {
  scheme: Scheme;
  c: ThemeColors;
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeValue>({
  scheme: 'light',
  c: lightColors,
  preference: 'system',
  setPreference: () => undefined,
});

function isPreference(value: string | null): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>('system');
  // Wait for the saved choice so the first screen does not flash in the other theme.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEYS.theme)
      .then((stored) => {
        if (isPreference(stored)) setPref(stored);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  // Native parts (keyboard, system dialogs, Modal) follow the same choice.
  // react-native-web has no setColorScheme; there the app's own colours are all that change.
  useEffect(() => {
    if (typeof Appearance.setColorScheme !== 'function') return;
    Appearance.setColorScheme(preference === 'system' ? 'unspecified' : preference);
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPref(next);
    AsyncStorage.setItem(STORAGE_KEYS.theme, next).catch(() => undefined);
  }, []);

  const scheme: Scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const value = useMemo(
    () => ({ scheme, c: scheme === 'dark' ? darkColors : lightColors, preference, setPreference }),
    [scheme, preference, setPreference]
  );
  if (!ready) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}
