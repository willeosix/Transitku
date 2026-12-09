import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { Icon, IconName } from '../icons/Icon';
import { distanceParts, noBreakHyphens } from '../logic/format';
import { formatCostRange, formatRating, hasStory, spotDisplayName, SpotDistance, SpotSearchResult } from '../logic/partners';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { PartnerCategory, PartnerSpot } from '../types/partner';
import { Corridor } from '../types/transit';
import { PlateChip } from '../ui/Plate';
import { T } from '../ui/T';
import { DividerRow } from './Rows';

const CATEGORY_ICON: Record<PartnerCategory, IconName> = {
  alam: 'kat-alam',
  sejarah: 'kat-sejarah',
  kuliner: 'kat-kuliner',
  'seni-budaya': 'kat-seni-budaya',
  hiburan: 'kat-hiburan',
  makanan: 'kat-makanan',
  kerajinan: 'kat-kerajinan',
  fesyen: 'kat-fesyen',
  legenda: 'cerita',
  lainnya: 'alamat',
};

export const categoryIcon = (category: PartnerCategory): IconName => CATEGORY_ICON[category];

/** LokaCerita points use the story icon; places use their category icon. */
export function spotIcon(spot: PartnerSpot): IconName {
  return spot.source === 'lokacerita' ? 'cerita' : CATEGORY_ICON[spot.category];
}

/** The detailed category drawing (48 canvas) for tiles; "lainnya" has none and keeps the pin glyph. */
function spotTileIcon(spot: PartnerSpot): IconName {
  const small = spotIcon(spot);
  return small === 'alamat' ? small : (`${small}-48` as IconName);
}

/** Category tile: 48 with a 40 drawing in rows, 56 with a 48 drawing in the place sheet header. */
export function CategoryTile({ spot, large }: { spot: PartnerSpot; large?: boolean }) {
  const { c } = useTheme();
  const size = large ? 56 : 48;
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: c.primarySoft }]}>
      <Icon name={spotTileIcon(spot)} size={large ? 48 : 40} />
    </View>
  );
}

/** Icon and text, no border: category and source read as information, not as a button. */
export function PlainMeta({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.meta}>
      <Icon name={icon} size={24} />
      <T variant="secondary" color="text2" style={styles.metaText}>{text}</T>
    </View>
  );
}

export function SpotTag({ label, icon, kind = 'soft' }: { label: string; icon?: IconName; kind?: 'soft' | 'line' }) {
  const { c } = useTheme();
  const look =
    kind === 'soft'
      ? { backgroundColor: c.primarySoft, borderColor: c.primarySoft, color: c.onPrimarySoft }
      : { backgroundColor: c.surface, borderColor: c.border, color: c.text };
  return (
    <View style={[styles.tag, icon && styles.tagWithIcon, { backgroundColor: look.backgroundColor, borderColor: look.borderColor }]}>
      {icon ? <Icon name={icon} size={24} /> : null}
      <T variant="secondary" style={{ color: look.color, fontWeight: '500' }}>{label}</T>
    </View>
  );
}

const capitalize = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

/** Words for a spot shared by rows and the sheet, in the current language. */
export function useSpotWords() {
  const { t, lang, locale } = useI18n();
  return useMemo(
    () => ({
      name: (spot: PartnerSpot) => spotDisplayName(spot, lang),
      category: (spot: PartnerSpot) => t(`partner.category.${spot.category}`),
      categoryTitle: (spot: PartnerSpot) => capitalize(t(`partner.category.${spot.category}`)),
      /** "Aktivitas sejarah" for a place, "Titik cerita LokaCerita, Sejarah" for a story point. */
      kind: (spot: PartnerSpot) => {
        if (spot.source === 'lokacerita') return `${t('partner.storyPoint')}, ${capitalize(t(`partner.category.${spot.category}`))}`;
        const category = t(`partner.category.${spot.category}`);
        return spot.placeType
          ? t('partner.typeCategory', { type: t(`partner.type.${spot.placeType}`), category })
          : capitalize(category);
      },
      cost: (spot: PartnerSpot) => formatCostRange(spot.costMin, spot.costMax, locale, t),
      rating: (score: number) => formatRating(score, locale),
      walk: (walkMin: number, distanceM: number) => {
        const parts = distanceParts(distanceM / 1000, locale);
        return t('partner.walk', { min: walkMin, distance: parts ? `${parts.value} ${parts.unit}` : '' });
      },
      storyRadius: (spot: PartnerSpot) => spot.geofenceRadiusM ?? spot.story?.radiusM,
    }),
    [t, lang, locale]
  );
}

