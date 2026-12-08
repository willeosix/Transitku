import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DividerRow } from '../../src/components/Rows';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useI18n } from '../../src/i18n';
import { Icon, IconName } from '../../src/icons/Icon';
import { dataAgeSec } from '../../src/logic/dataAge';
import { ApiErrorKind, classifyApiError } from '../../src/logic/errors';
import { noBreakHyphens } from '../../src/logic/format';
import { hasGps } from '../../src/logic/reports';
import { filterReports } from '../../src/logic/search';
import { nearestStops } from '../../src/logic/stops';
import { getCrowdReports, reportPhotoSource } from '../../src/services/transitService';
import { reportReturn, reportSent } from '../../src/state/reportFlow';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { CrowdReport, CrowdStatus, ReportType } from '../../src/types/transit';
import { Button } from '../../src/ui/Button';
import { useCrowdColors } from '../../src/ui/CrowdChip';
import { ageText } from '../../src/ui/LiveStatus';
import { PlateChip } from '../../src/ui/Plate';
import { SearchField } from '../../src/ui/SearchField';
import { Sheet } from '../../src/ui/Sheet';
import { Skeleton } from '../../src/ui/Skeleton';
import { Snackbar } from '../../src/ui/Snackbar';
import { StateCard } from '../../src/ui/StateCard';
import { T } from '../../src/ui/T';
import { Tag } from '../../src/ui/Tag';

type Filter = 'all' | ReportType;
type LoadState = 'loading' | 'ready' | 'error';

const FILTERS: Filter[] = ['all', 'FULL', 'QUEUE', 'TRAFFIC'];
export const REPORT_ICON: Record<ReportType, IconName> = {
  FULL: 'lapor-penuh',
  QUEUE: 'lapor-antre',
  TRAFFIC: 'lapor-macet',
};

/** Sample reports from the seed are marked in the note; there is no separate field. */
const SAMPLE_PREFIX = '(Contoh)';

