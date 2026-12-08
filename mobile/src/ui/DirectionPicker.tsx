import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { noBreakHyphens } from '../logic/format';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, TOUCH } from '../theme/tokens';
import { T } from './T';

/** Both directions side by side, named by terminal, so the user never has to guess which way "swap" goes. */
export function DirectionPicker({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (toward: string) => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  if (options.length < 2) return null;
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t('direction.label')}>
      {options.map((toward) => {
        const selected = toward === value;
        return (
          <Pressable
            key={toward}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(toward)}
            style={({ pressed }) => [
              styles.option,
              selected
                ? { backgroundColor: c.primarySoft, borderColor: c.primary, borderWidth: 2 }
                : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
              pressed && styles.pressed,
            ]}
          >
            <T variant="secondaryStrong" style={[styles.text, { color: selected ? c.onPrimarySoft : c.text }]}>
              {t('direction.to', { toward: noBreakHyphens(toward) })}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  option: {
    flex: 1,
    minHeight: TOUCH,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
});
