import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DividerRow } from '../../src/components/Rows';
import {
  REPORTER_NAME_MAX,
  REPORT_BUS_CHOICES,
  REPORT_BUS_MAX_M,
  REPORT_BUS_TRUSTED_M,
  REPORT_DEMO_MODE,
  REPORT_NOTE_MAX,
  REPORT_QUEUE_MAX_M,
  STOP_PICKER_COUNT,
  STOP_SEARCH_LIMIT,
} from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useLocation } from '../../src/context/LocationContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useI18n } from '../../src/i18n';
import { Icon, IconName } from '../../src/icons/Icon';
import { classifyApiError, ReportRejectReason, reportRejectReason } from '../../src/logic/errors';
import { distanceParts, noBreakHyphens } from '../../src/logic/format';
import { distanceKm, isWithinBandung } from '../../src/logic/geo';
import { isListOnlyReport, reportBlock, ReportErrors, validateReport } from '../../src/logic/reports';
import { onRoute } from '../../src/logic/route';
import { filterStops, hasStopQuery } from '../../src/logic/search';
import { nearestStops } from '../../src/logic/stops';
import { pickReportPhoto, PhotoSource } from '../../src/services/photoService';
import { createCrowdReport } from '../../src/services/transitService';
import { reportDraft, reportReturn, reportSent } from '../../src/state/reportFlow';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { CreateCrowdReportPayload, CrowdStatus, ReportType, Stop, Vehicle } from '../../src/types/transit';
import { AppBar } from '../../src/ui/AppBar';
import { Button } from '../../src/ui/Button';
import { useCrowdColors } from '../../src/ui/CrowdChip';
import { Plate } from '../../src/ui/Plate';
import { SearchField } from '../../src/ui/SearchField';
import { Sheet } from '../../src/ui/Sheet';
import { T } from '../../src/ui/T';

const TYPES: { type: ReportType; icon: IconName }[] = [
  { type: 'FULL', icon: 'lapor-penuh-48' },
  { type: 'QUEUE', icon: 'lapor-antre-48' },
  { type: 'TRAFFIC', icon: 'lapor-macet-48' },
];
const LEVELS: CrowdStatus[] = ['GREEN', 'YELLOW', 'RED'];
const LEVEL_ICON: Record<CrowdStatus, IconName> = {
  GREEN: 'penumpang-longgar',
  YELLOW: 'penumpang-sedang',
  RED: 'penumpang-padat',
};
/** Passenger icons fit a bus or a queue, not a road. The icon set has one traffic icon, so the label tells the level. */
const TRAFFIC_ICON: Record<CrowdStatus, IconName> = {
  GREEN: 'lalin-lancar',
  YELLOW: 'lalin-tersendat',
  RED: 'lalin-macet',
};
const levelIcon = (type: ReportType, level: CrowdStatus): IconName =>
  type === 'TRAFFIC' ? TRAFFIC_ICON[level] : LEVEL_ICON[level];

type SendError = { kind: 'failed' } | { kind: 'message'; text: string } | null;