export default function ReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const [reports, setReports] = useState<CrowdReport[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [errorKind, setErrorKind] = useState<ApiErrorKind | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const live = useLiveData();
  const [refreshing, setRefreshing] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [justSent, setJustSent] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const hideSnack = useCallback(() => setSnack(null), []);

  const load = useCallback(async () => {
    try {
      const items = await getCrowdReports();
      setReports(items);
      setState('ready');
      setErrorKind(null);
    } catch (error) {
      setErrorKind(classifyApiError(error));
      setState((s) => (s === 'ready' && reports.length > 0 ? 'ready' : 'error'));
    }
  }, [reports.length]);

  useFocusEffect(
    useCallback(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  useEffect(
    () =>
      reportSent.subscribe((report) => {
        setReports((list) => [report, ...list.filter((r) => r.id !== report.id)]);
        setJustSent(report.id);
        setSnack(t('reports.sent'));
        setFilter('all');
        setQuery('');
      }),
    [t]
  );

  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);
  // Searches the loaded page of reports (the newest REPORTS_PAGE_SIZE), not the whole history.
  const visible = useMemo(() => {
    const typed = filter === 'all' ? reports : reports.filter((r) => r.report_type === filter);
    // A report with GPS but no stop is listed as "Dekat <stop>", so search finds it by that name too.
    const nearStopName = (r: CrowdReport) =>
      hasGps(r) ? nearestStops(live.stops, { latitude: r.latitude!, longitude: r.longitude! }, 1)[0]?.stop.name : undefined;
    return filterReports(typed, query, corridorById, nearStopName);
  }, [reports, filter, query, corridorById, live.stops]);
  const offline = state === 'error' && errorKind === 'offline';

  const onReport = () => {
    if (!user) {
      setGateOpen(true);
      return;
    }
    router.push('/report/new');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={styles.head}>
        <T variant="display" accessibilityRole="header">{t('reports.title')}</T>
        <T variant="secondary" color="text2">{t('reports.subtitle')}</T>
      </View>

      {state === 'ready' && reports.length > 0 ? (
        <View style={styles.tools}>
          <View style={styles.search}>
            <SearchField
              value={query}
              onChangeText={setQuery}
              label={t('reports.searchLabel')}
              placeholder={t('reports.searchPlaceholder')}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map((f) => {
              const selected = filter === f;
              return (
                <Pressable
                  key={f}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setFilter(f)}
                  style={styles.chipTouch}
                >
                  <View
                    style={[
                      styles.chip,
                      selected
                        ? { backgroundColor: c.primary, borderColor: c.primary }
                        : { backgroundColor: c.surface, borderColor: c.border },
                    ]}
                  >
                    <T variant="secondaryStrong" style={{ color: selected ? c.onPrimary : c.text }}>
                      {t(f === 'all' ? 'reports.filter.all' : `reports.filter.${f}`)}
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {state === 'loading' ? (
        <ListSkeleton />
      ) : state === 'error' ? (
        <ScrollView contentContainerStyle={styles.stateWrap}>
          <StateCard
            illustration={offline ? 'ilustrasi-offline' : 'ilustrasi-server-error'}
            title={offline ? t('reports.offline.title') : t('reports.error.title')}
            body={offline ? t('reports.offline.body') : t('reports.error.body')}
            action={{ label: t('common.retry'), onPress: load, kind: 'secondary' }}
          />
        </ScrollView>
      ) : reports.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.stateWrap}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} />}
        >
          <StateCard illustration="ilustrasi-laporan-kosong" title={t('reports.empty.title')} body={t('reports.empty.body')} />
        </ScrollView>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.primary} colors={[c.primary]} />}
          ListHeaderComponent={
            <View style={styles.listHead}>
              <T variant="bodyStrong" accessibilityRole="header">{t('reports.latest')}</T>
              <T variant="secondary" color="text2" tabular>{t('reports.count', { n: visible.length })}</T>
            </View>
          }
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <T variant="secondary" color="text2">
              {query.trim() ? t('reports.noMatch', { query: query.trim() }) : t('reports.emptyFilter')}
            </T>
          }
          renderItem={({ item, index }) => (
            <ReportRow report={item} last={index === visible.length - 1} highlight={item.id === justSent} />
          )}
        />
      )}

      <View style={[styles.bottomBar, { backgroundColor: c.surface, borderTopColor: c.line }]}>
        {offline ? <T variant="secondary" color="text2" style={styles.reason}>{t('reports.offline.reason')}</T> : null}
        <Button label={t('reports.action')} onPress={onReport} disabled={offline} fill />
      </View>
      <Snackbar message={snack} onHide={hideSnack} check bottom={96} />

      <Sheet visible={gateOpen} onClose={() => setGateOpen(false)} title={t('reports.loginGate.title')} closeButton>
        <T variant="body" color="text2" style={styles.gateBody}>{t('reports.loginGate.body')}</T>
        <Button
          label={t('reports.loginGate.action')}
          fill
          onPress={() => {
            setGateOpen(false);
            reportReturn.request();
            router.navigate('/account');
          }}
        />
      </Sheet>
    </View>
  );
}

/** Thumbnail of the report photo: grey box while loading, a short line of text if it fails. */
function ReportPhoto({ report }: { report: CrowdReport }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const source = reportPhotoSource(report, true);
  if (!source) return null;
  if (failed) return <T variant="secondary" color="text2">{t('reports.photoError')}</T>;
  return (
    <Image
      source={source}
      onError={() => setFailed(true)}
      resizeMode="cover"
      accessibilityLabel={t('reports.photoA11y')}
      accessibilityIgnoresInvertColors
      style={[styles.photo, { backgroundColor: c.line }]}
    />
  );
}

