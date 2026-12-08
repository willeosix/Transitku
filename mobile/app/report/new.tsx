import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DividerRow } from '../../src/components/Rows';
import {
  REPORTER_NAME_MAX,
  REPORT_BUS_CHOICES,
  REPORT_NOTE_MAX,
  STOP_PICKER_COUNT,
} from '../../src/config/constants';
import { useAuth } from '../../src/context/AuthContext';
import { useLiveData } from '../../src/context/LiveDataContext';
import { useLocation } from '../../src/context/LocationContext';
import { useMyShelter } from '../../src/hooks/useMyShelter';
import { useI18n } from '../../src/i18n';
import { Icon, IconName } from '../../src/icons/Icon';
import { classifyApiError, serverMessage } from '../../src/logic/errors';
import { distanceParts, noBreakHyphens } from '../../src/logic/format';
import { distanceKm } from '../../src/logic/geo';
import { ReportErrors, validateReport } from '../../src/logic/reports';
import { nearestStops } from '../../src/logic/stops';
import { createCrowdReport } from '../../src/services/transitService';
import { reportDraft, reportReturn, reportSent } from '../../src/state/reportFlow';
import { useTheme } from '../../src/theme/ThemeContext';
import { radius, spacing, TOUCH } from '../../src/theme/tokens';
import { CreateCrowdReportPayload, CrowdStatus, ReportType, Stop, Vehicle } from '../../src/types/transit';
import { AppBar } from '../../src/ui/AppBar';
import { Button } from '../../src/ui/Button';
import { useCrowdColors } from '../../src/ui/CrowdChip';
import { Plate } from '../../src/ui/Plate';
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

  // The draft has been restored; clear it so a later new report starts empty.
  useEffect(() => reportDraft.set(null), []);
  useEffect(() => {
    if (!stopId && my.anchor) setStopId(my.anchor.id);
  }, [my.anchor, stopId]);

  const gps = location.permission === 'granted' && location.position ? location.position : null;
  const stop = live.stops.find((s) => s.id === stopId) ?? null;
  const corridorById = useMemo(() => new Map(live.corridors.map((k) => [k.id, k])), [live.corridors]);

  // Buses heading to the user's stop first; else the closest buses to the user or the chosen stop.
  const busChoices = useMemo(() => {
    // Buses arriving at the user's stop first, then the nearest others, so a rider already on a
    // bus that is not in the arrivals list can still pick it.
    const choices = my.arrivals.slice(0, REPORT_BUS_CHOICES).map((a) => ({ vehicle: a.vehicle, minutes: a.minutes as number | null }));
    const taken = new Set(choices.map((x) => x.vehicle.id));
    const from = gps ?? stop;
    if (from) {
      const nearest = live.vehicles
        .filter((v) => !taken.has(v.id))
        .sort((a, b) => distanceKm(from, a) - distanceKm(from, b));
      for (const vehicle of nearest) {
        if (choices.length >= REPORT_BUS_CHOICES) break;
        choices.push({ vehicle, minutes: null });
        taken.add(vehicle.id);
      }
    }
    // Keep the bus picked earlier visible even when it has moved out of the list.
    const picked = vehicleId ? live.vehicles.find((v) => v.id === vehicleId) : undefined;
    if (picked && !taken.has(picked.id)) choices.push({ vehicle: picked, minutes: null });
    return choices;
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
    stop: type !== 'FULL' ? stopId ?? undefined : undefined,
    reporter_name: reporterName,
    note,
    latitude: gps?.latitude,
    longitude: gps?.longitude,
  };

  const keepDraft = () => reportDraft.set({ type, level, vehicleId, stopId, note, reporterName });

  const submit = async () => {
    const found = validateReport(payload);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSending(true);
    setSendError(null);
    try {
      const created = await createCrowdReport(payload);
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
          setSendError({ kind: 'message', text: serverMessage(error) ?? t('error.unknown') });
          break;
        default:
          setSendError({ kind: 'failed' });
      }
    } finally {
      setSending(false);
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

  const gpsLine = !gps
    ? location.permission === 'granted' && location.fix === 'locating'
      ? t('form.gpsLocating')
      : t('form.gpsOff')
    : !location.inBandung
      ? t('form.gpsOut')
      : stop
        ? t('form.gpsIn', { name: noBreakHyphens(stop.name) })
        : t('form.gpsInNoStop');

  return (
    <View style={[styles.screen, { backgroundColor: c.background }]}>
      <AppBar title={t('form.title')} leading="tutup" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
                  {busChoices.map(({ vehicle, minutes }, i) => (
                    <BusChoice
                      key={vehicle.id}
                      vehicle={vehicle}
                      minutes={minutes}
                      selected={vehicleId === vehicle.id}
                      onPress={() => setVehicleId(vehicle.id)}
                      last={i === busChoices.length - 1}
                    />
                  ))}
                </View>
              )}
              {errors.vehicle ? <T variant="secondary" color="error">{t('form.error.vehicle')}</T> : null}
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
                      ? gps && !my.chosen
                        ? t('form.stopNearest', { distance: distanceText(distanceKm(gps, stop)) })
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
                  label={t(`reports.level.${type}.${value}`)}
                  selected={level === value}
                  onPress={() => setLevel(value)}
                />
              ))}
            </View>
          </View>

          <View style={styles.group}>
            <T variant="bodyStrong">{t('form.note')}</T>
            <TextInput
              value={note}
              onChangeText={setNote}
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

          <View style={styles.group}>
            {editingName ? (
              <>
                <T variant="bodyStrong">{t('form.nameLabel')}</T>
                <TextInput
                  value={reporterName}
                  onChangeText={setReporterName}
                  maxLength={REPORTER_NAME_MAX}
                  autoFocus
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
          <View style={styles.gpsLine}>
            <Icon name={gps ? 'lokasi' : 'state-gps-off'} size={24} />
            <T variant="secondary" color="text2" style={styles.flex}>{gpsLine}</T>
            {!gps && location.permission !== 'granted' ? (
              <Button kind="text" label={t('common.allow')} onPress={location.requestPermission} />
            ) : null}
          </View>
          <Button
            label={sending ? t('form.sending') : sendError?.kind === 'failed' ? t('form.resend') : t('form.send')}
            onPress={submit}
            disabled={sending || !user}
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

function BusChoice({
  vehicle,
  minutes,
  selected,
  onPress,
  last,
}: {
  vehicle: Vehicle;
  minutes: number | null;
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
      </View>
      <Icon name={selected ? 'radio-aktif' : 'radio'} size={24} />
    </DividerRow>
  );
}

function LevelChip({ level, label, selected, onPress }: { level: CrowdStatus; label: string; selected: boolean; onPress: () => void }) {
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
      <Icon name={LEVEL_ICON[level]} size={24} />
      <T variant="secondaryStrong" style={{ color: selected ? colors.text : c.text, flexShrink: 1 }}>{label}</T>
    </Pressable>
  );
}

function StopOptions({ from, selectedId, onPick }: { from: { latitude: number; longitude: number } | null; selectedId: string | null; onPick: (s: Stop) => void }) {
  const { t } = useI18n();
  const { stops } = useLiveData();
  const options = from ? nearestStops(stops, from, STOP_PICKER_COUNT) : stops.slice(0, STOP_PICKER_COUNT).map((stop) => ({ stop, distanceKm: 0 }));
  return (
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
});
