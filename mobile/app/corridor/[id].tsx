import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LiveMap } from '../../src/components/LiveMap';
import { CorridorDestinations, StopSpotCount } from '../../src/components/PartnerCorridor';
import { BusRow, DividerRow, RouteText, useHoursText } from '../../src/components/Rows';
import { LIVE_REFRESH_MS } from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { usePartnerData } from '../../src/context/PartnerDataContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useI18n } from '../../src/i18n';
import { Icon } from '../../src/icons/Icon';
import { defaultDirection, directionsOf } from '../../src/logic/direction';
import { ApiErrorKind, classifyApiError } from '../../src/logic/errors';
import { formatRupiah, noBreakHyphens } from '../../src/logic/format';
import { spotCountByStop } from '../../src/logic/partners';
import { groupStopsByDirection } from '../../src/logic/stops';
import { hasKnownEta, sortByEta } from '../../src/logic/vehicles';
import { scheduleArrivalReminder } from '../../src/services/notificationService';
import { getCorridorById, getStopsByCorridor, getVehicles } from '../../src/services/transitService';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing } from '../../src/theme/tokens';
import { Corridor, Stop, Vehicle } from '../../src/types/transit';
import { AppBar } from '../../src/ui/AppBar';
import { DirectionPicker } from '../../src/ui/DirectionPicker';
import { useBusCrowd } from '../../src/ui/BusCrowd';
import { Button } from '../../src/ui/Button';
import { IconButton } from '../../src/ui/IconButton';
import { LiveStatus } from '../../src/ui/LiveStatus';
import { plateLabel } from '../../src/ui/Plate';
import { Skeleton } from '../../src/ui/Skeleton';
import { Snackbar } from '../../src/ui/Snackbar';
import { StateCard } from '../../src/ui/StateCard';
import { T } from '../../src/ui/T';

type LoadState = 'loading' | 'ready' | 'error';