export default function NewReportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const { user, expireSession } = useAuth();
  const live = useLiveData();
  const location = useLocation();
  const my = useMyShelter();
  const saved = reportDraft.get();

  const [type, setType] = useState<ReportType>(saved?.type ?? 'FULL');
  const [level, setLevel] = useState<CrowdStatus>(saved?.level ?? 'RED');
  const [vehicleId, setVehicleId] = useState<string | null>(saved?.vehicleId ?? null);
  const [stopId, setStopId] = useState<string | null>(saved?.stopId ?? my.anchor?.id ?? null);
  const [note, setNote] = useState(saved?.note ?? '');
  const [reporterName, setReporterName] = useState(saved?.reporterName ?? user?.name ?? '');
  const [editingName, setEditingName] = useState(false);
  const [errors, setErrors] = useState<ReportErrors>({});
  const [sendError, setSendError] = useState<SendError>(null);
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(saved?.photoUri ?? null);

  // Keeps the focused text field above the keyboard. Android resizes the window itself (no
  // KeyboardAvoidingView there, it would shrink twice) but does not scroll to the field afterwards.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const fieldY = useRef<Record<string, number>>({});
  const focusedField = useRef<string | null>(null);
  const keyboardShown = useRef(false);
  const scrollToField = (key: string | null) => {
    const y = key ? fieldY.current[key] : undefined;
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.lg), animated: true });
  };
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      keyboardShown.current = true;
      scrollToField(focusedField.current);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardShown.current = false;
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const fieldProps = (key: string) => ({
    onLayout: (e: { nativeEvent: { layout: { y: number } } }) => {
      fieldY.current[key] = e.nativeEvent.layout.y;
    },
  });
  const onFieldFocus = (key: string) => {
    focusedField.current = key;
    if (keyboardShown.current) scrollToField(key);
  };

  // The draft has been restored; clear it so a later new report starts empty.
  useEffect(() => reportDraft.set(null), []);
  // Reports are checked against where the user is now, so take a fresh fix when the form opens.
  useEffect(() => {
    if (location.permission === 'granted') location.refreshPosition();
    // Only once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!stopId && my.anchor) setStopId(my.anchor.id);
  }, [my.anchor, stopId]);

  const gps = location.permission === 'granted' && location.position ? location.position : null;
  const stop = live.stops.find((s) => s.id === stopId) ?? null;
  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);

  // With GPS: the buses nearest to the user, because a full bus can only be judged when it is close
  // (the server allows REPORT_BUS_MAX_M). Without GPS: buses coming to the user's stop, then the nearest others.
  const busChoices = useMemo(() => {
    const minutesOf = new Map(my.arrivals.map((a) => [a.vehicle.id, a.minutes]));
    let list: Vehicle[];
    if (gps) {
      list = onRoute(live.vehicles).sort((a, b) => distanceKm(gps, a) - distanceKm(gps, b)).slice(0, REPORT_BUS_CHOICES);
    } else {
      list = my.arrivals.slice(0, REPORT_BUS_CHOICES).map((a) => a.vehicle);
      if (stop) {
        const taken = new Set(list.map((v) => v.id));
        const nearest = onRoute(live.vehicles).filter((v) => !taken.has(v.id)).sort((a, b) => distanceKm(stop, a) - distanceKm(stop, b));
        list = [...list, ...nearest].slice(0, REPORT_BUS_CHOICES);
      }
    }
    // Keep the bus picked earlier visible even when it has moved out of the list.
    const picked = vehicleId ? live.vehicles.find((v) => v.id === vehicleId) : undefined;
    if (picked && !list.some((v) => v.id === picked.id)) list = [...list, picked];
    return list.map((vehicle) => ({
      vehicle,
      minutes: minutesOf.get(vehicle.id) ?? null,
      meters: gps ? Math.round(distanceKm(gps, vehicle) * 1000) : null,
    }));
  }, [my.arrivals, gps, stop, live.vehicles, vehicleId]);

  useEffect(() => {
    if (type !== 'FULL' || !busChoices[0]) return;
    const stillExists = vehicleId ? live.vehicles.some((v) => v.id === vehicleId) : false;
    if (!stillExists) setVehicleId(busChoices[0].vehicle.id);
  }, [type, vehicleId, busChoices, live.vehicles]);

  const payload: CreateCrowdReportPayload = {
    report_type: type,
    reported_status: level,
    vehicle: type === 'FULL' ? vehicleId ?? undefined : undefined,
    // A traffic report is about the user's own position, not a stop.
    stop: type === 'QUEUE' ? stopId ?? undefined : undefined,
    reporter_name: reporterName,
    note,
    latitude: gps?.latitude,
    longitude: gps?.longitude,
    location_mocked: gps && location.mocked ? true : undefined,
  };

  const chosenBus = vehicleId ? live.vehicles.find((v) => v.id === vehicleId) ?? null : null;
  const target = type === 'QUEUE' ? stop : type === 'FULL' ? chosenBus : null;
  const block = reportBlock(type, gps, target, location.accuracyM, REPORT_DEMO_MODE);
  const listOnly = !block && isListOnlyReport(type, gps, target, REPORT_DEMO_MODE);
  const nearGps = useMemo(() => (gps ? nearestStops(live.stops, gps, 1)[0]?.stop ?? null : null), [gps, live.stops]);

  const keepDraft = () => reportDraft.set({ type, level, vehicleId, stopId, note, reporterName, photoUri });

  const submit = async () => {
    const found = validateReport(payload);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSending(true);
    setSendError(null);
    try {
      const created = await createCrowdReport(payload, photoUri);
      live.addReport(created);
      const vehicle = live.vehicles.find((v) => v.id === created.vehicle);
      reportSent.emit({
        ...created,
        expand: {
          vehicle: vehicle ? { ...vehicle, expand: { corridor: corridorById.get(vehicle.corridor) } } : undefined,
          stop: live.stops.find((s) => s.id === created.stop),
        },
      });
      router.back();
    } catch (error) {
      switch (classifyApiError(error)) {
        case 'unauthorized':
          // Token expired: keep the input, ask to sign in again, then come back here.
          keepDraft();
          await expireSession();
          setSessionExpired(true);
          break;
        case 'rate_limited':
          setSendError({ kind: 'message', text: t('error.rateLimited') });
          break;
        case 'validation':
          setSendError({ kind: 'message', text: rejectText(reportRejectReason(error)) });
          break;
        case 'too_large':
          setSendError({ kind: 'message', text: t('form.photoTooLarge') });
          break;
        default:
          setSendError({ kind: 'failed' });
      }
    } finally {
      setSending(false);
    }
  };

  /** The server's reason for refusing the report, in the user's language. */
  const rejectText = (reason: ReportRejectReason): string => {
    switch (reason) {
      case 'gps':
        return t('form.server.gps');
      case 'outside':
        return t('form.block.outside');
      case 'tooFarStop':
        return t('form.server.tooFarStop', { max: distanceText(REPORT_QUEUE_MAX_M / 1000) });
      case 'tooFarBus':
        return t('form.server.tooFarBus', { max: distanceText(REPORT_BUS_MAX_M / 1000) });
      case 'busNoPosition':
        return t('form.server.busNoPosition');
      case 'busGone':
        return t('form.server.busGone');
      case 'stopGone':
        return t('form.server.stopGone');
      case 'photoType':
        return t('form.photoType');
      case 'photoTooLarge':
        return t('form.photoTooLarge');
      default:
        return t('form.server.rejected');
    }
  };

  const goSignIn = () => {
    keepDraft();
    reportReturn.request();
    router.dismissTo('/account');
  };

  const distanceText = (km: number) => {
    const parts = distanceParts(km, locale);
    return parts ? `${parts.value} ${parts.unit}` : '';
  };

  const locating = !gps && location.permission === 'granted' && location.fix === 'locating';
  const gpsLine = (() => {
    if (locating) return t('form.gpsLocating');
    // Demo mode sends reports without GPS or from outside Bandung; say what is really attached.
    if (REPORT_DEMO_MODE && (!gps || !isWithinBandung(gps))) {
      return t(gps ? 'form.demo.gpsOutside' : 'form.demo.noGps');
    }
    switch (block?.kind) {
      case 'noGps':
        return t('form.block.noGps');
      case 'outside':
        return t('form.block.outside');
      case 'inaccurate':
        return t('form.block.inaccurate', { distance: distanceText(block.meters / 1000) });
      case 'tooFar':
        return t(block.target === 'stop' ? 'form.block.tooFarStop' : 'form.block.tooFarBus', {
          distance: distanceText(block.meters / 1000),
          max: distanceText(block.maxMeters / 1000),
        });
    }
    if (listOnly) return t('form.listOnly', { max: distanceText(REPORT_BUS_TRUSTED_M / 1000) });
    return nearGps ? t('form.gpsIn', { name: noBreakHyphens(nearGps.name) }) : t('form.gpsInNoStop');
  })();
  const blocked = block !== null;

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <AppBar title={t('form.title')} leading="tutup" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.group}>
            <T variant="bodyStrong" accessibilityRole="header">{t('form.what')}</T>
            <View style={styles.tiles} accessibilityRole="radiogroup">
              {TYPES.map(({ type: value, icon }) => {
                const selected = type === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    accessibilityLabel={t(`reports.type.${value}`)}
                    onPress={() => {
                      setType(value);
                      setErrors({});
                    }}
                    style={[
                      styles.tile,
                      selected
                        ? { backgroundColor: c.primarySoft, borderColor: c.primary, borderWidth: 2 }
                        : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
                    ]}
                  >
                    <Icon name={icon} size={48} />
                    <T variant="secondaryStrong" style={styles.center}>{t(`reports.type.${value}`)}</T>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {type === 'FULL' ? (
            <View style={styles.group}>
              <T variant="bodyStrong" accessibilityRole="header">{t('form.whichBus')}</T>
              <T variant="secondary" color="text2">{gps ? t('form.whichBusHint') : t('form.whichBusNoGps')}</T>
              {busChoices.length === 0 ? (
                <T variant="secondary" color="text2">{t('form.noBus')}</T>
              ) : (
                <View accessibilityRole="radiogroup">
                  {busChoices.map(({ vehicle, minutes, meters }, i) => (
                    <BusChoice
                      key={vehicle.id}
                      vehicle={vehicle}
                      minutes={minutes}
                      distance={meters !== null ? distanceText(meters / 1000) : null}
                      selected={vehicleId === vehicle.id}
                      onPress={() => setVehicleId(vehicle.id)}
                      last={i === busChoices.length - 1}
                    />
                  ))}
                </View>
              )}
              {errors.vehicle ? <T variant="secondary" color="error">{t('form.error.vehicle')}</T> : null}
            </View>
          ) : type === 'TRAFFIC' ? (
            <View style={styles.group}>
              <T variant="bodyStrong" accessibilityRole="header">{t('form.whereTraffic')}</T>
              <View style={[styles.field, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Icon name="lokasi" size={24} />
                <View style={styles.flex}>
                  <T variant="body">{t('form.trafficHere')}</T>
                  <T variant="secondary" color="text2">
                    {gps ? (nearGps ? t('form.trafficNear', { name: noBreakHyphens(nearGps.name) }) : '') : t('form.trafficNoGps')}
                  </T>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.group}>
              <T variant="bodyStrong" accessibilityRole="header">{t('form.whichStop')}</T>
              <View style={[styles.field, { backgroundColor: c.surface, borderColor: errors.stop ? c.error : c.border }]}>
                <Icon name="halte" size={24} />
                <View style={styles.flex}>
                  <T variant="body">{stop ? noBreakHyphens(stop.name) : t('form.pickStop')}</T>
                  <T variant="secondary" color="text2">
                    {stop
                      ? gps
                        ? t(nearGps?.id === stop.id ? 'form.stopNearest' : 'form.stopDistance', {
                            distance: distanceText(distanceKm(gps, stop)),
                          })
                        : t('home.toward', { toward: noBreakHyphens(stop.toward) })
                      : t('form.pickStopHint')}
                  </T>
                </View>
                <Button kind="text" label={stop ? t('common.change') : t('form.pickStop')} onPress={() => setPickerOpen(true)} style={styles.centerSelf} />
              </View>
              {errors.stop ? <T variant="secondary" color="error">{t('form.error.stop')}</T> : null}
            </View>
          )}

          <View style={styles.group}>
            <T variant="bodyStrong" accessibilityRole="header">{t(`form.howFull.${type}`)}</T>
            <View style={styles.levels} accessibilityRole="radiogroup">
              {LEVELS.map((value) => (
                <LevelChip
                  key={value}
                  level={value}
                  icon={levelIcon(type, value)}
                  label={t(`reports.level.${type}.${value}`)}
                  selected={level === value}
                  onPress={() => setLevel(value)}
                />
              ))}
            </View>
          </View>

          <View style={styles.group} {...fieldProps('note')}>
            <T variant="bodyStrong">{t('form.note')}</T>
            <TextInput
              value={note}
              onChangeText={setNote}
              onFocus={() => onFieldFocus('note')}
              placeholder={t(`form.notePlaceholder.${type}`)}
              placeholderTextColor={c.text2}
              multiline
              maxLength={REPORT_NOTE_MAX}
              accessibilityLabel={t('form.note')}
              style={[styles.input, styles.multiline, { backgroundColor: c.surface, borderColor: errors.note ? c.error : c.border, color: c.text }]}
            />
            <T variant="label" color="text2" tabular style={styles.counter}>
              {t('form.noteCount', { n: note.length, max: REPORT_NOTE_MAX })}
            </T>
          </View>

          <PhotoField uri={photoUri} onChange={setPhotoUri} />

          <View style={styles.group} {...fieldProps('name')}>
            {editingName ? (
              <>
                <T variant="bodyStrong">{t('form.nameLabel')}</T>
                <TextInput
                  value={reporterName}
                  onChangeText={setReporterName}
                  maxLength={REPORTER_NAME_MAX}
                  autoFocus
                  onFocus={() => onFieldFocus('name')}
                  accessibilityLabel={t('form.nameLabel')}
                  style={[styles.input, { backgroundColor: c.surface, borderColor: errors.reporter_name ? c.error : c.border, color: c.text }]}
                />
              </>
            ) : (
              <View style={styles.sentAs}>
                <Icon name="nav-akun" size={24} />
                <T variant="secondary" color="text2" style={styles.flex}>
                  {t('form.sentAs', { name: reporterName.trim() || t('reports.anonymous') })}
                </T>
                <Button kind="text" label={t('common.change')} onPress={() => setEditingName(true)} style={styles.centerSelf} />
              </View>
            )}
          </View>
        </ScrollView>

        <View style={[styles.bottomBar, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: insets.bottom + spacing.lg }]}>
          {sendError ? (
            <View style={[styles.banner, { backgroundColor: c.crowdHighBg }]} accessibilityRole="alert">
              <Icon name="state-gangguan" size={24} />
              <T variant="secondary" style={{ color: c.crowdHighText, flex: 1 }}>
                {sendError.kind === 'failed' ? t('form.failed') : sendError.text}
              </T>
            </View>
          ) : null}
          {REPORT_DEMO_MODE ? (
            <View style={[styles.banner, { backgroundColor: c.primarySoft }]}>
              <Icon name="info" size={24} />
              <T variant="secondary" style={{ color: c.onPrimarySoft, flex: 1 }}>
                {t('form.demoMode', {
                  queue: distanceText(REPORT_QUEUE_MAX_M / 1000),
                  bus: distanceText(REPORT_BUS_MAX_M / 1000),
                })}
              </T>
            </View>
          ) : null}
          <View style={styles.gpsLine} accessibilityLiveRegion="polite">
            <Icon name={gps && block?.kind !== 'outside' ? 'lokasi' : 'state-gps-off'} size={24} />
            <T
              variant="secondary"
              color={block && block.kind !== 'noGps' ? 'error' : 'text2'}
              style={styles.flex}
            >
              {gpsLine}
            </T>
            {!gps && location.permission !== 'granted' ? (
              <Button kind="text" label={t('common.allow')} onPress={location.requestPermission} style={styles.centerSelf} />
            ) : (!gps || block?.kind === 'inaccurate') && !locating ? (
              <Button kind="text" label={t('common.retry')} onPress={location.refreshPosition} style={styles.centerSelf} />
            ) : null}
          </View>
          <Button
            label={sending ? t('form.sending') : sendError?.kind === 'failed' ? t('form.resend') : t('form.send')}
            onPress={submit}
            disabled={sending || !user || blocked}
            fill
          />
        </View>
      </KeyboardAvoidingView>

      <Sheet visible={pickerOpen} onClose={() => setPickerOpen(false)} title={t('form.stopPicker.title')} subtitle={t('home.picker.body')} closeButton>
        <StopOptions
          from={gps ?? stop ?? my.anchor}
          selectedId={stopId}
          onPick={(s) => {
            setStopId(s.id);
            setPickerOpen(false);
          }}
        />
      </Sheet>

      <Sheet visible={sessionExpired || !user} onClose={() => router.back()} title={t('reports.loginGate.title')} closeButton>
        <T variant="body" color="text2">{sessionExpired ? t('error.unauthorized') : t('reports.loginGate.body')}</T>
        <Button label={t('reports.loginGate.action')} onPress={goSignIn} fill />
      </Sheet>
    </View>
  );
}

type PhotoProblem = 'denied' | 'deniedForGood' | 'failed' | null;

/** Optional photo: camera or gallery, a preview, and a remove button. */
function PhotoField({ uri, onChange }: { uri: string | null; onChange: (uri: string | null) => void }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<PhotoProblem>(null);

  const pick = async (source: PhotoSource) => {
    setBusy(true);
    setProblem(null);
    const result = await pickReportPhoto(source);
    setBusy(false);
    switch (result.kind) {
      case 'ready':
        onChange(result.uri);
        break;
      case 'denied':
        setProblem(result.canAskAgain ? 'denied' : 'deniedForGood');
        break;
      case 'failed':
        setProblem('failed');
        break;
    }
  };

  return (
    <View style={styles.group}>
      <T variant="bodyStrong">{t('form.photo')}</T>
      <T variant="secondary" color="text2">{t('form.photoHint')}</T>
      {uri ? (
        <View style={styles.photoRow}>
          <Image
            source={{ uri }}
            style={[styles.photo, { backgroundColor: c.line }]}
            accessibilityLabel={t('form.photoA11y')}
            accessibilityIgnoresInvertColors
          />
          <Button kind="text" label={t('form.photoRemove')} onPress={() => onChange(null)} style={styles.centerSelf} />
        </View>
      ) : busy ? (
        <T variant="secondary" color="text2">{t('form.photoPreparing')}</T>
      ) : (
        <View style={styles.photoButtons}>
          <View style={styles.flex}>
            <Button kind="secondary" label={t('form.photoCamera')} onPress={() => pick('camera')} fill />
          </View>
          <View style={styles.flex}>
            <Button kind="secondary" label={t('form.photoLibrary')} onPress={() => pick('library')} fill />
          </View>
        </View>
      )}
      {problem === 'failed' ? <T variant="secondary" color="error">{t('form.photoFailed')}</T> : null}
      {problem === 'denied' || problem === 'deniedForGood' ? (
        <View style={styles.sentAs}>
          <T variant="secondary" color="text2" style={styles.flex}>{t('form.photoDenied')}</T>
          {problem === 'deniedForGood' ? (
            <Button kind="text" label={t('form.photoOpenSettings')} onPress={() => Linking.openSettings()} style={styles.centerSelf} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function BusChoice({
  vehicle,
  minutes,
  distance,
  selected,
  onPress,
  last,
}: {
  vehicle: Vehicle;
  minutes: number | null;
  /** Distance from the user, when the position is known. */
  distance: string | null;
  selected: boolean;
  onPress: () => void;
  last: boolean;
}) {
  const { t } = useI18n();
  const { corridors } = useLiveData();
  const corridor = corridors.find((k) => k.id === vehicle.corridor) ?? vehicle.expand?.corridor;
  const toward = noBreakHyphens(vehicle.toward || '');
  return (
    <DividerRow last={last} onPress={onPress} selected={selected} accessibilityLabel={`${vehicle.plate_number}, ${t('form.busRowNoEta', { toward })}`}>
      <Plate corridor={corridor} />
      <View style={styles.flex}>
        <T variant="body">{vehicle.plate_number}</T>
        <T variant="secondary" color="text2">
          {minutes !== null ? t('form.busRow', { toward, minutes }) : t('form.busRowNoEta', { toward })}
        </T>
        {distance ? <T variant="secondary" color="text2" tabular>{t('form.busAway', { distance })}</T> : null}
      </View>
      <Icon name={selected ? 'radio-aktif' : 'radio'} size={24} />
    </DividerRow>
  );
}

function LevelChip({ level, icon, label, selected, onPress }: { level: CrowdStatus; icon: IconName; label: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const colors = useCrowdColors(level);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.level,
        selected
          ? { backgroundColor: colors.bg, borderColor: colors.text, borderWidth: 2 }
          : { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1 },
      ]}
    >
      <Icon name={icon} size={24} />
      <T variant="secondaryStrong" style={{ color: selected ? colors.text : c.text, flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

function StopOptions({ from, selectedId, onPick }: { from: { latitude: number; longitude: number } | null; selectedId: string | null; onPick: (s: Stop) => void }) {
  const { t } = useI18n();
  const { stops } = useLiveData();
  const [query, setQuery] = useState('');
  // Without a query: the nearest stops. With one: matching stops by name or landmark, nearest first.
  const options = useMemo(() => {
    if (hasStopQuery(query)) {
      const found = filterStops(stops, query);
      return from
        ? nearestStops(found, from, STOP_SEARCH_LIMIT)
        : found.slice(0, STOP_SEARCH_LIMIT).map((stop) => ({ stop, distanceKm: 0 }));
    }
    return from
      ? nearestStops(stops, from, STOP_PICKER_COUNT)
      : stops.slice(0, STOP_PICKER_COUNT).map((stop) => ({ stop, distanceKm: 0 }));
  }, [stops, from, query]);
  return (
    <View style={styles.group}>
      <SearchField
        value={query}
        onChangeText={setQuery}
        label={t('form.stopPicker.searchLabel')}
        placeholder={t('form.stopPicker.searchPlaceholder')}
      />
      {options.length === 0 ? (
        <T variant="secondary" color="text2">{t('form.stopPicker.noMatch', { query: query.trim() })}</T>
      ) : null}
      <View>
      {options.map(({ stop }, i) => (
        <DividerRow key={stop.id} last={i === options.length - 1} onPress={() => onPick(stop)} selected={stop.id === selectedId}>
          <View style={styles.flex}>
            <T variant="bodyStrong">{noBreakHyphens(stop.name)}</T>
            <T variant="secondary" color="text2">{t('home.toward', { toward: noBreakHyphens(stop.toward) })}</T>
          </View>
          <Icon name={stop.id === selectedId ? 'radio-aktif' : 'radio'} size={24} />
        </DividerRow>
      ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.xl },
  group: { gap: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, borderRadius: radius.md, padding: spacing.sm, alignItems: 'center', gap: spacing.xs, minHeight: 104, justifyContent: 'center' },
  center: { textAlign: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.md, paddingLeft: spacing.md, minHeight: 64 },
  levels: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  level: { flexGrow: 1, flexBasis: 96, minHeight: TOUCH, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  input: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.md, minHeight: TOUCH, fontSize: 16 },
  multiline: { minHeight: 96, paddingTop: spacing.md, textAlignVertical: 'top' },
  counter: { alignSelf: 'flex-end', fontWeight: '400' },
  sentAs: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Text buttons align to the start by default; inside a row they sit in the middle.
  centerSelf: { alignSelf: 'center' },
  bottomBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, gap: spacing.sm },
  banner: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  gpsLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  photo: { width: 120, height: 90, borderRadius: radius.sm },
  photoButtons: { flexDirection: 'row', gap: spacing.sm },
});
