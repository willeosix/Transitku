import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { SHEET_ANIM_MS, SHEET_SNAP_VELOCITY, SHEET_TAP_SLOP } from '../config/constants';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import { TOUCH } from '../theme/tokens';

interface DraggableSheetProps {
  /** Height when pulled down: only the top of the content shows. */
  collapsedHeight: number;
  /** Height when open (the content scrolls inside). */
  expandedHeight: number;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/** Bottom sheet over the map with two positions. Drag the handle, or tap it to switch. */
export function DraggableSheet({
  collapsedHeight,
  expandedHeight,
  expanded,
  onExpandedChange,
  style,
  children,
}: DraggableSheetProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const reduceMotion = useReduceMotion();
  const height = useRef(new Animated.Value(expanded ? expandedHeight : collapsedHeight)).current;
  const startHeight = useRef(0);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  useEffect(() => {
    const to = expanded ? expandedHeight : collapsedHeight;
    if (reduceMotion) {
      height.setValue(to);
      return;
    }
    Animated.timing(height, { toValue: to, duration: SHEET_ANIM_MS, useNativeDriver: false }).start();
  }, [expanded, expandedHeight, collapsedHeight, reduceMotion, height]);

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
          const next = Math.min(expandedHeight, Math.max(collapsedHeight, startHeight.current - g.dy));
          height.setValue(next);
        },
        onPanResponderRelease: (_e, g) => {
          let open: boolean;
          if (Math.abs(g.dy) <= SHEET_TAP_SLOP) open = !expandedRef.current;
          else if (Math.abs(g.vy) > SHEET_SNAP_VELOCITY) open = g.vy < 0;
          else open = startHeight.current - g.dy > (collapsedHeight + expandedHeight) / 2;
          if (open === expandedRef.current) {
            // Same position: settle back without waiting for a prop change.
            Animated.timing(height, {
              toValue: open ? expandedHeight : collapsedHeight,
              duration: reduceMotion ? 0 : SHEET_ANIM_MS,
              useNativeDriver: false,
            }).start();
          }
          onExpandedChange(open);
        },
      }),
    [collapsedHeight, expandedHeight, height, onExpandedChange, reduceMotion]
  );

  return (
    <Animated.View style={[styles.sheet, { backgroundColor: c.surface, height }, style]}>
      <View
        {...pan.panHandlers}
        style={styles.handleZone}
        accessible
        accessibilityRole="button"
        accessibilityLabel={expanded ? t('map.sheetCollapse') : t('map.sheetExpand')}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => onExpandedChange(!expanded)}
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
