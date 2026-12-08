import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { Icon, IconName } from '../icons/Icon';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { CrowdStatus } from '../types/transit';
import { T } from './T';

const ICON: Record<CrowdStatus, IconName> = {
  GREEN: 'penumpang-longgar',
  YELLOW: 'penumpang-sedang',
  RED: 'penumpang-padat',
};

export function useCrowdColors(status: CrowdStatus) {
  const { c } = useTheme();
  return {
    GREEN: { text: c.crowdLowText, bg: c.crowdLowBg },
    YELLOW: { text: c.crowdMidText, bg: c.crowdMidBg },
    RED: { text: c.crowdHighText, bg: c.crowdHighBg },
  }[status];
}

interface CrowdChipProps {
  status: CrowdStatus;
  percent?: number;
  /** "chip" has a tinted background (hero, sheets); "inline" is for rows. */
  kind?: 'chip' | 'inline';
  /** Custom word, e.g. the report level words. */
  word?: string;
}

/** Icon + word + percentage. Colour is never the only signal. */
export function CrowdChip({ status, percent, kind = 'inline', word }: CrowdChipProps) {
  const { t } = useI18n();
  const colors = useCrowdColors(status);
  const label = word ?? t(`crowd.${status}`);
  const hasPercent = typeof percent === 'number' && Number.isFinite(percent);
  return (
    <View
      style={[styles.row, kind === 'chip' && [styles.chip, { backgroundColor: colors.bg }]]}
      accessible
      accessibilityLabel={
        hasPercent ? t('crowd.a11y', { level: label, percent: Math.round(percent!) }) : label
      }
    >
      <Icon name={ICON[status]} size={24} />
      <T variant="secondaryStrong" style={{ color: colors.text }}>{label}</T>
      {hasPercent ? (
        <T variant="secondary" color="text2" tabular style={kind === 'chip' && { color: colors.text }}>
          {Math.round(percent!)}%
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  // No inner wrap: inside a wrapping parent row Yoga measured the chip too narrow and split it.
  chip: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, alignSelf: 'flex-start', flexWrap: 'nowrap' },
});
