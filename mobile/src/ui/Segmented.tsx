import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { T } from './T';

interface Option<K extends string> {
  key: K;
  label: string;
}

interface SegmentedProps<K extends string> {
  options: Option<K>[];
  value: K;
  onChange: (key: K) => void;
  /** Accessibility label of the whole control. */
  label: string;
}

/**
 * Segmented filter: options start at their label width and share the rest of the row, so longer words
 * fit at 360 wide and wrap at large font sizes. Selected = soft fill and bold text, announced as selected.
 */
export function Segmented<K extends string>({ options, value, onChange, label }: SegmentedProps<K>) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.box, { borderColor: c.border }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [styles.option, on && { backgroundColor: c.primarySoft }, pressed && !on && { opacity: 0.7 }]}
          >
            <T variant={on ? 'secondaryStrong' : 'secondary'} style={{ color: on ? c.onPrimarySoft : c.text }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    padding: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  // 40 high inside the 4 padding: a 48 row. Options grow to share the leftover width, so the row is filled
  // edge to edge while a longer label still gets more room.
  option: {
    flexGrow: 1,
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    justifyContent: 'center',
  },
});
