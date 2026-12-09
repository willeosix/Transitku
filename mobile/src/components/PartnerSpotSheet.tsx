import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useLiveData } from '../context/LiveDataContext';
import { usePlaceTips } from '../hooks/usePlaceTips';
import { useI18n } from '../i18n';
import { Icon, IconName } from '../icons/Icon';
import { noBreakHyphens } from '../logic/format';
import { mjtStops, nearestStopForSpot } from '../logic/partners';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { PartnerSpot } from '../types/partner';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { T } from '../ui/T';
import { CategoryTile, SpotTag, useSpotWords } from './PartnerParts';
import { DividerRow } from './Rows';

interface Props {
  /** The spot to show, or null when the sheet is closed. */
  spot: PartnerSpot | null;
  onClose: () => void;
}

/**
 * Place sheet for a JejakBandung place, a LokaCerita story point, or both merged (Ide 4).
 * Its one primary action leads to the nearest MJT stop on the Peta tab.
 */
export function PartnerSpotSheet({ spot, onClose }: Props) {
  // Keep the last spot while the sheet slides out, so its content does not vanish mid-animation.
  const [shown, setShown] = useState<PartnerSpot | null>(spot);
  useEffect(() => {
    if (spot) setShown(spot);
  }, [spot]);
  const w = useSpotWords();
  const [photoState, setPhotoState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => setPhotoState('loading'), [shown?.photoUrl]);
  const showPhoto = Boolean(shown?.photoUrl) && photoState !== 'error';
  return (
    <Sheet
      visible={spot !== null}
      onClose={onClose}
      closeButton
      title={shown ? w.name(shown) : undefined}
      subtitle={shown ? subtitleOf(shown, w.kind(shown)) : undefined}
      lead={shown && !showPhoto ? <CategoryTile spot={shown} /> : undefined}
      footer={shown ? <NearestStopFooter spot={shown} onLeave={onClose} /> : undefined}
    >
      {shown ? (
        <>
          {showPhoto ? <Photo spot={shown} state={photoState} onState={setPhotoState} /> : null}
          {shown.source === 'lokacerita' ? <StoryPointBody spot={shown} /> : <PlaceBody spot={shown} />}
        </>
      ) : null}
    </Sheet>
  );
}

function subtitleOf(spot: PartnerSpot, kind: string) {
  // A LokaCerita point shows its English name under the Indonesian one; places show kind and area.
  if (spot.source === 'lokacerita') return spot.nameEn && spot.nameEn !== spot.nameId ? spot.nameEn : undefined;
  return spot.area ? `${kind}, ${spot.area}` : kind;
}

function Photo({ spot, state, onState }: { spot: PartnerSpot; state: string; onState: (s: 'ready' | 'error') => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const w = useSpotWords();
  return (
    <View style={styles.photoBlock}>
      <View style={styles.photoFrame}>
        <Image
          source={{ uri: spot.photoUrl }}
          style={styles.photo}
          resizeMode="cover"
          onLoad={() => onState('ready')}
          onError={() => onState('error')}
          accessibilityLabel={t('partner.photo', { name: w.name(spot) })}
        />
        {state === 'loading' ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: c.skeleton }]} />
        ) : null}
      </View>
      {/* The credit always travels with the photo (Wikimedia Commons licence). */}
      {spot.photoCredit ? <T variant="label" color="text2">{t('partner.photoCredit', { credit: spot.photoCredit })}</T> : null}
    </View>
  );
}

function Fact({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} size={24} />
      <T variant="body" style={styles.factText}>{text}</T>
    </View>
  );
}

function PlaceBody({ spot }: { spot: PartnerSpot }) {
  const { t } = useI18n();
  const w = useSpotWords();
  const cost = w.cost(spot);
  const friendly = [
    spot.kidFriendly && t('partner.friendly.kid'),
    spot.seniorFriendly && t('partner.friendly.senior'),
    spot.touristFriendly && t('partner.friendly.tourist'),
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      {spot.ratingScore !== undefined ? (
        <View style={styles.rating} accessible accessibilityLabel={t('partner.rating', { score: w.rating(spot.ratingScore) })}>
          <Icon name="rating" size={24} />
          <T variant="bodyStrong" tabular>{w.rating(spot.ratingScore)}</T>
          {spot.reviewCount ? <T variant="secondary" color="text2">{t('partner.reviews', { n: spot.reviewCount })}</T> : null}
        </View>
      ) : null}
      {spot.hiddenGem ? <SpotTag label={t('partner.hiddenGem')} /> : null}
      {spot.description ? <T variant="body" style={styles.description}>{spot.description}</T> : null}
      <View style={styles.facts}>
        {spot.openingHours ? <Fact icon="durasi" text={t('partner.hours', { hours: spot.openingHours })} /> : null}
        {spot.durationMin ? <Fact icon="lama" text={t('partner.duration', { min: spot.durationMin })} /> : null}
        {cost ? <Fact icon="biaya" text={t('partner.cost', { cost })} /> : null}
        {spot.address ? <Fact icon="alamat" text={spot.address} /> : null}
      </View>
      {friendly.length > 0 ? (
        <View style={styles.tagRow}>
          {friendly.map((label) => (
            <SpotTag key={label} label={label} icon="centang" kind="line" />
          ))}
        </View>
      ) : null}
      {spot.story ? <StoryNote radiusM={spot.story.radiusM} /> : null}
      <Tips placeId={spot.id} />
    </>
  );
}

