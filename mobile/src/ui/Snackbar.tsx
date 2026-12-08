import React, { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { SNACKBAR_MS } from '../config/constants';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, TOUCH } from '../theme/tokens';
import { T } from './T';

interface SnackbarProps {
  message: string | null;
  onHide: () => void;
  action?: { label: string; onPress: () => void };
  /** Solid-ring check: the action is confirmed (dashed outlines mean uncertain values). */
  check?: boolean;
  bottom?: number;
}

export function Snackbar({ message, onHide, action, check, bottom = spacing.lg }: SnackbarProps) {
  const { c } = useTheme();
  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(onHide, SNACKBAR_MS);
    return () => clearTimeout(timer);
  }, [message, onHide]);
  if (!message) return null;
  return (
    <View style={[styles.bar, { backgroundColor: c.snackbar, bottom }]} accessibilityLiveRegion="polite">
      {check ? (
        <Svg width={24} height={24} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={10} stroke={c.onSnackbar} strokeWidth={2} fill="none" />
          <Path d="M7.5 12.5l3 3 6-6.5" stroke={c.onSnackbar} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
      <T variant="secondary" style={[styles.text, { color: c.onSnackbar }]}>{message}</T>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={() => {
            action.onPress();
            onHide();
          }}
          style={styles.action}
        >
          <T variant="secondaryStrong" style={{ color: c.snackbarAction }}>{action.label}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    borderRadius: radius.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  text: { flex: 1, paddingVertical: spacing.md },
  action: { minHeight: TOUCH, minWidth: TOUCH, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center' },
});