export default function CorridorDetailScreen() {
  const params = useLocalSearchParams<{ id?: string; toward?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const hoursText = useHoursText();
  const shared = useLiveData();
  const { favoriteCorridors, toggleFavoriteCorridor } = useAuth();

  // Route, hours and fare come with the shared corridor list, so they show at once.
  const [corridor, setCorridor] = useState<Corridor | null>(() => shared.corridors.find((k) => k.id === id) ?? null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [snack, setSnack] = useState<string | null>(null);
  const my = useMyShelter();
  // The direction chosen on the Peta comes along; else the user's own direction or towards the destination.
  const [chosenToward, setChosenToward] = useState<string | null>(params.toward ?? null);
  const toward = chosenToward ?? (corridor ? defaultDirection(corridor, my.shelter) : '');
  const directionOptions = corridor ? directionsOf(corridor).map((d) => d.toward) : [];
  const knownToward = directionOptions.includes(toward);
  const inDirection = useCallback((item: { toward: string }) => !knownToward || item.toward === toward, [knownToward, toward]);
  const hideSnack = useCallback(() => setSnack(null), []);
  const loaded = useRef<{ corridor: Corridor | null; stops: Stop[] }>({ corridor, stops: [] });

  const load = useCallback(
    async (silent = false) => {
      if (!id) {
        setNotFound(true);
        return;
      }
      if (!silent) setState((s) => (s === 'ready' ? s : 'loading'));
      try {
        const [k, s, v] = await Promise.all([
          loaded.current.corridor ?? getCorridorById(id),
          loaded.current.stops.length > 0 ? loaded.current.stops : getStopsByCorridor(id),
          getVehicles(id),
        ]);
        loaded.current = { corridor: k, stops: s };
        setCorridor(k);
        setStops(s);
        setVehicles(v);
        setState('ready');
        setErrorKind(null);
      } catch (error) {
        const kind = classifyApiError(error);
        if (kind === 'not_found') setNotFound(true);
        setErrorKind(kind);
        setState('error');
      }
    },
    [id]
  );

  // Polling only while this screen is open.
  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const crowdOf = useBusCrowd();
  const levelOf = useCallback((v: Vehicle) => crowdOf(v).level, [crowdOf]);
  const sorted = useMemo(() => sortByEta(vehicles.filter(inDirection)), [vehicles, inDirection]);
  const shownStops = useMemo(() => stops.filter(inDirection), [stops, inDirection]);
  const directions = useMemo(() => groupStopsByDirection(shownStops), [shownStops]);
  const partner = usePartnerData();
  const spotCounts = useMemo(() => spotCountByStop(shownStops, partner.spots), [shownStops, partner.spots]);
  const offRouteCount = sorted.filter((v) => v.off_route).length;
  const nearest = sorted[0];
  // "Bus padat" advice: the next bus comes about one headway later (model value, decisions.md 2026-12-06).
  const nextOk =
    nearest && hasKnownEta(nearest) && levelOf(nearest) === 'RED' && nearest.headway_min > 0
      ? sorted.slice(1).find((v) => hasKnownEta(v) && v.toward === nearest.toward && levelOf(v) !== 'RED')
      : undefined;
  const favorite = favoriteCorridors.includes(id);
  const plate = plateLabel(corridor);

  const remind = async (bus: Vehicle, minutes: number) => {
    const result = await scheduleArrivalReminder(minutes, {
      title: t('corridor.reminderTitle', { plate: bus.plate_number }),
      body: t('corridor.reminderBody', { code: plate, toward: bus.toward, minutes }),
    });
    setSnack(
      result.scheduled
        ? t('corridor.reminderSet', { minutes: Math.round(result.delaySec / 60) })
        : t('corridor.reminderDenied')
    );
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const offline = state === 'error' && errorKind === 'offline';

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <AppBar
        title={corridor ? t('corridor.title', { plate }) : ''}
        right={
          corridor ? (
            <IconButton
              icon={favorite ? 'favorit' : 'favorit-garis'}
              label={favorite ? t('map.favoriteRemove', { code: plate }) : t('map.favoriteAdd', { code: plate })}
              selected={favorite}
              onPress={() => toggleFavoriteCorridor(id)}
            />
          ) : null
        }
      />
      {notFound ? (
        <View style={styles.content}>
          <StateCard
            illustration="ilustrasi-server-error"
            title={t('corridor.notFound')}
            action={{ label: t('corridor.noBus.action'), onPress: () => router.navigate('/map') }}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} />
          }
        >
          {corridor ? (
            <View style={styles.summary}>
              <RouteText corridor={corridor} />
              <View style={styles.meta}>
                <Icon name="jam" size={24} />
                <T variant="secondary" color="text2" tabular>{hoursText(corridor)}</T>
                {corridor.fare ? (
                  <T variant="secondary" color="text2" tabular>{formatRupiah(corridor.fare, locale)}</T>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.summary}>
              <Skeleton width="80%" height={20} />
              <Skeleton width="50%" height={16} />
            </View>
          )}

          <DirectionPicker options={directionOptions} value={toward} onChange={setChosenToward} />

          {state === 'ready' ? <CorridorDestinations stops={shownStops} /> : null}

          {state === 'loading' ? (
            <Skeleton height={200} radius={radius.lg} />
          ) : offline ? (
            <View style={[styles.mapBox, { backgroundColor: c.mapLand, borderColor: c.border }]} />
          ) : (
            <LiveMap
              style={[styles.mapBox, { borderColor: c.border }]}
              label={t('map.a11y')}
              corridors={corridor ? [corridor] : []}
              stops={shownStops}
              vehicles={state === 'ready' ? sorted : []}
              focusCorridorId={id}
              focusToward={knownToward ? toward : undefined}
              fitKey={toward || undefined}
              busLabel="plate"
              levelOf={levelOf}
            />
          )}

          {state === 'loading' ? (
            <BusListSkeleton />
          ) : state === 'error' ? (
            <StateCard
              illustration={offline ? 'ilustrasi-offline' : 'ilustrasi-server-error'}
              title={offline ? t('corridor.offline.title') : t('corridor.error.title')}
              body={offline ? t('corridor.offline.body') : t('corridor.error.body')}
              action={{ label: t('common.retry'), onPress: () => load() }}
            />
          ) : (
            <>
              {nearest && nextOk ? (
                <View style={[styles.advice, { backgroundColor: c.primarySoft }]}>
                  <View style={styles.adviceText}>
                    <Icon name="headway" size={24} />
                    <T variant="body" style={{ color: c.onPrimarySoft, flex: 1 }}>
                      {t('corridor.advice', {
                        gap: nearest.headway_min,
                        level: t(`crowd.${levelOf(nextOk)}`),
                      })}
                    </T>
                  </View>
                  <Button label={t('corridor.remind')} onPress={() => remind(nextOk, nearest.headway_min)} fill />
                </View>
              ) : null}

              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <T variant="title" accessibilityRole="header" style={styles.flex}>{t('corridor.liveBuses')}</T>
                  <T variant="secondary" color="text2" tabular>{offRouteCount > 0
                      ? t('corridor.busCountOff', { n: sorted.length - offRouteCount, off: offRouteCount })
                      : t('corridor.busCount', { n: sorted.length })}</T>
                </View>
                <LiveStatus />
                {sorted.length === 0 ? (
                  <StateCard
                    illustration="ilustrasi-tidak-ada-bus"
                    title={t('corridor.noBus.title')}
                    body={t('corridor.noBus.body', { hours: hoursText(corridor) })}
                    action={{ label: t('corridor.noBus.action'), onPress: () => router.navigate('/map'), kind: 'secondary' }}
                  />
                ) : (
                  <View>
                    {sorted.map((v, i) => {
                      const next = v.expand?.next_stop;
                      return (
                        <BusRow
                          key={v.id}
                          vehicle={v}
                          corridor={corridor ?? undefined}
                          showPlate={false}
                          title={`${v.plate_number}   ${t('corridor.towardShort', { toward: noBreakHyphens(v.toward || '') })}`}
                          detail={
                            v.off_route
                              ? t('bus.offRouteRow')
                              : hasKnownEta(v) && next
                                ? t('corridor.nextStopRow', { name: noBreakHyphens(next.name), minutes: v.eta_next_stop_min })
                                : t('corridor.etaUnknown')
                          }
                          minutes={null}
                          last={i === sorted.length - 1}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          )}

          {directions.length > 0 ? (
            <View style={styles.section}>
              <T variant="title" accessibilityRole="header">{t('corridor.stops')}</T>
              {directions.map((group) => (
                <View key={group.toward} style={styles.direction}>
                  <View style={styles.sectionHead}>
                    <T variant="bodyStrong" style={styles.flex}>
                      {t('corridor.towardHeading', { toward: noBreakHyphens(group.toward) })}
                    </T>
                    <T variant="secondary" color="text2" tabular>{t('corridor.stopCount', { n: group.stops.length })}</T>
                  </View>
                  <View>
                    {group.stops.map((s, i) => (
                      <DividerRow key={s.id} last={i === group.stops.length - 1}>
                        <T variant="secondary" color="text2" tabular style={styles.seq}>{s.sequence}</T>
                        <T variant="body" style={styles.flex}>{noBreakHyphens(s.name)}</T>
                        <StopSpotCount count={spotCounts.get(s.id)} />
                      </DividerRow>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}
      <Snackbar message={snack} onHide={hideSnack} />
    </View>
  );
}

function BusListSkeleton() {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Skeleton width={200} height={24} />
        <Skeleton width={48} height={16} />
      </View>
      {[0, 1, 2].map((i) => (
        <DividerRow key={i} last={i === 2}>
          <View style={styles.skeletonText}>
            <Skeleton width="50%" height={16} />
            <Skeleton width="40%" height={16} />
          </View>
          <Skeleton width={48} height={24} />
        </DividerRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl },
  summary: { gap: spacing.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  mapBox: { height: 200, borderRadius: radius.lg, borderWidth: 1 },
  advice: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  adviceText: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  direction: { gap: spacing.xs, paddingTop: spacing.sm },
  seq: { width: 32 },
  skeletonText: { flex: 1, gap: spacing.sm },
});
