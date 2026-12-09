import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PartnerNearbySection } from '../../src/components/PartnerNearby';
import { BusRow, CorridorRow, DividerRow, useCorridorMeta } from '../../src/components/Rows';
import { NEXT_BUSES_COUNT, PARTNER_HOME_MAX, STOP_PICKER_COUNT } from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useLocation } from '../../src/context/LocationContext';
import { useMyStop } from '../../src/context/MyStopContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useI18n } from '../../src/i18n';
import { Icon } from '../../src/icons/Icon';
import { Arrival, nextLessCrowded } from '../../src/logic/eta';
import { distanceParts, noBreakHyphens } from '../../src/logic/format';
import { isWithinHours, parseOperatingHours } from '../../src/logic/hours';
import { operatorOf } from '../../src/logic/plate';
import { nearestStops } from '../../src/logic/stops';
import { stopReport } from '../../src/logic/liveReports';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing } from '../../src/theme/tokens';
import { Corridor, Stop } from '../../src/types/transit';
import { Button } from '../../src/ui/Button';
import { BusCrowd, ReportedNote, useBusCrowd } from '../../src/ui/BusCrowd';
import { HealthBanner, LiveStatus } from '../../src/ui/LiveStatus';
import { PlateChip } from '../../src/ui/Plate';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';
import { StateCard } from '../../src/ui/StateCard';
import { T } from '../../src/ui/T';
import { Tag } from '../../src/ui/Tag';

type HomeState =
  | 'loading'
  | 'locating'
  | 'permission'
  | 'noFix'
  | 'outside'
  | 'staticOffline'
  | 'staticError'
  | 'liveOffline'
  | 'liveError'
  | 'closed'
  | 'noBus'
  | 'ready';

function useDistanceText() {
  const { locale } = useI18n();
  return (km: number | null) => {
    if (km === null) return '';
    const parts = distanceParts(km, locale);
    return parts ? `${parts.value} ${parts.unit}` : '';
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t } = useI18n();
  const live = useLiveData();
  const location = useLocation();
  const { favoriteCorridors, toggleFavoriteCorridor } = useAuth();
  const { setMyStop } = useMyStop();
  const my = useMyShelter();
  const distanceText = useDistanceText();
  const corridorMeta = useCorridorMeta();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);
  const favorites = live.corridors.filter((k) => favoriteCorridors.includes(k.id));
  const shelterCorridors = my.shelter.map((s) => corridorById.get(s.corridor)).filter((k): k is Corridor => Boolean(k));

  const state: HomeState = (() => {
    if (!my.anchor) {
      if (location.permission === 'unknown') return 'loading';
      if (location.permission !== 'granted') return 'permission';
      if (location.fix === 'locating' || location.fix === 'idle') return 'locating';
      if (location.position && !location.inBandung) return 'outside';
      if (live.staticState === 'loading') return 'loading';
      if (live.staticState === 'error') return live.errorKind === 'offline' ? 'staticOffline' : 'staticError';
      if (location.fix === 'error') return 'noFix';
      return 'loading';
    }
    if (live.liveState === 'loading') return 'loading';
    if (live.liveState === 'error') return live.errorKind === 'offline' ? 'liveOffline' : 'liveError';
    if (my.arrivalsState === 'loading') return 'loading';
    if (my.arrivalsState === 'error') return my.arrivalsError === 'offline' ? 'liveOffline' : 'liveError';
    if (my.arrivals.length === 0) {
      const anyOpen = shelterCorridors.some((k) => isWithinHours(parseOperatingHours(k.operating_hours), live.now));
      return shelterCorridors.length > 0 && !anyOpen ? 'closed' : 'noBus';
    }
    return 'ready';
  })();

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([live.reload(), location.permission === 'granted' ? location.refreshPosition() : Promise.resolve()]);
    setRefreshing(false);
  };

  const openCorridor = (id: string) => router.push({ pathname: '/corridor/[id]', params: { id } });
  const openMap = () => router.navigate('/map');

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      {/* Light status bar text over the blue header, only while Beranda is on screen. */}
      {focused ? <StatusBar style="light" /> : null}
      <Header
        state={state}
        topInset={insets.top}
        anchor={my.anchor}
        chosen={my.chosen}
        distance={distanceText(my.distanceKm)}
        onChangeStop={() => setPickerOpen(true)}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} />}
      >
        <HealthBanner />
        <Body
          state={state}
          arrivals={my.arrivals}
          corridorById={corridorById}
          shelterCorridors={shelterCorridors}
          onOpenCorridor={openCorridor}
          onOpenMap={openMap}
        />
        {my.anchor ? (
          <PartnerNearbySection
            stop={my.anchor}
            max={PARTNER_HOME_MAX}
            onSeeAll={() => router.navigate({ pathname: '/map', params: { layer: 'partners' } })}
          />
        ) : null}
        {state !== 'loading' && state !== 'locating' ? (
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <T variant="title" accessibilityRole="header">{t('home.favorites')}</T>
              <Button kind="text" label={t('home.manage')} onPress={() => router.navigate('/account')} />
            </View>
            {favorites.length === 0 ? (
              <T variant="secondary" color="text2">{t('home.favoritesEmpty')}</T>
            ) : (
              favorites.map((k, i) => (
                <CorridorRow
                  key={k.id}
                  corridor={k}
                  meta={corridorMeta(k)}
                  last={i === favorites.length - 1}
                  onPress={() => openCorridor(k.id)}
                  favorite
                  onToggleFavorite={() => toggleFavoriteCorridor(k.id)}
                />
              ))
            )}
          </View>
        ) : null}
      </ScrollView>
      <StopPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        current={my.anchor}
        chosen={my.chosen}
        onPick={(stop) => {
          setMyStop(stop.id);
          setPickerOpen(false);
        }}
        onUseLocation={() => {
          setMyStop(null);
          setPickerOpen(false);
          if (location.permission !== 'granted') location.requestPermission();
        }}
        corridorById={corridorById}
        distanceText={distanceText}
      />
    </View>
  );
}