function ReportRow({ report, last, highlight }: { report: CrowdReport; last: boolean; highlight: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const live = useLiveData();
  const type: ReportType = report.report_type || 'FULL';
  const level: CrowdStatus | null = report.reported_status || null;
  const levelColors = useCrowdColors(level ?? 'GREEN');
  const vehicle = report.expand?.vehicle;
  const corridor = vehicle?.expand?.corridor ?? live.corridors.find((k) => k.id === vehicle?.corridor);
  const stop = report.expand?.stop;
  const gps = hasGps(report);
  const near = useMemo(
    () =>
      !vehicle && !stop && gps
        ? nearestStops(live.stops, { latitude: report.latitude!, longitude: report.longitude! }, 1)[0]?.stop
        : undefined,
    [vehicle, stop, gps, live.stops, report.latitude, report.longitude]
  );
  const sample = report.note.trim().startsWith(SAMPLE_PREFIX);
  const note = sample ? report.note.trim().slice(SAMPLE_PREFIX.length).trim() : report.note.trim();
  const age = ageText(t, dataAgeSec(report.created, live.now), true);

  return (
    <View style={[styles.rowWrap, highlight && { backgroundColor: c.primarySoft, borderRadius: radius.md }]}>
      <DividerRow last={last || highlight}>
        <View style={styles.rowContent}>
          <View style={[styles.typeTile, { backgroundColor: highlight ? c.surface : c.primarySoft }]}>
            <Icon name={REPORT_ICON[type]} size={24} />
          </View>
          <View style={styles.rowText}>
            {vehicle ? (
              <View style={styles.titleRow}>
                <PlateChip corridor={corridor} />
                <T variant="bodyStrong">{vehicle.plate_number}</T>
              </View>
            ) : (
              <T variant="bodyStrong">
                {stop
                  ? noBreakHyphens(stop.name)
                  : near
                    ? t('reports.near', { name: noBreakHyphens(near.name) })
                    : t('reports.unknownPlace')}
              </T>
            )}
            <T variant="secondary" color="text2">
              {t(`reports.type.${type}`)}
              {level ? (
                <>
                  {', '}
                  <T variant="secondaryStrong" style={{ color: levelColors.text }}>
                    {t(`reports.level.${type}.${level}`)}
                  </T>
                </>
              ) : null}
            </T>
            {vehicle?.toward ? (
              <T variant="secondary" color="text2">{t('map.toward', { toward: noBreakHyphens(vehicle.toward) })}</T>
            ) : null}
            {note ? <T variant="secondary">{note}</T> : null}
            <ReportPhoto report={report} />
            <T variant="label" color="text2" style={styles.by}>
              {t('reports.by', { age, name: report.reporter_name?.trim() || t('reports.anonymous') })}
            </T>
            {sample || !gps ? (
              <View style={styles.tags}>
                {sample ? <Tag kind="sample" small /> : null}
                {!gps ? <Tag kind="noGps" small /> : null}
              </View>
            ) : null}
          </View>
        </View>
      </DividerRow>
    </View>
  );
}

function ListSkeleton() {
  return (
    <View style={styles.list}>
      <View style={styles.chipsSkeleton}>
        {[56, 88, 72, 64].map((w) => (
          <Skeleton key={w} width={w} height={36} radius={radius.pill} />
        ))}
      </View>
      <View style={styles.listHead}>
        <Skeleton width={120} height={16} />
        <Skeleton width={64} height={14} />
      </View>
      {[0, 1, 2].map((i) => (
        <DividerRow key={i} last={i === 2}>
          <Skeleton width={48} height={48} radius={radius.md} />
          <View style={styles.rowText}>
            <Skeleton width="60%" height={16} />
            <Skeleton width="40%" height={14} />
            <Skeleton width="80%" height={14} />
          </View>
        </DividerRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm, gap: spacing.xs },
  photo: { width: '100%', maxWidth: 320, aspectRatio: 4 / 3, borderRadius: radius.sm },
  tools: { gap: spacing.xs },
  search: { paddingHorizontal: spacing.lg },
  chips: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  chipTouch: { minHeight: TOUCH, justifyContent: 'center' },
  chip: { height: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  chipsSkeleton: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: spacing.sm },
  stateWrap: { padding: spacing.lg },
  rowWrap: { marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm },
  rowContent: { flex: 1, flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  typeTile: { width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  by: { fontWeight: '400', marginTop: spacing.xs },
  tags: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  bottomBar: { padding: spacing.lg, borderTopWidth: 1, gap: spacing.sm },
  reason: { textAlign: 'center' },
  gateBody: { lineHeight: 24 },
});
