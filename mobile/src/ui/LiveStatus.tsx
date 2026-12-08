import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveData } from '../context/LiveDataContext';
import { Translate, useI18n } from '../i18n';
import { isStale } from '../logic/dataAge';
import { ageParts } from '../logic/format';
import { useTheme } from '../theme/ThemeContext';
import { spacing } from '../theme/tokens';
import { HealthStatus } from '../types/transit';
import { Tag } from './Tag';
import { T } from './T';

export function ageText(t: Translate, seconds: number | null, short = false): string {
  if (seconds === null) return '';
  const { unit, value } = ageParts(seconds);
  return t(`age.${short ? 'short.' : ''}${unit}` as Parameters<Translate>[0], { n: value });
}

export function clockText(date: Date | null, locale: string): string {
  if (!date) return '';
  return date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

/**
 * Live tag + age of the newest bus update. Older than the threshold: no Live tag, plain warning,
 * buses stay visible. Errors show Offline or Gangguan with the time of the last attempt.
 */
export function LiveStatus({ onHeader, short }: { onHeader?: boolean; short?: boolean }) {
  const { liveState, errorKind, dataAge, lastAttempt } = useLiveData();
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const textColor = onHeader ? c.headerText2 : c.text2;
  if (liveState === 'error') {
    const offline = errorKind === 'offline';
    return (
      <View style={styles.row}>
        <Tag kind={offline ? 'offline' : 'outage'} small={short} />
        <T variant="secondary" style={{ color: textColor, flexShrink: 1 }}>
          {offline ? t('error.offline') : t('common.lastAttempt', { time: clockText(lastAttempt, locale) })}
        </T>
      </View>
    );
  }
  const stale = isStale(dataAge);
  return (
    <View style={styles.row}>
      {stale ? null : <Tag kind="live" onHeader={onHeader} small={short} />}
      <T variant="secondary" style={{ color: textColor, flexShrink: 1 }} tabular>
        {stale ? `${t('age.stale')}. ${ageText(t, dataAge)}` : short ? ageText(t, dataAge, true) : ageText(t, dataAge)}
      </T>
    </View>
  );
}

export function healthMessage(t: Translate, status: HealthStatus): string | null {
  if (status === 'stale') return t('health.stale');
  if (status === 'no_data') return t('health.noData');
  if (status === 'down') return t('health.down');
  return null;
}

/** Outage banner from /health. A complement to per-request errors, not a replacement. */
export function HealthBanner() {
  const { health, liveState } = useLiveData();
  const { t } = useI18n();
  const { c } = useTheme();
  const message = liveState === 'error' ? null : healthMessage(t, health);
  if (!message) return null;
  return (
    <View
      style={[styles.banner, { backgroundColor: c.crowdMidBg }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <T variant="secondary" style={{ color: c.crowdMidText, flex: 1 }}>{message}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  banner: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: 12, flexDirection: 'row' },
});
