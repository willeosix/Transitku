import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveMap, LiveMapHandle, MapSelection } from '../../src/components/LiveMap';
import { PartnerNearbySection } from '../../src/components/PartnerNearby';
import { PartnerSearchRow } from '../../src/components/PartnerParts';
import { PartnerSpotSheet } from '../../src/components/PartnerSpotSheet';
import { BusRow, CorridorRow, DividerRow, RouteText, useHoursText } from '../../src/components/Rows';
import { MAP_SHEET_COLLAPSED, MAP_SHEET_EXPANDED, NEXT_BUSES_COUNT, PARTNER_SEARCH_MAX, STOP_CLUSTER_RADIUS_M } from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useLocation } from '../../src/context/LocationContext';
import { useMyStop } from '../../src/context/MyStopContext';
import { usePartnerData } from '../../src/context/PartnerDataContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useStopArrivals } from '../../src/hooks/useStopArrivals';
import { useI18n } from '../../src/i18n';
import { Icon } from '../../src/icons/Icon';
import { formatRupiah, noBreakHyphens } from '../../src/logic/format';
import { defaultDirection, directionsOf } from '../../src/logic/direction';
import { distanceKm } from '../../src/logic/geo';
import { stopReport } from '../../src/logic/liveReports';
import { spotKey, spotSearchResults } from '../../src/logic/partners';
import { onRoute } from '../../src/logic/route';
import { filterCorridors } from '../../src/logic/search';
import { hasKnownEta } from '../../src/logic/vehicles';
import { scheduleArrivalReminder } from '../../src/services/notificationService';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { PartnerSpot } from '../../src/types/partner';
import { Corridor, Stop, Vehicle } from '../../src/types/transit';
import { Button } from '../../src/ui/Button';
import { DirectionPicker } from '../../src/ui/DirectionPicker';
import { BusCrowd, ReportedNote, useBusCrowd } from '../../src/ui/BusCrowd';
import { IconButton } from '../../src/ui/IconButton';
import { HealthBanner, LiveStatus } from '../../src/ui/LiveStatus';
import { DraggableSheet, SheetPosition } from '../../src/ui/DraggableSheet';
import { Segmented } from '../../src/ui/Segmented';
import { Plate, plateLabel } from '../../src/ui/Plate';
import { SearchField } from '../../src/ui/SearchField';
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
  const [query, setQuery] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusToward, setFocusToward] = useState('');
  const my = useMyShelter();
  const [selection, setSelection] = useState<MapSelection>(null);
  const [sheetPos, setSheetPos] = useState<SheetPosition>('expanded');
  // Opening something shows the sheet; it stays full screen when it already is.
  const openSheet = useCallback(() => setSheetPos((p) => (p === 'collapsed' ? 'expanded' : p)), []);
  // Full screen reaches just below the status bar; measured, so it follows the keyboard (adjustResize).
  const [screenH, setScreenH] = useState(0);
  type Scope = 'all' | 'corridors' | 'places';
  const [scope, setScope] = useState<Scope>('all');
  const partner = usePartnerData();
  // "Wisata & Cerita" layer: off by default, not kept after the app closes.
  const [layerOn, setLayerOn] = useState(false);
  const [openSpot, setOpenSpot] = useState<PartnerSpot | null>(null);
  const spotByKey = useMemo(() => new Map(partner.spots.map((s) => [spotKey(s), s])), [partner.spots]);
  // Tapping a bus or stop opens the sheet so its details are visible; a partner pin opens the place sheet.
  const select = useCallback(
    (next: MapSelection) => {
      if (next?.kind === 'place') {
        setOpenSpot(spotByKey.get(next.id) ?? null);
        return;
      }
      setSelection(next);
      if (next) openSheet();
    },
    [spotByKey, openSheet]
  );
  const [snack, setSnack] = useState<string | null>(null);
  const hideSnack = useCallback(() => setSnack(null), []);

  // Opened on a given stop (from a partner place sheet): centre on it and open its sheet.
  const params = useLocalSearchParams<{ stop?: string; layer?: string }>();
  const stopParam = typeof params.stop === 'string' ? params.stop : '';
  const layerParam = params.layer === 'partners';
  // Opened from "Lihat semua di Peta" on Beranda: turn the partner layer on.
  useEffect(() => {
    if (!layerParam) return;
    setLayerOn(true);
    router.setParams({ layer: undefined });
  }, [layerParam, router]);
  const openStop = useCallback(
    (target: Stop) => {
      Keyboard.dismiss();
      setFocusId(null);
      select({ kind: 'stop', id: target.id });
      mapRef.current?.centerOn(target);
    },
    [select]
  );
  useEffect(() => {
    if (!stopParam) return;
    const target = live.stops.find((s) => s.id === stopParam);
    if (!target) return; // Waits for the stop list; runs again when it arrives.
    setQuery('');
    openStop(target);
    // Clear the parameter so the same stop can be opened again later.
    router.setParams({ stop: undefined });
  }, [stopParam, live.stops, openStop, router]);

  const crowdOf = useBusCrowd();
  const levelOf = useCallback((v: Vehicle) => crowdOf(v).level, [crowdOf]);
  // The filter shows only once partner places exist; without them the list is corridors only.
  const hasPlaces = partner.spots.length > 0;
  const shownScope: Scope = hasPlaces ? scope : 'corridors';
  const listed = useMemo(
    () => (shownScope === 'places' ? [] : filterCorridors(live.corridors, query)),
    [live.corridors, query, shownScope]
  );
  const places = useMemo(
    () =>
      shownScope === 'corridors'
        ? []
        : shownScope === 'places'
          ? spotSearchResults(partner.spots, query, live.stops, live.corridors, partner.spots.length, true)
          : spotSearchResults(partner.spots, query, live.stops, live.corridors, PARTNER_SEARCH_MAX),
    [partner.spots, query, live.stops, live.corridors, shownScope]
  );
  // A focused corridor shows only its own buses and stops in one direction; other lines stay as faded context.
  const inFocus = useCallback(
    (item: { corridor: string; toward: string }) => item.corridor === focusId && item.toward === focusToward,
    [focusId, focusToward]
  );
  const vehicles = useMemo(() => (focusId ? live.vehicles.filter(inFocus) : live.vehicles), [live.vehicles, focusId, inFocus]);
  const stops = useMemo(() => (focusId ? live.stops.filter(inFocus) : live.stops), [live.stops, focusId, inFocus]);
  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);
  // Live counts leave out off-route buses (depot trip, detour).
  const busCount = (id: string) => onRoute(live.vehicles).filter((v) => v.corridor === id).length;

  const focused = focusId ? corridorById.get(focusId) : undefined;
  const focus = (id: string) => {
    const corridor = corridorById.get(id);
    if (!corridor) return;
    Keyboard.dismiss();
    setSelection(null);
    setFocusToward(defaultDirection(corridor, my.shelter));
    setFocusId(id);
    openSheet();
  };

  // Back closes the open bus or stop first, then the corridor focus, then leaves the tab as usual.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (sheetPos === 'full') {
          setSheetPos('expanded');
          return true;
        }
        if (selection) {
          setSelection(null);
          return true;
        }
        if (focusId) {
          setFocusId(null);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [selection, focusId, sheetPos])
  );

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
    <View style={[styles.screen, { backgroundColor: c.background }]} onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}>
      <LiveMap
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        label={t('map.a11y')}
        corridors={failed ? [] : live.corridors}
        stops={failed ? [] : stops}
        vehicles={failed ? [] : vehicles}
        focusCorridorId={focusId ?? undefined}
        focusToward={focusId ? focusToward : undefined}
        fitKey={focusId ? `${focusId}:${focusToward}` : undefined}
        levelOf={levelOf}
        user={location.permission === 'granted' ? location.position : null}
        selection={openSpot ? { kind: 'place', id: spotKey(openSpot) } : selection}
        onSelect={select}
        spots={layerOn && !failed ? partner.spots : undefined}
        bottomInset={320}
        topInset={56}
        startAtUser={location.inBandung}
      />

      <View style={[styles.topBar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={[styles.floating, styles.status, { backgroundColor: c.surface, borderColor: c.border }]}>
          {live.liveState === 'loading' ? <Skeleton width={120} height={20} /> : <LiveStatus short />}
        </View>
        {partner.spots.length > 0 && !failed ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t('partner.layer.label')}
            accessibilityHint={layerOn ? t('partner.layer.hintOn') : t('partner.layer.hintOff')}
            accessibilityState={{ checked: layerOn }}
            onPress={() => setLayerOn((on) => !on)}
            style={({ pressed }) => [
              styles.floating,
              styles.layerChip,
              layerOn
                ? { backgroundColor: c.primarySoft, borderColor: c.primary }
                : { backgroundColor: c.surface, borderColor: c.border },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon name={layerOn ? 'centang' : 'cerita'} size={24} />
            <T variant="secondaryStrong" style={{ color: layerOn ? c.onPrimarySoft : c.text }}>{t('partner.layer.label')}</T>
          </Pressable>
        ) : null}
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
          fullHeight={screenH - insets.top - spacing.sm}
          position={sheetPos}
          onPositionChange={setSheetPos}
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
              onOpenCorridor={(id) => router.push({ pathname: '/corridor/[id]', params: { id } })}
            />
          ) : focused ? (
            <FocusSheet
              corridor={focused}
              busCount={onRoute(vehicles).length}
              toward={focusToward}
              onToward={(toward) => {
                setSelection(null);
                setFocusToward(toward);
              }}
              onClose={() => setFocusId(null)}
              onOpen={() => router.push({ pathname: '/corridor/[id]', params: { id: focused.id, toward: focusToward } })}
            />
          ) : (
            <ScrollView contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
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
                  {shownScope !== 'places' ? (
                    <View style={styles.sheetHead}>
                      <T variant="title" accessibilityRole="header">{t('map.corridors')}</T>
                      <T variant="secondary" color="text2" tabular>{t('map.busLiveCount', { n: onRoute(vehicles).length })}</T>
                    </View>
                  ) : null}
                  <SearchField
                    value={query}
                    onChangeText={(text) => {
                      setQuery(text);
                      setSheetPos('full');
                    }}
                    onFocus={() => setSheetPos('full')}
                    label={t('map.searchLabel')}
                    placeholder={t('map.searchPlaceholder')}
                  />
                  {hasPlaces ? (
                    <Segmented
                      label={t('map.scope.label')}
                      value={shownScope}
                      onChange={setScope}
                      options={[
                        { key: 'all', label: t('map.scope.all') },
                        { key: 'corridors', label: t('map.scope.corridors') },
                        { key: 'places', label: t('map.scope.places') },
                      ]}
                    />
                  ) : null}
                  {shownScope !== 'places' && live.corridors.length === 0 ? (
                    <T variant="secondary" color="text2">{t('map.empty')}</T>
                  ) : listed.length === 0 && places.length === 0 ? (
                    <T variant="secondary" color="text2">
                      {shownScope === 'corridors'
                        ? t('map.noMatchCorridor', { query: query.trim() })
                        : shownScope === 'places'
                          ? t('partner.search.noMatch', { query: query.trim() })
                          : t('map.noMatch', { query: query.trim() })}
                    </T>
                  ) : null}
                  {listed.map((k, i) => (
                    <CorridorRow
                      key={k.id}
                      corridor={k}
                      meta={t('map.rowMeta', { n: busCount(k.id), fare: formatRupiah(k.fare, locale) })}
                      favorite={favoriteCorridors.includes(k.id)}
                      onToggleFavorite={() => toggleFavoriteCorridor(k.id)}
                      onPress={() => focus(k.id)}
                      last={i === listed.length - 1}
                    />
                  ))}
                  {places.length > 0 ? (
                    <View style={styles.placeHead}>
                      <T variant="bodyStrong" accessibilityRole="header">{t('partner.search.title')}</T>
                      <T variant="secondary" color="text2" tabular>{t('partner.search.count', { n: places.length })}</T>
                    </View>
                  ) : null}
                  {places.map((result, i) => (
                    <PartnerSearchRow
                      key={spotKey(result.spot)}
                      result={result}
                      corridorById={corridorById}
                      last={i === places.length - 1}
                      onPress={() => {
                        Keyboard.dismiss();
                        setOpenSpot(result.spot);
                      }}
                    />
                  ))}
                </>
              )}
            </ScrollView>
          )}
        </DraggableSheet>
      </View>
      <Snackbar message={snack} onHide={hideSnack} bottom={spacing.lg} />
      <PartnerSpotSheet spot={openSpot} onClose={() => setOpenSpot(null)} />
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
      {bus.off_route ? null : (
        <View style={styles.chipRow}>
          <BusCrowd vehicle={bus} kind="chip" />
          <Tag kind="estimate" />
        </View>
      )}
      {bus.off_route ? (
        <View style={styles.nextStop}>
          <Icon name="koridor" size={24} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">{t('bus.offRoute')}</T>
            <T variant="secondary" color="text2">{t('bus.offRouteBody', { code: plateLabel(corridor) })}</T>
          </View>
        </View>
      ) : known ? (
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
  onOpenCorridor,
}: {
  stop: Stop;
  corridorById: Map<string, Corridor>;
  onClose: () => void;
  onSet: (name: string) => void;
  onOpenCorridor: (id: string) => void;
}) {
  const { t } = useI18n();
  const { stops, freshReports } = useLiveData();
  const { setMyStop } = useMyStop();
  // The halte: same-name stop records nearby, one per corridor and direction.
  const cluster = useMemo(
    () => stops.filter((s) => s.name === stop.name && distanceKm(s, stop) * 1000 <= STOP_CLUSTER_RADIUS_M),
    [stops, stop]
  );
  const corridors = useMemo(() => {
    const ids = new Set(cluster.map((s) => s.corridor));
    return Array.from(ids).map((id) => corridorById.get(id)).filter((k): k is Corridor => Boolean(k));
  }, [cluster, corridorById]);
  const { arrivals, state } = useStopArrivals(cluster);
  const queue = stopReport(freshReports, new Set(cluster.map((s) => s.id)));
  const shown = arrivals.slice(0, NEXT_BUSES_COUNT + 1);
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
      {queue ? (
        <View style={{ gap: spacing.xs }}>
          <T variant="body">{t(`reported.queue.${queue.level}`)}</T>
          <ReportedNote summary={queue} />
        </View>
      ) : null}
      <T variant="secondary" color="text2">{t('map.stopCorridors')}</T>
      <View style={[styles.chipRow, styles.plates]}>
        {corridors.map((k) => (
          <Plate key={k.id} corridor={k} />
        ))}
      </View>
      <View style={styles.sheetHead}>
        <T variant="bodyStrong" accessibilityRole="header">{t('map.stopArrivals')}</T>
        <Tag kind="estimate" />
      </View>
      {state === 'loading' ? (
        <View>
          {[0, 1].map((i) => (
            <DividerRow key={i} last={i === 1}>
              <Skeleton width={44} height={44} radius={radius.md} />
              <View style={{ flex: 1, gap: spacing.sm }}>
                <Skeleton width="70%" height={16} />
                <Skeleton width="40%" height={16} />
              </View>
            </DividerRow>
          ))}
        </View>
      ) : state === 'error' ? (
        <T variant="secondary" color="text2">{t('map.stopArrivalsError')}</T>
      ) : shown.length === 0 ? (
        <T variant="secondary" color="text2">{t('map.stopNoBus')}</T>
      ) : (
        <View>
          {shown.map((a, i) => (
            <BusRow
              key={a.vehicle.id}
              vehicle={a.vehicle}
              corridor={corridorById.get(a.vehicle.corridor)}
              minutes={a.minutes}
              last={i === shown.length - 1}
              onPress={() => onOpenCorridor(a.vehicle.corridor)}
            />
          ))}
        </View>
      )}
      <Button
        label={t('map.makeMyStop')}
        fill
        onPress={() => {
          setMyStop(stop.id);
          onSet(stop.name);
        }}
      />
      <PartnerNearbySection stop={stop} headingVariant="bodyStrong" />
    </ScrollView>
  );
}

function FocusSheet({
  corridor,
  busCount,
  toward,
  onToward,
  onClose,
  onOpen,
}: {
  corridor: Corridor;
  busCount: number;
  toward: string;
  onToward: (toward: string) => void;
  onClose: () => void;
  onOpen: () => void;
}) {
  const { t, locale } = useI18n();
  const hoursText = useHoursText();
  return (
    <ScrollView contentContainerStyle={styles.sheetContent}>
      <View style={styles.sheetTitleRow}>
        <Plate corridor={corridor} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <RouteText corridor={corridor} />
          <T variant="secondary" color="text2" tabular>
            {t('map.rowMeta', { n: busCount, fare: formatRupiah(corridor.fare, locale) })}
          </T>
          <T variant="secondary" color="text2" tabular>{hoursText(corridor)}</T>
        </View>
        <IconButton icon="tutup" label={t('map.showAll')} onPress={onClose} />
      </View>
      <DirectionPicker options={directionsOf(corridor).map((d) => d.toward)} value={toward} onChange={onToward} />
      <Button label={t('map.seeDetail')} fill onPress={onOpen} />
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
    justifyContent: 'flex-end',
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
  layerChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.sm },
  placeHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.md,
  },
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
  plates: { justifyContent: 'flex-start' },
});
