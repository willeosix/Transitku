import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '../config/constants';
import { AuthUser, LoginPayload, LoginResponse, RegisterPayload } from '../types/transit';
import { api } from './api';

export interface StoredAuth {
  token: string | null;
  user: AuthUser | null;
  favoriteCorridors: string[];
}

export async function loginUser(payload: LoginPayload): Promise<LoginResponse> {
  const response = await api.post<LoginResponse>('/auth/login', {
    identity: payload.identity.trim(),
    password: payload.password,
  });
  const { token, record } = response.data;
  const favorites = Array.isArray(record.favorite_corridors) ? record.favorite_corridors : [];
  await Promise.all([
    AsyncStorage.setItem(STORAGE_KEYS.authToken, token),
    AsyncStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(record)),
    AsyncStorage.setItem(STORAGE_KEYS.favoriteCorridors, JSON.stringify(favorites)),
  ]);
  return { token, record };
}

export async function registerUser(payload: RegisterPayload): Promise<AuthUser> {
  const response = await api.post<AuthUser>('/auth/register', {
    name: payload.name.trim(),
    email: payload.email.trim(),
    password: payload.password,
    passwordConfirm: payload.passwordConfirm,
    favorite_corridors: [],
  });
  return response.data;
}

/** Signing out also clears the account's favourites from this phone; they stay on the server. */
export async function logoutUser(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.authToken,
    STORAGE_KEYS.authUser,
    STORAGE_KEYS.favoriteCorridors,
  ]);
}

/** Saves locally first, then on the server when signed in. Returns false when the server save failed. */
export async function saveFavoriteCorridors(ids: string[], user?: AuthUser | null): Promise<boolean> {
  await AsyncStorage.setItem(STORAGE_KEYS.favoriteCorridors, JSON.stringify(ids));
  if (!user?.id) return true;
  try {
    const updated = await api.patch<AuthUser>(`/users/${encodeURIComponent(user.id)}`, {
      favorite_corridors: ids,
    });
    await AsyncStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(updated.data));
    return true;
  } catch {
    return false;
  }
}

export async function getStoredAuth(): Promise<StoredAuth> {
  try {
    const [token, rawUser, rawFavorites] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.authToken),
      AsyncStorage.getItem(STORAGE_KEYS.authUser),
      AsyncStorage.getItem(STORAGE_KEYS.favoriteCorridors),
    ]);
    let favoriteCorridors: string[] = [];
    if (rawFavorites) {
      const parsed: unknown = JSON.parse(rawFavorites);
      if (Array.isArray(parsed)) favoriteCorridors = parsed.filter((x): x is string => typeof x === 'string');
    }
    if (!token || !rawUser) return { token: null, user: null, favoriteCorridors };
    const user = JSON.parse(rawUser) as AuthUser;
    if (favoriteCorridors.length === 0 && Array.isArray(user.favorite_corridors)) {
      favoriteCorridors = user.favorite_corridors;
    }
    return { token, user, favoriteCorridors };
  } catch {
    return { token: null, user: null, favoriteCorridors: [] };
  }
}
