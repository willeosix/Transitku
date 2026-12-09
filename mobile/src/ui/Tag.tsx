import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { Icon, IconName } from '../icons/Icon';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { Sheet } from './Sheet';
import { T } from './T';

export type TagKind = 'estimate' | 'sample' | 'live' | 'offline' | 'outage' | 'noGps';

const ICON: Partial<Record<TagKind, IconName>> = {
  estimate: 'status-perkiraan',
  sample: 'status-contoh',
  live: 'status-live',
  offline: 'state-offline',
  outage: 'state-gangguan',
  noGps: 'state-gps-off',
};

interface TagProps {
  kind: TagKind;
  /** On the blue header band (Live tag uses a light chip there). */
  onHeader?: boolean;
  small?: boolean;
}

/**
 * Status tags that tell the truth: dashed outline = uncertain value (Contoh, Tanpa GPS).
 * "Perkiraan" is a round i button (decisions.md 2026-12-09) that opens how the value is estimated.
 */
export function Tag({ kind, onHeader, small }: TagProps) {
  const { c, scheme } = useTheme();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const label = {
    estimate: t('common.estimate'),
    sample: t('common.sample'),
    live: t('common.live'),
    offline: t('common.offline'),
    outage: t('common.outage'),
    noGps: t('reports.noGps'),
  }[kind];
  const dashed = kind === 'estimate' || kind === 'sample' || kind === 'noGps';
  const look = {
    estimate: { bg: 'transparent', fg: c.text, border: c.text2 },
    sample: { bg: 'transparent', fg: c.text, border: c.text2 },
    noGps: { bg: 'transparent', fg: c.text2, border: c.text2 },
    live: onHeader
      ? { bg: scheme === 'dark' ? c.crowdLowBg : '#E3F2E8', fg: scheme === 'dark' ? c.crowdLowText : '#1E7B46', border: 'transparent' }
      : { bg: c.crowdLowBg, fg: c.crowdLowText, border: 'transparent' },
    offline: { bg: c.neutralTag, fg: c.onNeutralTag, border: 'transparent' },
    outage: { bg: c.crowdHighBg, fg: c.crowdHighText, border: 'transparent' },
  }[kind];
  const body = (
    <View
      style={[
        styles.tag,
        small && styles.small,
        { backgroundColor: look.bg, borderColor: look.border, borderStyle: dashed ? 'dashed' : 'solid' },
      ]}
    >
      {ICON[kind] ? <Icon name={ICON[kind]!} size={small ? 16 : 24} variant={kind === 'live' && onHeader ? 'light' : undefined} /> : null}
      <T variant={small ? 'label' : 'secondary'} style={{ color: look.fg }}>{label}</T>
    </View>
  );
  if (kind !== 'estimate') return <View accessible accessibilityLabel={label}>{body}</View>;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('estimate.a11y')}
        accessibilityHint={t('estimate.body')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.info, pressed && { opacity: 0.6 }]}
      >
        <Icon name="info" size={24} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('estimate.title')} closeButton>
        <T variant="body" color="text" style={styles.sheetBody}>{t('estimate.body')}</T>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  small: { paddingVertical: 2 },
  // 24 visual in a 48 touch target.
  info: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { lineHeight: 24 },
});
