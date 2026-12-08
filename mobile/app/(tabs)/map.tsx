import { useRouter } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveMap, LiveMapHandle, MapSelection } from '../../src/components/LiveMap';
import { CorridorRow, DividerRow } from '../../src/components/Rows';
import { MAP_SHEET_COLLAPSED, MAP_SHEET_EXPANDED, STOP_CLUSTER_RADIUS_M } from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useLocation } from '../../src/context/LocationContext';
import { useMyStop } from '../../src/context/MyStopContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useI18n } from '../../src/i18n';
import { Icon } from '../../src/icons/Icon';
import { formatRupiah, noBreakHyphens } from '../../src/logic/format';
import { distanceKm } from '../../src/logic/geo';
import { hasKnownEta } from '../../src/logic/vehicles';
import { crowdLevel } from '../../src/logic/vehicles';
import { scheduleArrivalReminder } from '../../src/services/notificationService';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { Corridor, Stop, Vehicle } from '../../src/types/transit';
import { Button } from '../../src/ui/Button';
import { CrowdChip } from '../../src/ui/CrowdChip';
import { IconButton } from '../../src/ui/IconButton';
import { HealthBanner, LiveStatus } from '../../src/ui/LiveStatus';
import { DraggableSheet } from '../../src/ui/DraggableSheet';
import { Plate, plateLabel } from '../../src/ui/Plate';
import { Skeleton } from '../../src/ui/Skeleton';
import { Snackbar } from '../../src/ui/Snackbar';
import { StateCard } from '../../src/ui/StateCard';
import { T } from '../../src/ui/T';
import { Tag } from '../../src/ui/Tag';

