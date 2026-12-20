import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { InternalAxiosRequestConfig } from 'axios';
import { API_TIMEOUT_MS, STORAGE_KEYS } from '../config/constants';
import type { Translate } from '../i18n';
import { classifyApiError } from '../logic/errors';

// Live gateway by default. For a local backend (docker compose), set
// EXPO_PUBLIC_API_BASE_URL in mobile/.env.local, e.g. http://192.168.1.10/api/v1.
// Expo inlines EXPO_PUBLIC_* at bundle time, so restart `npx expo start` after changing it.
const DEFAULT_API_BASE_URL = 'https://aglio.stei.site/api/v1';
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL).replace(
  /\/+$/,
  ''
);
// The gateway key identifies this app; it is not a secret once the APK ships (anyone can unpack it).
// It stays out of the source so it can be rotated without a code change: mobile/.env.local for
// development, an EAS environment variable for release builds. Writes are protected by the login
// token and the gateway rate limits, not by this key. Missing key: every data request gets 401,
// which the screens show as a sign-in/access error.
export const API_KEY = (process.env.EXPO_PUBLIC_API_KEY ?? '').trim();
if (__DEV__ && !API_KEY) {
  console.warn('EXPO_PUBLIC_API_KEY is not set: the gateway will answer 401. See mobile/.env.example.');
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  config.headers.set('X-API-Key', API_KEY);
  try {
    const token = await AsyncStorage.getItem(STORAGE_KEYS.authToken);
    if (token) config.headers.set('Authorization', `Bearer ${token}`);
  } catch {
    // No stored token: the request goes out with the API key only.
  }
  return config;
});

/** Plain-language message for a failed request, in the current language. */
export function getApiErrorMessage(error: unknown, t: Translate): string {
  switch (classifyApiError(error)) {
    case 'offline':
      return t('error.offline');
    case 'server':
      return t('error.server');
    case 'unauthorized':
      return t('error.unauthorized');
    case 'rate_limited':
      return t('error.rateLimited');
    case 'not_found':
      return t('error.notFound');
    case 'validation':
      // The server's own message is in one language only; the app words it itself.
      return t('error.validation');
    default:
      return t('error.unknown');
  }
}