function Header({
  state,
  topInset,
  anchor,
  chosen,
  distance,
  onChangeStop,
}: {
  state: HomeState;
  topInset: number;
  anchor: Stop | null;
  chosen: boolean;
  distance: string;
  onChangeStop: () => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const loading = state === 'loading' || state === 'locating';
  const offline = state === 'liveOffline';
  let line1 = '';
  let line2 = '';
  if (state === 'permission') {
    line1 = t('home.locationDenied.header');
    line2 = t('home.headerNoStop');
  } else if (state === 'noFix') {
    line1 = t('home.noFix.header');
    line2 = t('home.headerNoStop');
  } else if (state === 'outside') {
    line1 = t('home.outside.header');
    line2 = t('home.outside.headerSub');
  } else if (state === 'staticOffline' || state === 'staticError') {
    line1 = t('home.offline.found');
    line2 = t('home.headerNoStop');
  } else if (anchor) {
    line1 = chosen ? t('home.chosenStop') : t('home.nearestStop', { distance });
    line2 = noBreakHyphens(anchor.name);
  }

  return (
    <View style={[styles.header, { backgroundColor: c.header, paddingTop: topInset + spacing.lg }]}>
      {loading ? (
        <View style={styles.headerSkeleton}>
          <Skeleton width={160} height={16} onHeader />
          <Skeleton width={240} height={24} onHeader />
          <Skeleton width={180} height={20} onHeader />
          <T variant="secondary" style={{ color: c.headerText2 }}>
            {state === 'locating' ? t('home.locating') : t('home.loading')}
          </T>
        </View>
      ) : (
        <>
          <View style={styles.headerLine}>
            {anchor && !chosen ? <Icon name="jalan-kaki-header" size={24} variant="light" /> : null}
            <T variant="body" style={{ color: c.headerText2, flexShrink: 1 }}>{line1}</T>
          </View>
          {anchor ? (
            <Pressable
              onPress={onChangeStop}
              disabled={offline}
              accessibilityRole="button"
              accessibilityLabel={t('home.changeStopA11y', { name: anchor.name })}
              style={({ pressed }) => [styles.stopRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.stopText}>
                <T variant="title" style={{ color: c.headerText }}>{line2}</T>
                {anchor.toward ? (
                  <T variant="secondary" style={{ color: c.headerText2 }}>
                    {t('home.toward', { toward: noBreakHyphens(anchor.toward) })}
                  </T>
                ) : null}
              </View>
              <Icon name="chevron-bawah-header" size={24} opacity={offline ? 0.4 : 1} />
            </Pressable>
          ) : (
            <T variant="title" style={[styles.stopRowStatic, { color: c.headerText }]}>{line2}</T>
          )}
          {anchor || state === 'staticOffline' || state === 'staticError' ? <LiveStatus onHeader /> : null}
        </>
      )}
    </View>
  );
}

function Body({
  state,
  arrivals,
  corridorById,
  shelterCorridors,
  onOpenCorridor,
  onOpenMap,
}: {
  state: HomeState;
  arrivals: Arrival[];
  corridorById: Map<string, Corridor>;
  shelterCorridors: Corridor[];
  onOpenCorridor: (id: string) => void;
  onOpenMap: () => void;
}) {
  const { t } = useI18n();
  const live = useLiveData();
  const location = useLocation();
  const hoursOf = (k: Corridor) => k.operating_hours;

  switch (state) {
    case 'loading':
    case 'locating':
      return <HeroSkeleton />;
    case 'permission':
      return (
        <StateCard
          illustration="ilustrasi-gps-ditolak"
          title={t('home.locationDenied.title')}
          body={t('home.locationDenied.body')}
          action={{
            label:
              location.permission === 'denied' && !location.canAskAgain
                ? t('home.locationDenied.openSettings')
                : t('home.locationDenied.action'),
            onPress: location.requestPermission,
          }}
          secondary={{ label: t('home.locationDenied.secondary'), onPress: onOpenMap }}
        />
      );
    case 'noFix':
      return (
        <StateCard
          illustration="ilustrasi-gps-ditolak"
          title={t('home.noFix.title')}
          body={t('home.noFix.body')}
          action={{ label: t('home.noFix.action'), onPress: location.refreshPosition }}
          secondary={{ label: t('home.locationDenied.secondary'), onPress: onOpenMap }}
        />
      );
    case 'outside':
      return (
        <StateCard
          illustration="ilustrasi-di-luar-area"
          title={t('home.outside.title')}
          body={t('home.outside.body')}
          action={{ label: t('common.openMap'), onPress: onOpenMap }}
        />
      );
    case 'staticOffline':
    case 'liveOffline':
      return (
        <StateCard
          illustration="ilustrasi-offline"
          title={t('home.offline.title')}
          body={t('home.offline.body')}
          action={{ label: t('common.retry'), onPress: live.reload }}
        />
      );
    case 'staticError':
    case 'liveError':
      return (
        <StateCard
          illustration="ilustrasi-server-error"
          title={t('home.error.title')}
          body={t('home.error.body')}
          action={{ label: t('common.retry'), onPress: live.reload }}
        />
      );
    case 'closed': {
      const k = shelterCorridors[0];
      return (
        <StateCard
          illustration="ilustrasi-tidak-ada-bus"
          title={t('home.closed.title')}
          body={k ? t('home.closed.body', { code: `${operatorOf(k)} ${k.code}`, hours: hoursOf(k) }) : undefined}
          action={{ label: t('home.noBus.action'), onPress: onOpenMap, kind: 'secondary' }}
        />
      );
    }
    case 'noBus':
      return (
        <StateCard
          illustration="ilustrasi-tidak-ada-bus"
          title={t('home.noBus.title')}
          body={t('home.noBus.body')}
          action={{ label: t('home.noBus.action'), onPress: onOpenMap, kind: 'secondary' }}
        />
      );
    case 'ready':
      return <Arrivals arrivals={arrivals} corridorById={corridorById} onOpenCorridor={onOpenCorridor} />;
  }
}

function Arrivals({
  arrivals,
  corridorById,
  onOpenCorridor,
}: {
  arrivals: Arrival[];
  corridorById: Map<string, Corridor>;
  onOpenCorridor: (id: string) => void;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { freshReports } = useLiveData();
  const { shelter } = useMyShelter();
  const crowdOf = useBusCrowd();
  const levelOf = (v: Arrival['vehicle']) => crowdOf(v).level;
  const [first, ...rest] = arrivals;
  const advice = nextLessCrowded(arrivals, levelOf);
  const corridor = corridorById.get(first.vehicle.corridor);
  const queue = stopReport(freshReports, new Set(shelter.map((s) => s.id)));
  const later = rest.slice(0, NEXT_BUSES_COUNT);
  const destination = (first.vehicle.toward || corridor?.destination || '').toUpperCase();

  return (
    <>
      <View style={[styles.hero, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Pressable
          onPress={() => onOpenCorridor(first.vehicle.corridor)}
          accessibilityRole="button"
          accessibilityLabel={t('home.nextBusA11y', {
            plate: first.vehicle.plate_number,
            toward: first.vehicle.toward,
            minutes: first.minutes,
          })}
        >
          <View style={[styles.led, { backgroundColor: c.ledHousing }]}>
            <View style={[styles.ledPlate, { backgroundColor: c.led }]}>
              <T variant="label" style={{ color: c.ledPlateText, lineHeight: 14 }}>{operatorOf(corridor)}</T>
              <T variant="bodyStrong" style={{ color: c.ledPlateText, lineHeight: 20 }}>{corridor?.code ?? ''}</T>
            </View>
            <T variant="title" style={[styles.ledText, { color: c.led }]}>{noBreakHyphens(destination)}</T>
          </View>
          <View style={styles.heroBody}>
            <View style={styles.heroEta}>
              <T variant="hero" style={{ color: c.text }}>{first.minutes}</T>
              <T variant="body" color="text2">{t('common.minLater')}</T>
              <View style={styles.heroInfo}>
                <Tag kind="estimate" />
              </View>
            </View>
            <View style={styles.heroTags}>
              <BusCrowd vehicle={first.vehicle} kind="chip" />
            </View>
          </View>
        </Pressable>
        {advice ? (
          <View style={[styles.advice, { backgroundColor: c.primarySoft }]}>
            <View style={styles.adviceText}>
              <Icon name="headway" size={24} />
              <T variant="body" style={{ color: c.onPrimarySoft, flex: 1 }}>
                {t('home.advice', { gap: advice.gapMin, level: t(`crowd.${levelOf(advice.next.vehicle)}`) })}
              </T>
            </View>
            <Button label={t('home.adviceAction')} onPress={() => onOpenCorridor(advice.next.vehicle.corridor)} fill />
          </View>
        ) : null}
        {queue ? (
          <View style={[styles.queue, { borderTopColor: c.border }]}>
            <T variant="body">{t(`reported.queue.${queue.level}`)}</T>
            <ReportedNote summary={queue} />
          </View>
        ) : null}
      </View>

      {later.length > 0 ? (
        <View style={styles.section}>
          <T variant="title" accessibilityRole="header">{t('home.after')}</T>
          <View>
            {later.map((a, i) => (
              <BusRow
                key={a.vehicle.id}
                vehicle={a.vehicle}
                corridor={corridorById.get(a.vehicle.corridor)}
                minutes={a.minutes}
                last={i === later.length - 1}
                onPress={() => onOpenCorridor(a.vehicle.corridor)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </>
  );
}

function HeroSkeleton() {
  const { c } = useTheme();
  return (
    <>
      <View style={[styles.hero, styles.heroPad, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Skeleton height={72} radius={radius.sm} />
        <View style={styles.heroBody}>
          <Skeleton width={120} height={48} />
          <View style={styles.heroTags}>
            <Skeleton width={120} height={32} radius={radius.sm} />
            <Skeleton width={100} height={32} radius={radius.sm} />
          </View>
        </View>
      </View>
      <View>
        {[0, 1].map((i) => (
          <DividerRow key={i} last={i === 1}>
            <Skeleton width={44} height={44} radius={radius.md} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Skeleton width="70%" height={16} />
              <Skeleton width="40%" height={16} />
            </View>
            <Skeleton width={48} height={24} />
          </DividerRow>
        ))}
      </View>
    </>
  );
}

function StopPicker({
  visible,
  onClose,
  current,
  chosen,
  onPick,
  onUseLocation,
  corridorById,
  distanceText,
}: {
  visible: boolean;
  onClose: () => void;
  current: Stop | null;
  chosen: boolean;
  onPick: (stop: Stop) => void;
  onUseLocation: () => void;
  corridorById: Map<string, Corridor>;
  distanceText: (km: number | null) => string;
}) {
  const { t } = useI18n();
  const { stops } = useLiveData();
  const { position } = useLocation();
  const from = position ?? current;
  const options = useMemo(
    () => (visible && from ? nearestStops(stops, from, STOP_PICKER_COUNT) : []),
    [visible, from, stops]
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={t('home.picker.title')} subtitle={t('home.picker.body')} closeButton>
      {chosen ? <Button kind="secondary" label={t('home.picker.useLocation')} onPress={onUseLocation} fill /> : null}
      <View>
        {options.map(({ stop, distanceKm }, i) => (
          <DividerRow
            key={stop.id}
            last={i === options.length - 1}
            onPress={() => onPick(stop)}
            selected={current?.id === stop.id}
            accessibilityLabel={`${stop.name}, ${t('home.toward', { toward: stop.toward })}`}
          >
            <View style={{ flex: 1, gap: spacing.xs }}>
              <T variant="bodyStrong">{noBreakHyphens(stop.name)}</T>
              <T variant="secondary" color="text2">{t('home.toward', { toward: noBreakHyphens(stop.toward) })}</T>
              <View style={styles.pickerMeta}>
                <PlateChip corridor={corridorById.get(stop.corridor)} />
                {position ? (
                  <T variant="secondary" color="text2" tabular>
                    {t('home.picker.distance', { distance: distanceText(distanceKm) })}
                  </T>
                ) : null}
              </View>
            </View>
            {current?.id === stop.id ? <Icon name="radio-aktif" size={24} /> : <Icon name="radio" size={24} />}
          </DividerRow>
        ))}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm },
  headerSkeleton: { gap: spacing.md, paddingVertical: spacing.xs },
  headerLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  stopRowStatic: { minHeight: 48, textAlignVertical: 'center' },
  stopText: { flexShrink: 1 },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl },
  hero: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  heroPad: { padding: spacing.sm, gap: spacing.sm },
  led: {
    margin: spacing.sm,
    borderRadius: radius.sm,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  ledPlate: { borderRadius: radius.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, alignItems: 'center' },
  ledText: { flex: 1, letterSpacing: 1.6 },
  heroBody: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  heroEta: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  heroInfo: { alignSelf: 'center' },
  heroTags: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  advice: { padding: spacing.lg, gap: spacing.md },
  queue: { padding: spacing.lg, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  adviceText: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
});
