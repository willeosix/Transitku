import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { STORAGE_KEYS } from '../config/constants';
import { en } from './en';
import { id, StringKey } from './id';
import { interpolate } from './interpolate';

export type Language = 'id' | 'en';
export type { StringKey };

const dictionaries: Record<Language, Record<StringKey, string>> = { id, en };

export function translate(lang: Language, key: StringKey, params?: Record<string, string | number>): string {
  return interpolate(dictionaries[lang][key] ?? dictionaries.id[key] ?? key, params);
}

/** Indonesian unless the phone's first language is English. */
export function systemLanguage(): Language {
  try {
    const code = getLocales()[0]?.languageCode;
    return code === 'en' ? 'en' : 'id';
  } catch {
    return 'id';
  }
}

export type Translate = (key: StringKey, params?: Record<string, string | number>) => string;

interface I18nValue {
  lang: Language;
  /** BCP 47 locale for number and date formatting. */
  locale: string;
  t: Translate;
  setLanguage: (lang: Language) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>(systemLanguage);
  // Wait for the saved choice so the first screen does not flash in the system language.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEYS.language)
      .then((stored) => {
        if (stored === 'id' || stored === 'en') setLang(stored);
      })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLang(next);
    AsyncStorage.setItem(STORAGE_KEYS.language, next).catch(() => undefined);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      locale: lang === 'id' ? 'id-ID' : 'en-GB',
      t: (key, params) => translate(lang, key, params),
      setLanguage,
    }),
    [lang, setLanguage]
  );

  if (!ready) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
