import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useLiveData } from '../context/LiveDataContext';
import { usePlaceTips } from '../hooks/usePlaceTips';
import { useI18n } from '../i18n';
import { Icon, IconName } from '../icons/Icon';
import { noBreakHyphens } from '../logic/format';
import { FunFact, linkHost, mjtStops, nearestStopForSpot, spotDescription, spotFunFact } from '../logic/partners';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { PartnerSpot } from '../types/partner';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Skeleton } from '../ui/Skeleton';
import { T } from '../ui/T';
import { CategoryTile, categoryIcon, PlainMeta, spotIcon, useSpotWords } from './PartnerParts';
import { DividerRow } from './Rows';

interface Props {
  /** The spot to show, or null when the sheet is closed. */
  spot: PartnerSpot | null;
  onClose: () => void;
}

/**
 * Place sheet for a JejakBandung place, a LokaCerita story point, or both merged (Ide 4).
 * Sections: key facts in one card, about, good for, the LokaCerita story, visitor tips.
 * Its one primary action leads to the nearest MJT stop on the Peta tab.
 */
export function PartnerSpotSheet({ spot, onClose }: Props) {
  // Keep the last spot while the sheet slides out, so its content does not vanish mid-animation.
  const [shown, setShown] = useState<PartnerSpot | null>(spot);
  useEffect(() => {
    if (spot) setShown(spot);
  }, [spot]);
  const [photoState, setPhotoState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => setPhotoState('loading'), [shown?.photoUrl]);
  const w = useSpotWords();
  const showPhoto = Boolean(shown?.photoUrl) && photoState !== 'error';
  return (
    <Sheet
      visible={spot !== null}
      onClose={onClose}
      closeButton
      title={shown ? w.name(shown) : undefined}
      subtitle={shown ? <HeadLine spot={shown} /> : undefined}
      lead={shown && !showPhoto ? <CategoryTile spot={shown} large /> : undefined}
      footer={shown ? <NearestStopFooter spot={shown} onLeave={onClose} /> : undefined}
    >
      {shown ? (
        <View style={styles.body}>
          {showPhoto ? <Photo spot={shown} state={photoState} onState={setPhotoState} /> : null}
          {shown.source === 'lokacerita' ? <StoryPointBody spot={shown} /> : <PlaceBody spot={shown} />}
        </View>
      ) : null}
    </Sheet>
  );
}

/** Under the title: kind and area for a place; English name, source and category for a story point. */
function HeadLine({ spot }: { spot: PartnerSpot }) {
  const w = useSpotWords();
  if (spot.source !== 'lokacerita') {
    const kind = w.kind(spot);
    return <PlainMeta icon={spotIcon(spot)} text={spot.area ? `${kind}, ${spot.area}` : kind} />;
  }
  return (
    <View style={styles.headLines}>
      {spot.nameEn && spot.nameEn !== spot.nameId ? <T variant="secondary" color="text2">{spot.nameEn}</T> : null}
      <View style={styles.metaRow}>
        <PlainMeta icon="cerita" text="LokaCerita" />
        <PlainMeta icon={categoryIcon(spot.category)} text={w.categoryTitle(spot)} />
      </View>
    </View>
  );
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
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[StyleSheet.absoluteFill, { backgroundColor: c.skeleton }]}
          />
        ) : null}
      </View>
      {/* The credit always travels with the photo (Wikimedia Commons licence). */}
      {spot.photoCredit ? <T variant="label" color="text2">{t('partner.photoCredit', { credit: spot.photoCredit })}</T> : null}
    </View>
  );
}

interface FactItem {
  icon: IconName;
  label: string;
  value: string;
}

/** Key facts in one card, one row each, so long values wrap instead of being cut. */
function FactCard({ items }: { items: FactItem[] }) {
  const { c } = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={[styles.factCard, { borderColor: c.border }]}>
      {items.map((f, i) => (
        <View
          key={f.label}
          accessible
          accessibilityLabel={`${f.label}: ${f.value}`}
          style={[styles.factRow, i < items.length - 1 && { borderBottomWidth: 1, borderBottomColor: c.line }]}
        >
          <Icon name={f.icon} size={32} />
          <View style={styles.flex}>
            <T variant="label" color="text2">{f.label}</T>
            <T variant="bodyStrong">{f.value}</T>
          </View>
        </View>
      ))}
    </View>
  );
}

