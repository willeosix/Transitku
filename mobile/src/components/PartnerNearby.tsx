import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PARTNER_NEARBY_MAX } from '../config/constants';
import { usePartnerData } from '../context/PartnerDataContext';
import { useI18n } from '../i18n';
import { LatLng } from '../logic/geo';
import { nearbySpotsForStop, spotKey } from '../logic/partners';
import { radius, spacing } from '../theme/tokens';
import { PartnerSpot } from '../types/partner';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { T, TextVariant } from '../ui/T';
import { PartnerSpotRow } from './PartnerParts';
import { PartnerSpotSheet } from './PartnerSpotSheet';
import { DividerRow } from './Rows';

interface NearbyProps {
  stop: LatLng;
  max?: number;
  /** Section heading size: "title" on Beranda, "bodyStrong" inside the Peta stop sheet. */
  headingVariant?: TextVariant;
  /** Shown as "Lihat semua di Peta" when more spots are near than the rows shown (Beranda). */
  onSeeAll?: () => void;
}

/**
 * "Sekitar halte ini": partner spots around a stop. Hidden when there is nothing to show,
 * including when a partner is off or failing (the core app never shows a partner error).
 */
export function PartnerNearbySection({ stop, max = PARTNER_NEARBY_MAX, headingVariant = 'title', onSeeAll }: NearbyProps) {
  const { t } = useI18n();
  const { spots, loading } = usePartnerData();
  const [open, setOpen] = useState<PartnerSpot | null>(null);
  const all = useMemo(() => nearbySpotsForStop(stop, spots, spots.length), [stop, spots]);
  const items = all.slice(0, max);
  // Skeleton only on the first load; a reload keeps the rows already shown.
  const firstLoad = loading && spots.length === 0;
  if (!firstLoad && items.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <T variant={headingVariant} accessibilityRole="header">{t('partner.nearby.title')}</T>
        <T variant="secondary" color="text2">{t('partner.nearby.source')}</T>
      </View>
      {firstLoad ? (
        <View>
          {[0, 1, 2].map((i) => (
            <DividerRow key={i} last={i === 2}>
              <Skeleton width={48} height={48} radius={radius.md} />
              <View style={styles.skeletonBody}>
                <Skeleton width="70%" height={16} />
                <Skeleton width="55%" height={16} />
                <Skeleton width="40%" height={16} />
              </View>
            </DividerRow>
          ))}
        </View>
      ) : (
        <View>
          {items.map((item, i) => (
            <PartnerSpotRow key={spotKey(item.spot)} item={item} last={i === items.length - 1} onPress={() => setOpen(item.spot)} />
          ))}
        </View>
      )}
      {onSeeAll && !firstLoad && all.length > items.length ? (
        <Button kind="text" label={t('partner.nearby.all')} onPress={onSeeAll} />
      ) : null}
      <PartnerSpotSheet spot={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  head: { gap: spacing.xs },
  skeletonBody: { flex: 1, gap: spacing.sm },
});