function Meta({ icon, text, strong }: { icon: IconName; text: string; strong?: boolean }) {
  return (
    <View style={styles.meta}>
      <Icon name={icon} size={24} />
      <T variant={strong ? 'secondaryStrong' : 'secondary'} color={strong ? 'text' : 'text2'} tabular>{text}</T>
    </View>
  );
}

/** Flat row: category tile, name, kind and cost, walk and rating, tags; opens the place sheet. */
export function PartnerSpotRow({ item, last, onPress }: { item: SpotDistance; last?: boolean; onPress: () => void }) {
  const { t } = useI18n();
  const w = useSpotWords();
  const { spot } = item;
  const cost = w.cost(spot);
  const radiusM = w.storyRadius(spot);
  return (
    <DividerRow last={last} onPress={onPress} accessibilityLabel={`${w.name(spot)}, ${w.walk(item.walkMin, item.distanceM)}`}>
      <CategoryTile spot={spot} />
      <View style={styles.rowBody}>
        <T variant="body" style={styles.name}>{w.name(spot)}</T>
        <T variant="secondary" color="text2">{cost ? `${w.kind(spot)}, ${cost}` : w.kind(spot)}</T>
        <View style={styles.metaRow}>
          <Meta icon="jalan-kaki" text={w.walk(item.walkMin, item.distanceM)} />
          {spot.ratingScore !== undefined ? <Meta icon="rating" text={w.rating(spot.ratingScore)} strong /> : null}
          {spot.source === 'lokacerita' && radiusM ? <Meta icon="radius" text={t('partner.radius', { m: radiusM })} /> : null}
        </View>
        {spot.hiddenGem || (spot.source === 'jejakbandung' && hasStory(spot)) ? (
          <View style={styles.tagRow}>
            {spot.hiddenGem ? <SpotTag label={t('partner.hiddenGem')} /> : null}
            {spot.source === 'jejakbandung' && hasStory(spot) ? <SpotTag label={t('partner.hasStory')} icon="cerita" kind="line" /> : null}
          </View>
        ) : null}
      </View>
      <Icon name="buka" size={24} />
    </DividerRow>
  );
}

/** Peta search row (Ide 2): place, its source, the nearest MJT stop and the corridors there; opens the place sheet. */
export function PartnerSearchRow({
  result,
  corridorById,
  last,
  onPress,
}: {
  result: SpotSearchResult;
  corridorById: Map<string, Corridor>;
  last?: boolean;
  onPress: () => void;
}) {
  const { t } = useI18n();
  const w = useSpotWords();
  const { spot, nearest } = result;
  const source =
    spot.source === 'lokacerita'
      ? t('partner.search.source.lokacerita')
      : hasStory(spot)
        ? t('partner.search.source.both')
        : t('partner.search.source.jejakbandung');
  const stopText = nearest
    ? t('partner.search.stop', { stop: noBreakHyphens(nearest.stop.name), min: nearest.walkMin })
    : t('partner.search.noStop');
  const corridors = result.corridorIds.map((id) => corridorById.get(id)).filter((k): k is Corridor => Boolean(k));
  return (
    <DividerRow
      last={last}
      onPress={onPress}
      accessibilityLabel={`${w.name(spot)}, ${source}, ${stopText}`}
    >
      <CategoryTile spot={spot} />
      <View style={styles.rowBody}>
        <T variant="body" style={styles.name}>{w.name(spot)}</T>
        <T variant="secondary" color="text2">{source}</T>
        <Meta icon="halte" text={stopText} />
        {corridors.length > 0 ? (
          <View style={styles.tagRow}>
            {corridors.map((k) => (
              <PlateChip key={k.id} corridor={k} />
            ))}
          </View>
        ) : null}
      </View>
      <Icon name="buka" size={24} />
    </DividerRow>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  metaText: { fontWeight: '500', flexShrink: 1 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  tagWithIcon: { paddingLeft: spacing.sm },
  rowBody: { flex: 1, gap: spacing.xs },
  name: { fontWeight: '500' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs },
});