function Section({ title, right, children }: { title: string; right?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <T variant="bodyStrong" accessibilityRole="header" style={styles.flex}>{title}</T>
        {right ? <T variant="secondary" color="text2" tabular>{right}</T> : null}
      </View>
      {children}
    </View>
  );
}

function Divider() {
  const { c } = useTheme();
  return <View style={[styles.divider, { backgroundColor: c.line }]} />;
}

function PlaceBody({ spot }: { spot: PartnerSpot }) {
  const { t, lang } = useI18n();
  const w = useSpotWords();
  const cost = w.cost(spot);
  const description = spotDescription(spot, lang);
  const funFact = spotFunFact(spot, lang);
  const facts = ([
    spot.openingHours ? { icon: 'fakta-jam-32' as const, label: t('partner.fact.hours'), value: spot.openingHours } : null,
    spot.durationMin ? { icon: 'fakta-lama-32' as const, label: t('partner.fact.duration'), value: t('partner.fact.durationValue', { min: spot.durationMin }) } : null,
    cost ? { icon: 'fakta-biaya-32' as const, label: t('partner.fact.cost'), value: cost } : null,
  ] as (FactItem | null)[]).filter((f): f is FactItem => f !== null);
  const goodFor = [
    spot.kidFriendly && t('partner.goodFor.kid'),
    spot.seniorFriendly && t('partner.goodFor.senior'),
    spot.touristFriendly && t('partner.goodFor.tourist'),
  ].filter((x): x is string => Boolean(x));
  return (
    <>
      {spot.ratingScore !== undefined || spot.hiddenGem ? (
        <View style={styles.ratingRow}>
          {spot.ratingScore !== undefined ? (
            <View style={styles.rating} accessible accessibilityLabel={t('partner.rating', { score: w.rating(spot.ratingScore) })}>
              <Icon name="rating" size={24} />
              <T variant="bodyStrong" tabular>{w.rating(spot.ratingScore)}</T>
              {spot.reviewCount ? <T variant="secondary" color="text2" tabular>{t('partner.reviews', { n: spot.reviewCount })}</T> : null}
            </View>
          ) : null}
          {spot.hiddenGem ? <HiddenGemBadge /> : null}
        </View>
      ) : null}
      <FactCard items={facts} />
      {spot.story ? <StoryCard radiusM={spot.story.radiusM} /> : null}
      {funFact ? <FunFactCard fact={funFact} /> : null}
      {description || spot.address ? (
        <>
          <Divider />
          <Section title={t('partner.about')}>
            {description ? <T variant="body">{description}</T> : null}
            {spot.address ? <PlainMeta icon="alamat" text={spot.address} /> : null}
          </Section>
        </>
      ) : null}
      {goodFor.length > 0 ? (
        <Section title={t('partner.goodFor')}>
          <View style={styles.goodFor}>
            {goodFor.map((word) => (
              <View key={word} style={styles.goodItem}>
                <Icon name="centang" size={24} />
                <T variant="body">{word}</T>
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      <Divider />
      <Tips placeId={spot.id} />
    </>
  );
}

/** Solid LED yellow with plate navy, like a corridor plate: distinct from the soft "Sedang" crowd chip. */
function HiddenGemBadge() {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View accessible accessibilityLabel={t('partner.hiddenGem')} style={[styles.gem, { backgroundColor: c.led }]}>
      <Icon name="permata" size={24} />
      <T variant="secondaryStrong" style={{ color: c.ledPlateText }}>{t('partner.hiddenGem')}</T>
    </View>
  );
}

function StoryPointBody({ spot }: { spot: PartnerSpot }) {
  const { t, lang } = useI18n();
  const w = useSpotWords();
  const radiusM = w.storyRadius(spot);
  const description = spotDescription(spot, lang);
  const funFact = spotFunFact(spot, lang);
  const facts = ([
    spot.address ? { icon: 'fakta-alamat-32' as const, label: t('partner.fact.address'), value: spot.address } : null,
    radiusM ? { icon: 'fakta-radius-32' as const, label: t('partner.fact.radius'), value: t('partner.fact.radiusValue', { m: radiusM }) } : null,
  ] as (FactItem | null)[]).filter((f): f is FactItem => f !== null);
  return (
    <>
      {description ? <T variant="body">{description}</T> : null}
      {funFact ? <FunFactCard fact={funFact} /> : null}
      {radiusM ? <StoryCard radiusM={radiusM} /> : null}
      <FactCard items={facts} />
    </>
  );
}

/**
 * LokaCerita's fun fact. Bordered (the story card is filled), with where it comes from and a link to its
 * source, named by host so the user knows which site opens. No link when LokaCerita gave no valid one.
 */
function FunFactCard({ fact }: { fact: FunFact }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const url = fact.sourceUrl;
  const host = url ? linkHost(url) : '';
  const open = () => {
    if (!url) return;
    Linking.openURL(url).catch(() => Alert.alert(t('partner.funFact.openError'), url));
  };
  return (
    <View style={[styles.funFact, { borderColor: c.border }]}>
      <T variant="bodyStrong" accessibilityRole="header">{t('partner.funFact.title')}</T>
      <T variant="body">{fact.text}</T>
      <PlainMeta icon="cerita" text={t('partner.funFact.from')} />
      {url ? (
        <Pressable
          accessibilityRole="link"
          accessibilityHint={t('partner.funFact.sourceHint')}
          onPress={open}
          style={({ pressed }) => [styles.sourceLink, pressed && { opacity: 0.6 }]}
        >
          <T variant="secondaryStrong" style={{ color: c.primary }}>{t('partner.funFact.source', { host })}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function StoryCard({ radiusM }: { radiusM: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.story, { backgroundColor: c.primarySoft }]}>
      <Icon name="cerita-48" size={48} />
      <View style={styles.storyText}>
        <T variant="bodyStrong" style={{ color: c.onPrimarySoft }}>{t('partner.story.cardTitle')}</T>
        <T variant="secondary" style={{ color: c.onPrimarySoft }}>{t('partner.story.cardBody', { m: radiusM })}</T>
      </View>
    </View>
  );
}

function Tips({ placeId }: { placeId: string }) {
  const { t } = useI18n();
  const { tips, state, retry } = usePlaceTips(placeId);
  return (
    <Section title={t('partner.tips.title')} right={state === 'ready' ? t('partner.tips.count', { n: tips.length }) : undefined}>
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
                <View style={styles.tipBy}>
                  <Icon name="terverifikasi" size={24} />
                  <View style={styles.flex}>
                    <T variant="secondaryStrong">{tip.reviewerName}</T>
                    <T variant="label" color="text2" style={styles.byline}>
                      {tip.suitableFor ? t('partner.tips.byline', { who: tip.suitableFor }) : t('partner.tips.verified')}
                    </T>
                  </View>
                </View>
              </View>
            </DividerRow>
          ))}
        </View>
      )}
    </Section>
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
      <View style={styles.nearest}>
        <Icon name="halte" size={24} />
        <View style={styles.flex}>
          <T variant="secondary" color="text2">{t('partner.nearestStop')}</T>
          <T variant="body">{t('partner.nearestStopValue', { stop: noBreakHyphens(nearest.stop.name), min: nearest.walkMin })}</T>
        </View>
      </View>
      <Button label={t('partner.toStop')} onPress={go} fill />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: spacing.xl, paddingTop: spacing.sm },
  headLines: { gap: spacing.xs },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  photoBlock: { gap: spacing.xs },
  photoFrame: { borderRadius: radius.md, overflow: 'hidden', aspectRatio: 16 / 9 },
  photo: { width: '100%', height: '100%' },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: spacing.sm },
  rating: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  // marginLeft auto keeps the badge at the right end, also when it wraps to its own line at large font sizes.
  gem: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
  },
  factCard: { borderWidth: 1, borderRadius: radius.md },
  factRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  divider: { height: 1 },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  goodFor: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm },
  goodItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  story: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.lg, borderRadius: radius.md },
  storyText: { flex: 1, gap: spacing.xs },
  // Bottom padding is smaller: the 48 link row brings its own space.
  funFact: { gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingTop: spacing.lg, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  sourceLink: { minHeight: 48, justifyContent: 'center' },
  tipBody: { flex: 1, gap: spacing.sm },
  tipBy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  byline: { fontWeight: '400' },
  tipError: { gap: spacing.xs },
  nearest: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
