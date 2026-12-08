import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Tabs } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StringKey, useI18n } from '../../src/i18n';
import { Icon, IconName } from '../../src/icons/Icon';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing } from '../../src/theme/tokens';
import { T } from '../../src/ui/T';

const TABS: Record<string, { icon: IconName; label: StringKey }> = {
  index: { icon: 'nav-beranda-bar', label: 'tab.home' },
  map: { icon: 'nav-peta-bar', label: 'tab.map' },
  reports: { icon: 'nav-laporan-bar', label: 'tab.reports' },
  account: { icon: 'nav-akun-bar', label: 'tab.account' },
};

/** Navbar: 4 tabs, icon 24 + label 12, active pill 64x32 (design-system section 4). */
function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: insets.bottom + spacing.sm }]}
      accessibilityRole="tablist"
    >
      {state.routes.map((route, index) => {
        const tab = TABS[route.name];
        if (!tab) return null;
        const focused = state.index === index;
        const label = t(tab.label);
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigateToTab(route.key);
            }}
            style={styles.item}
          >
            <View style={[styles.pill, focused && { backgroundColor: c.primarySoft }]}>
              <Icon name={tab.icon} size={24} />
            </View>
            <T
              variant="label"
              numberOfLines={1}
              style={{ color: focused ? c.text : c.text2, fontWeight: focused ? '600' : '500' }}
            >
              {label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, animation: 'fade' }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="reports" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: spacing.sm },
  item: { flex: 1, alignItems: 'center', gap: spacing.xs, minHeight: 56 },
  pill: { width: 64, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
