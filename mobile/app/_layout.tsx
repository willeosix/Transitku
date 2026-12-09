import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/context/AuthContext';
import { LiveDataProvider } from '../src/context/LiveDataContext';
import { LocationProvider } from '../src/context/LocationContext';
import { MyStopProvider } from '../src/context/MyStopContext';
import { PartnerDataProvider } from '../src/context/PartnerDataContext';
import { MyShelterProvider } from '../src/hooks/useMyShelter';
import { I18nProvider } from '../src/i18n';
import { ThemeProvider, useTheme } from '../src/theme/ThemeContext';

function RootStack() {
  const { c, scheme } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="corridor/[id]" />
        <Stack.Screen name="report/new" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <MyStopProvider>
              <LocationProvider>
                <LiveDataProvider>
                  <PartnerDataProvider>
                    <MyShelterProvider>
                      <RootStack />
                    </MyShelterProvider>
                  </PartnerDataProvider>
                </LiveDataProvider>
              </LocationProvider>
            </MyStopProvider>
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