function StoryPointBody({ spot }: { spot: PartnerSpot }) {
  const { t } = useI18n();
  const w = useSpotWords();
  const radiusM = w.storyRadius(spot);
  return (
    <>
      <View style={styles.tagRow}>
        <SpotTag label="LokaCerita" icon="cerita" />
        <SpotTag label={w.categoryTitle(spot)} kind="line" />
      </View>
      {spot.address ? <Fact icon="alamat" text={spot.address} /> : null}
      {radiusM ? <StoryNote radiusM={radiusM} /> : null}
    </>
  );
}

function StoryNote({ radiusM }: { radiusM: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.note, { backgroundColor: c.primarySoft }]}>
      <Icon name="cerita" size={24} />
      <View style={styles.noteText}>
        <T variant="bodyStrong" style={{ color: c.onPrimarySoft }}>{t('partner.story.title')}</T>
        <T variant="secondary" style={{ color: c.onPrimarySoft }}>{t('partner.story.body', { m: radiusM })}</T>
      </View>
    </View>
  );
}

function Tips({ placeId }: { placeId: string }) {
  const { t } = useI18n();
  const { tips, state, retry } = usePlaceTips(placeId);
  return (
    <View style={styles.tips}>
      <T variant="bodyStrong" accessibilityRole="header">{t('partner.tips.title')}</T>
      {state === 'loading' || state === 'idle' ? (
        <View>
          {[0, 1].map((i) => (
            <DividerRow key={i} last={i === 1}>
              <View style={styles.tipBody}>
                <Skeleton width="90%" height={16} />
                <Skeleton width="60%" height={16} />
                <Skeleton width="40%" height={16} />
              </View>
            </DividerRow>
          ))}
        </View>
      ) : state === 'empty' ? (
        <T variant="secondary" color="text2">{t('partner.tips.empty')}</T>
      ) : state === 'error' ? (
        <View style={styles.tipError}>
          <T variant="secondary" color="text2">{t('partner.tips.error')}</T>
          <Button kind="text" label={t('common.retry')} onPress={retry} />
        </View>
      ) : (
        <View>
          {tips.map((tip, i) => (
            <DividerRow key={tip.id} last={i === tips.length - 1}>
              <View style={styles.tipBody}>
                <T variant="body">{tip.tips || tip.comment}</T>
                <View style={styles.tipBy} accessible accessibilityLabel={`${t('partner.tips.verified')}, ${tip.reviewerName}`}>
                  <Icon name="terverifikasi" size={24} />
                  <T variant="secondary" color="text2" style={styles.factText}>
                    {tip.suitableFor ? t('partner.tips.by', { name: tip.reviewerName, who: tip.suitableFor }) : tip.reviewerName}
                  </T>
                </View>
              </View>
            </DividerRow>
          ))}
        </View>
      )}
    </View>
  );
}

function NearestStopFooter({ spot, onLeave }: { spot: PartnerSpot; onLeave: () => void }) {
  const router = useRouter();
  const { t } = useI18n();
  const { stops, corridors } = useLiveData();
  const nearest = useMemo(() => nearestStopForSpot(spot, mjtStops(stops, corridors)), [spot, stops, corridors]);
  // Without stop data (still loading or failed) there is no stop to lead to: the action is left out.
  if (!nearest) return null;
  const go = () => {
    onLeave();
    router.navigate({ pathname: '/map', params: { stop: nearest.stop.id } });
  };
  return (
    <>
      <View style={styles.fact}>
        <Icon name="halte" size={24} />
        <View style={styles.factText}>
          <T variant="secondary" color="text2">{t('partner.nearestStop')}</T>
          <T variant="body">{t('partner.nearestStopValue', { stop: noBreakHyphens(nearest.stop.name), min: nearest.walkMin })}</T>
        </View>
      </View>
      <Button label={t('partner.toStop')} onPress={go} fill />
    </>
  );
}

const styles = StyleSheet.create({
  photoBlock: { gap: spacing.xs },
  photoFrame: { borderRadius: radius.md, overflow: 'hidden', aspectRatio: 16 / 9 },
  photo: { width: '100%', height: '100%' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  description: { lineHeight: 24 },
  facts: { gap: spacing.sm },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  factText: { flex: 1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  noteText: { flex: 1, gap: spacing.xs },
  tips: { gap: spacing.sm, paddingTop: spacing.sm },
  tipBody: { flex: 1, gap: spacing.xs },
  tipBy: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tipError: { gap: spacing.xs },
});