export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const live = useLiveData();
  const location = useLocation();
  const { favoriteCorridors, toggleFavoriteCorridor } = useAuth();
  const mapRef = useRef<LiveMapHandle>(null);
  const [studentOnly, setStudentOnly] = useState(false);
  const [selection, setSelection] = useState<MapSelection>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  // Tapping a bus or stop opens the sheet so its details are visible.
  const select = useCallback((next: MapSelection) => {
    setSelection(next);
    if (next) setSheetOpen(true);
  }, []);
  const [snack, setSnack] = useState<string | null>(null);
  const hideSnack = useCallback(() => setSnack(null), []);

  const corridors = useMemo(
    () => (studentOnly ? live.corridors.filter((k) => k.student_friendly) : live.corridors),
    [live.corridors, studentOnly]
  );
  const visibleIds = useMemo(() => new Set(corridors.map((k) => k.id)), [corridors]);
  const vehicles = useMemo(() => live.vehicles.filter((v) => visibleIds.has(v.corridor)), [live.vehicles, visibleIds]);
  const stops = useMemo(() => live.stops.filter((s) => visibleIds.has(s.corridor)), [live.stops, visibleIds]);
  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);
  const busCount = (id: string) => live.vehicles.filter((v) => v.corridor === id).length;

  const selectedBus = selection?.kind === 'bus' ? live.vehicles.find((v) => v.id === selection.id) : undefined;
  const selectedStop = selection?.kind === 'stop' ? live.stops.find((s) => s.id === selection.id) : undefined;
  const failed = live.staticState === 'error' || (live.liveState === 'error' && live.vehicles.length === 0);
  const offline = live.errorKind === 'offline';

  const onMyLocation = async () => {
    if (location.permission !== 'granted') {
      await location.requestPermission();
      return;
    }
    if (location.position) mapRef.current?.centerOn(location.position);
    else await location.refreshPosition();
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <LiveMap
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        label={t('map.a11y')}
        corridors={failed ? [] : corridors}
        stops={failed ? [] : stops}
        vehicles={failed ? [] : vehicles}
        user={location.permission === 'granted' ? location.position : null}
        selection={selection}
        onSelect={select}
        bottomInset={320}
        topInset={56}
        startAtUser={location.inBandung}
      />

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        {failed ? (
          <View />
        ) : (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: studentOnly }}
            accessibilityLabel={t('map.studentFriendly')}
            onPress={() => setStudentOnly((v) => !v)}
            style={[
              styles.floating,
              { backgroundColor: studentOnly ? c.primarySoft : c.surface, borderColor: studentOnly ? c.primary : c.border },
            ]}
          >
            <T variant="secondaryStrong" style={{ color: studentOnly ? c.onPrimarySoft : c.text }}>{t('map.studentFriendly')}</T>
          </Pressable>
        )}
        <View style={[styles.floating, styles.status, { backgroundColor: c.surface, borderColor: c.border }]}>
          {live.liveState === 'loading' ? <Skeleton width={120} height={20} /> : <LiveStatus short />}
        </View>
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.mapFoot} pointerEvents="box-none">
          <View style={[styles.attribution, { backgroundColor: c.surface }]}>
            <T variant="label" color="text2">{t('map.attribution')}</T>
          </View>
          <IconButton
            icon="lokasi"
            label={t('map.myLocation')}
            onPress={onMyLocation}
            style={[styles.round, { backgroundColor: c.surface, borderColor: c.border }]}
          />
        </View>
        <DraggableSheet
          style={styles.sheet}
          collapsedHeight={MAP_SHEET_COLLAPSED}
          expandedHeight={MAP_SHEET_EXPANDED}
          expanded={sheetOpen}
          onExpandedChange={setSheetOpen}
        >
          {selectedBus ? (
            <BusSheet
              bus={selectedBus}
              corridor={corridorById.get(selectedBus.corridor)}
              onClose={() => setSelection(null)}
              onOpenCorridor={(id) => router.push({ pathname: '/corridor/[id]', params: { id } })}
              onReminder={setSnack}
            />
          ) : selectedStop ? (
            <StopSheet
              stop={selectedStop}
              corridorById={corridorById}
              onClose={() => setSelection(null)}
              onSet={(name) => {
                setSelection(null);
                setSnack(t('map.myStopSet', { name }));
              }}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.sheetContent}>
              <HealthBanner />
              {location.permission === 'denied' || location.permission === 'undetermined' ? (
                <View style={[styles.banner, { backgroundColor: c.primarySoft }]}>
                  <Icon name="state-gps-off" size={24} />
                  <T variant="secondary" style={{ color: c.onPrimarySoft, flex: 1 }}>{t('map.locationDenied')}</T>
                  <Button kind="text" label={t('common.allow')} onPress={location.requestPermission} />
                </View>
              ) : null}
              {live.staticState === 'loading' ? (
                <ListSkeleton />
              ) : failed ? (
                <StateCard
                  bare
                  icon={offline ? 'state-offline' : 'state-gangguan'}
                  title={offline ? t('map.offline.title') : t('map.error.title')}
                  body={offline ? t('map.offline.body') : t('map.error.body')}
                  action={{ label: t('common.retry'), onPress: live.reload }}
                />
              ) : (
                <>
                  <View style={styles.sheetHead}>
                    <T variant="title" accessibilityRole="header">{t('map.corridors')}</T>
                    <T variant="secondary" color="text2" tabular>{t('map.busLiveCount', { n: vehicles.length })}</T>
                  </View>
                  {corridors.length === 0 ? <T variant="secondary" color="text2">{t('map.empty')}</T> : null}
                  {corridors.map((k, i) => (
                    <CorridorRow
                      key={k.id}
                      corridor={k}
                      meta={t('map.rowMeta', { n: busCount(k.id), fare: formatRupiah(k.fare, locale) })}
                      favorite={favoriteCorridors.includes(k.id)}
                      onToggleFavorite={() => toggleFavoriteCorridor(k.id)}
                      onPress={() => router.push({ pathname: '/corridor/[id]', params: { id: k.id } })}
                      last={i === corridors.length - 1}
                    />
                  ))}
                </>
              )}
            </ScrollView>
          )}
        </DraggableSheet>
      </View>
      <Snackbar message={snack} onHide={hideSnack} bottom={spacing.lg} />
    </View>
  );
}

function ListSkeleton() {
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.sheetHead}>
        <Skeleton width={100} height={24} />
        <Skeleton width={72} height={16} />
      </View>
      {[0, 1, 2].map((i) => (
        <DividerRow key={i} last={i === 2}>
          <Skeleton width={44} height={44} radius={radius.md} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Skeleton width="80%" height={16} />
            <Skeleton width="50%" height={14} />
          </View>
        </DividerRow>
      ))}
    </View>
  );
}

