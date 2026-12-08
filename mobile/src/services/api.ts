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
export const API_KEY = 'transitku-637e9facc71d864b';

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
