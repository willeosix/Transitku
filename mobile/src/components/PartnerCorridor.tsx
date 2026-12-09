import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { PARTNER_CORRIDOR_MAX } from '../config/constants';
import { usePartnerData } from '../context/PartnerDataContext';
import { useI18n } from '../i18n';
import { Icon } from '../icons/Icon';
import { spotKey, spotsAlongCorridor } from '../logic/partners';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, TOUCH } from '../theme/tokens';
import { PartnerSpot } from '../types/partner';
import { Stop } from '../types/transit';
import { T } from '../ui/T';
import { spotIcon, useSpotWords } from './PartnerParts';
import { PartnerSpotSheet } from './PartnerSpotSheet';

/**
 * "Tujuan di sepanjang koridor" (Ide 3): chips of partner spots near the corridor's stops in the
 * shown direction, best rated first; a chip opens the place sheet. Hidden when there are none,
 * including while partner data loads or when a partner is off or failing.
 */
export function CorridorDestinations({ stops }: { stops: Stop[] }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const w = useSpotWords();
  const { spots } = usePartnerData();
  const [open, setOpen] = useState<PartnerSpot | null>(null);
  const items = useMemo(() => spotsAlongCorridor(stops, spots).slice(0, PARTNER_CORRIDOR_MAX), [stops, spots]);
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <T variant="bodyStrong" accessibilityRole="header">{t('partner.corridor.title')}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map(({ spot }) => (
          <Pressable
            key={spotKey(spot)}
            accessibilityRole="button"
            accessibilityLabel={w.name(spot)}
            accessibilityHint={t('partner.openHint')}
            onPress={() => setOpen(spot)}
            style={({ pressed }) => [styles.touch, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.chip, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Icon name={spotIcon(spot)} size={24} />
              <T variant="secondaryStrong">{w.name(spot)}</T>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <PartnerSpotSheet spot={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** Trailing "n tempat" on a stop row of Detail koridor; nothing when no spot is near. */
export function StopSpotCount({ count }: { count?: number }) {
  const { t } = useI18n();
  if (!count) return null;
  return (
    <View style={styles.count}>
      <Icon name="alamat" size={24} />
      <T variant="secondary" color="text2" tabular>{t('partner.corridor.stopCount', { n: count })}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  row: { gap: spacing.sm },
  touch: { minHeight: TOUCH, justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 40,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  count: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
