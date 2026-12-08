import React from 'react';
import { StyleSheet, View } from 'react-native';
import { isHexColor, operatorOf, plateTextColor } from '../logic/plate';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { Corridor } from '../types/transit';
import { T } from './T';

/** Plate text for labels and accessibility: "MJT K2". */
export function plateLabel(corridor?: Pick<Corridor, 'name' | 'code'> | null): string {
  if (!corridor) return '';
  return `${operatorOf(corridor)} ${corridor.code}`;
}

function usePlateColors(corridor?: Pick<Corridor, 'name' | 'color'> | null) {
  const { c } = useTheme();
  const operator = operatorOf(corridor);
  const fill = operator === 'TMB' ? c.tmbPlate : isHexColor(corridor?.color) ? corridor!.color! : c.primary;
  return { fill, text: plateTextColor(fill, '#FFFFFF', '#0A1430') };
}

/** Two-line plate: operator 12/600 over code 16/600, 44 high, r12. Operator is always shown. */
export function Plate({ corridor }: { corridor?: Corridor | null }) {
  const { fill, text } = usePlateColors(corridor);
  return (
    <View
      style={[styles.plate, { backgroundColor: fill }]}
      accessible
      accessibilityLabel={plateLabel(corridor)}
    >
      <T variant="label" style={[styles.operator, { color: text }]}>{operatorOf(corridor)}</T>
      <T variant="bodyStrong" style={[styles.code, { color: text }]} numberOfLines={1}>
        {corridor?.code ?? ''}
      </T>
    </View>
  );
}

/** One-line chip "MJT K2" for report rows and map markers. */
export function PlateChip({ corridor }: { corridor?: Corridor | null }) {
  const { fill, text } = usePlateColors(corridor);
  return (
    <View style={[styles.chip, { backgroundColor: fill }]}>
      <T variant="label" style={{ color: text }}>{plateLabel(corridor)}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  plate: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  operator: { letterSpacing: 0.5, lineHeight: 14 },
  code: { lineHeight: 20 },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
});
