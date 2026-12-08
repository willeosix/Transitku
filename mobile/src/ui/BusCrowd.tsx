import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveData } from '../context/LiveDataContext';
import { useI18n } from '../i18n';
import { Icon } from '../icons/Icon';
import { busReport, ReportSummary } from '../logic/liveReports';
import { crowdLevel } from '../logic/vehicles';
import { spacing } from '../theme/tokens';
import { CrowdStatus, Vehicle } from '../types/transit';
import { CrowdChip } from './CrowdChip';
import { T } from './T';

/** Level shown for a bus: a fresh rider report wins over the model value. */
export function useBusCrowd() {
  const { freshReports } = useLiveData();
  return useCallback(
    (vehicle: Vehicle): { level: CrowdStatus; report: ReportSummary | null } => {
      const report = busReport(freshReports, vehicle.id);
      return { level: report?.level ?? crowdLevel(vehicle), report };
    },
    [freshReports]
  );
}

/** "Dilaporkan 4 mnt lalu, 2 laporan": who said it and when, so a report is never shown as fact. */
export function ReportedNote({ summary, word }: { summary: ReportSummary; word?: string }) {
  const { t } = useI18n();
  const { now } = useLiveData();
  const minutes = Math.max(0, Math.round((now.getTime() - summary.latest.getTime()) / 60_000));
  const age = minutes === 0 ? t('reported.justNow') : t('reported.minutesAgo', { minutes });
  const text =
    summary.count > 1 ? t('reported.lineMany', { age, n: summary.count }) : t('reported.lineOne', { age });
  return (
    <View style={styles.note} accessible accessibilityLabel={word ? `${word}, ${text}` : text}>
      <Icon name="nav-laporan" size={16} />
      <T variant="secondary" color="text2" style={styles.flex}>{text}</T>
    </View>
  );
}

/** Crowd chip for a bus, with the report note when riders reported it in the last minutes. */
export function BusCrowd({ vehicle, kind = 'inline' }: { vehicle: Vehicle; kind?: 'chip' | 'inline' }) {
  const crowdOf = useBusCrowd();
  // The crowding model assumes a bus in service; for a depot trip or detour it means nothing.
  if (vehicle.off_route) return null;
  const { level, report } = crowdOf(vehicle);
  if (!report) return <CrowdChip status={level} percent={vehicle.load_factor} kind={kind} />;
  return (
    <View style={styles.reported}>
      <CrowdChip status={level} kind={kind} />
      <ReportedNote summary={report} />
    </View>
  );
}

const styles = StyleSheet.create({
  reported: { gap: spacing.xs, flexShrink: 1 },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flexShrink: 1 },
});