function BusSheet({
  bus,
  corridor,
  onClose,
  onOpenCorridor,
  onReminder,
}: {
  bus: Vehicle;
  corridor?: Corridor;
  onClose: () => void;
  onOpenCorridor: (id: string) => void;
  onReminder: (message: string) => void;
}) {
  const { t } = useI18n();
  const my = useMyShelter();
  const nextStop = bus.expand?.next_stop;
  const known = hasKnownEta(bus) && nextStop;
  // Reminder only when this bus is heading to the user's stop (ETA estimated in the app).
  const arrival = my.arrivals.find((a) => a.vehicle.id === bus.id);

  const remind = async () => {
    if (!arrival) return;
    const result = await scheduleArrivalReminder(arrival.minutes, {
      title: t('corridor.reminderTitle', { plate: bus.plate_number }),
      body: t('corridor.reminderBody', { code: plateLabel(corridor), toward: bus.toward, minutes: arrival.minutes }),
    });
    onReminder(
      result.scheduled
        ? t('corridor.reminderSet', { minutes: Math.round(result.delaySec / 60) })
        : t('corridor.reminderDenied')
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.sheetContent}>
      <View style={styles.sheetTitleRow}>
        <Plate corridor={corridor} />
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong">{t('map.toward', { toward: noBreakHyphens(bus.toward || corridor?.destination || '') })}</T>
          <T variant="secondary" color="text2">{bus.plate_number}</T>
        </View>
        <IconButton icon="tutup" label={t('common.close')} onPress={onClose} />
      </View>
      <View style={styles.chipRow}>
        <CrowdChip status={crowdLevel(bus)} percent={bus.load_factor} kind="chip" />
        <Tag kind="estimate" />
      </View>
      {known ? (
        <View style={styles.nextStop}>
          <Icon name="halte" size={24} />
          <View style={{ flex: 1 }}>
            <T variant="secondary" color="text2">{t('map.nextStop')}</T>
            <T variant="body" tabular>
              {t('map.nextStopValue', { name: noBreakHyphens(nextStop!.name), minutes: bus.eta_next_stop_min })}
            </T>
          </View>
        </View>
      ) : null}
      {arrival ? <Button label={t('corridor.remind')} onPress={remind} fill /> : null}
      <Button kind="text" label={t('map.seeCorridor', { code: plateLabel(corridor) })} onPress={() => onOpenCorridor(bus.corridor)} style={styles.center} />
    </ScrollView>
  );
}

function StopSheet({
  stop,
  corridorById,
  onClose,
  onSet,
}: {
  stop: Stop;
  corridorById: Map<string, Corridor>;
  onClose: () => void;
  onSet: (name: string) => void;
}) {
  const { t } = useI18n();
  const { stops } = useLiveData();
  const { setMyStop } = useMyStop();
  const corridors = useMemo(() => {
    const ids = new Set(
      stops
        .filter((s) => s.name === stop.name && distanceKm(s, stop) * 1000 <= STOP_CLUSTER_RADIUS_M)
        .map((s) => s.corridor)
    );
    return Array.from(ids).map((id) => corridorById.get(id)).filter((k): k is Corridor => Boolean(k));
  }, [stops, stop, corridorById]);
  return (
    <ScrollView contentContainerStyle={styles.sheetContent}>
      <View style={styles.sheetTitleRow}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <T variant="title">{noBreakHyphens(stop.name)}</T>
          {stop.toward ? <T variant="secondary" color="text2">{t('home.toward', { toward: noBreakHyphens(stop.toward) })}</T> : null}
          {stop.facilities ? <T variant="secondary" color="text2">{t('map.stopFacilities', { facilities: stop.facilities })}</T> : null}
        </View>
        <IconButton icon="tutup" label={t('common.close')} onPress={onClose} />
      </View>
      <T variant="secondary" color="text2">{t('map.stopCorridors')}</T>
      <View style={styles.chipRow}>
        {corridors.map((k) => (
          <Plate key={k.id} corridor={k} />
        ))}
      </View>
      <Button
        label={t('map.makeMyStop')}
        fill
        onPress={() => {
          setMyStop(stop.id);
          onSet(stop.name);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  floating: {
    minHeight: TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  status: { flexShrink: 1 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  mapFoot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  attribution: { paddingHorizontal: spacing.xs, borderRadius: radius.xs, opacity: 0.9 },
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    marginRight: spacing.sm,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
    elevation: 8,
  },
  sheetContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  chipRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm },
  nextStop: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.md },
  center: { alignSelf: 'center' },
});
