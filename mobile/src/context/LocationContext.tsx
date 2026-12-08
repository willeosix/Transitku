import * as Location from 'expo-location';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { isWithinBandung, LatLng } from '../logic/geo';

/**
 * unknown: not checked yet. undetermined: never asked (show the in-app explanation first).
 * denied: refused; `canAskAgain` false means only the phone settings can change it.
 */
export type PermissionState = 'unknown' | 'undetermined' | 'granted' | 'denied';
export type FixState = 'idle' | 'locating' | 'found' | 'error';

interface LocationValue {
  permission: PermissionState;
  canAskAgain: boolean;
  fix: FixState;
  position: LatLng | null;
  /** Android says the position comes from a mock location app. Sent with reports; the server lowers their trust. */
  mocked: boolean;
  /** Accuracy radius of `position` in meters; null when the device does not say. */
  accuracyM: number | null;
  inBandung: boolean;
  /** Shows the system prompt, or opens the phone settings when the prompt can no longer appear. */
  requestPermission: () => Promise<void>;
  refreshPosition: () => Promise<void>;
}

const LocationContext = createContext<LocationValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [permission, setPermission] = useState<PermissionState>('unknown');
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [fix, setFix] = useState<FixState>('idle');
  const [position, setPosition] = useState<LatLng | null>(null);
  const [mocked, setMocked] = useState(false);
  const [accuracyM, setAccuracyM] = useState<number | null>(null);
  const permissionRef = useRef<PermissionState>('unknown');

  // Android asks once to turn on improved accuracy. After the user declines, ask the GPS directly
  // instead of showing that dialog on every refresh.
  const accuracyDialogDeclined = useRef(false);

  const refreshPosition = useCallback(async () => {
    setFix('locating');
    try {
      let current: Location.LocationObject;
      try {
        current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          mayShowUserSettingsDialog: !accuracyDialogDeclined.current,
        });
      } catch (firstError) {
        if (accuracyDialogDeclined.current) throw firstError;
        accuracyDialogDeclined.current = true;
        current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
          mayShowUserSettingsDialog: false,
        });
      }
      setPosition({ latitude: current.coords.latitude, longitude: current.coords.longitude });
      setMocked(current.mocked === true);
      setAccuracyM(current.coords.accuracy ?? null);
      setFix('found');
    } catch {
      // A fresh fix can fail indoors or when the phone's location settings are declined; a recent known
      // position is still good enough to pick the nearest stop.
      try {
        const last = await Location.getLastKnownPositionAsync();
        if (last) {
          setPosition({ latitude: last.coords.latitude, longitude: last.coords.longitude });
          setMocked(last.mocked === true);
          setAccuracyM(last.coords.accuracy ?? null);
          setFix('found');
          return;
        }
      } catch {
        // Fall through to the error state below.
      }
      setFix('error');
    }
  }, []);

  const readPermission = useCallback(async () => {
    try {
      const result = await Location.getForegroundPermissionsAsync();
      setCanAskAgain(result.canAskAgain);
      const next: PermissionState =
        result.status === 'granted' ? 'granted' : result.status === 'denied' ? 'denied' : 'undetermined';
      const previous = permissionRef.current;
      permissionRef.current = next;
      setPermission(next);
      if (next === 'granted' && previous !== 'granted') refreshPosition();
    } catch {
      setPermission('undetermined');
    }
  }, [refreshPosition]);

  // Only reads the permission at launch; the prompt appears when the user asks for it.
  useEffect(() => {
    readPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') readPermission();
    });
    return () => sub.remove();
  }, [readPermission]);

  const requestPermission = useCallback(async () => {
    if (permission === 'denied' && !canAskAgain) {
      await Linking.openSettings();
      return;
    }
    const result = await Location.requestForegroundPermissionsAsync();
    setCanAskAgain(result.canAskAgain);
    if (result.status === 'granted') {
      permissionRef.current = 'granted';
      setPermission('granted');
      await refreshPosition();
    } else {
      permissionRef.current = 'denied';
      setPermission('denied');
    }
  }, [permission, canAskAgain, refreshPosition]);

  const value = useMemo<LocationValue>(
    () => ({
      permission,
      canAskAgain,
      fix,
      position,
      mocked,
      accuracyM,
      inBandung: position ? isWithinBandung(position) : true,
      requestPermission,
      refreshPosition,
    }),
    [permission, canAskAgain, fix, position, mocked, accuracyM, requestPermission, refreshPosition]
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationValue {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocation must be used inside LocationProvider');
  return ctx;
}
