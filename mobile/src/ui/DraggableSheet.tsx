import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityActionEvent, Animated, PanResponder, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { SHEET_ANIM_MS, SHEET_SNAP_VELOCITY, SHEET_TAP_SLOP } from '../config/constants';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import { TOUCH } from '../theme/tokens';

export type SheetPosition = 'collapsed' | 'expanded' | 'full';
const ORDER: SheetPosition[] = ['collapsed', 'expanded', 'full'];

interface DraggableSheetProps {
  /** Height when pulled down: only the top of the content shows. */
  collapsedHeight: number;
  /** Height when open (the content scrolls inside). */
  expandedHeight: number;
  /** Height when pulled all the way up; leave out (or not above expandedHeight) for two positions. */
  fullHeight?: number;
  position: SheetPosition;
  onPositionChange: (position: SheetPosition) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Bottom sheet over the map with up to three positions (small, open, full screen).
 * Drag the handle to the nearest position (a fast flick moves one step), or tap it to switch small and open.
 */
export function DraggableSheet({
  collapsedHeight,
  expandedHeight,
  fullHeight,
  position,
  onPositionChange,
  style,
  children,
}: DraggableSheetProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const reduceMotion = useReduceMotion();
  const hasFull = fullHeight !== undefined && fullHeight > expandedHeight;
  const heights = useMemo(
    () => ({ collapsed: collapsedHeight, expanded: expandedHeight, full: hasFull ? fullHeight! : expandedHeight }),
    [collapsedHeight, expandedHeight, fullHeight, hasFull]
  );
  const stops = useMemo(() => ORDER.filter((p) => p !== 'full' || hasFull), [hasFull]);
  const height = useRef(new Animated.Value(heights[position])).current;
  const startHeight = useRef(0);
  const positionRef = useRef(position);
  positionRef.current = position;

  const animateTo = (to: number) => {
    if (reduceMotion) height.setValue(to);
    else Animated.timing(height, { toValue: to, duration: SHEET_ANIM_MS, useNativeDriver: false }).start();
  };

  useEffect(() => {
    animateTo(heights[position]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position, heights, reduceMotion]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > SHEET_TAP_SLOP,
        onPanResponderGrant: () => {
          height.stopAnimation((value) => {
            startHeight.current = value;
          });
        },
        onPanResponderMove: (_e, g) => {
          const max = heights[stops[stops.length - 1]];
          height.setValue(Math.min(max, Math.max(collapsedHeight, startHeight.current - g.dy)));
        },
        onPanResponderRelease: (_e, g) => {
          const current = positionRef.current;
          let next: SheetPosition;
          if (Math.abs(g.dy) <= SHEET_TAP_SLOP) {
            next = current === 'collapsed' ? 'expanded' : current === 'full' ? 'expanded' : 'collapsed';
          } else if (Math.abs(g.vy) > SHEET_SNAP_VELOCITY) {
            const i = stops.indexOf(current);
            next = stops[Math.max(0, Math.min(stops.length - 1, i + (g.vy < 0 ? 1 : -1)))];
          } else {
            const at = startHeight.current - g.dy;
            next = stops.reduce((best, p) => (Math.abs(heights[p] - at) < Math.abs(heights[best] - at) ? p : best), stops[0]);
          }
          // Same position: settle back without waiting for a prop change.
          if (next === current) animateTo(heights[next]);
          onPositionChange(next);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [collapsedHeight, heights, stops, height, onPositionChange, reduceMotion]
  );

  const onAction = (e: AccessibilityActionEvent) => {
    const i = stops.indexOf(position);
    if (e.nativeEvent.actionName === 'increment' && i < stops.length - 1) onPositionChange(stops[i + 1]);
    if (e.nativeEvent.actionName === 'decrement' && i > 0) onPositionChange(stops[i - 1]);
    if (e.nativeEvent.actionName === 'activate') onPositionChange(position === 'collapsed' ? 'expanded' : 'collapsed');
  };

  return (
    <Animated.View style={[styles.sheet, { backgroundColor: c.surface, height }, style]}>
      <View
        {...pan.panHandlers}
        style={styles.handleZone}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={position === 'collapsed' ? t('map.sheetExpand') : t('map.sheetCollapse')}
        accessibilityActions={[{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
      >
        <View style={[styles.handle, { backgroundColor: c.border }]} />
      </View>
      <View style={styles.body}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: { overflow: 'hidden' },
  // Full-width strip so the small handle is easy to grab; content starts right below it.
  handleZone: { height: TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 32, height: 4, borderRadius: 2 },
  body: { flex: 1 },
});
