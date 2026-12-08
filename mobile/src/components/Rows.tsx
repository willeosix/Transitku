import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n';
import { formatRupiah, noBreakHyphens } from '../logic/format';
import { formatClock, parseOperatingHours } from '../logic/hours';
import { crowdLevel } from '../logic/vehicles';
import { useTheme } from '../theme/ThemeContext';
import { spacing, TOUCH } from '../theme/tokens';
import { Corridor, Vehicle } from '../types/transit';
import { CrowdChip } from '../ui/CrowdChip';
import { IconButton } from '../ui/IconButton';
import { Plate, plateLabel } from '../ui/Plate';
import { T } from '../ui/T';

/** "Kota Baru Parahyangan → Alun-Alun Bandung" with a spoken label that uses a word, not the arrow. */
export function RouteText({ corridor, variant = 'body' }: { corridor: Corridor; variant?: 'body' | 'title' }) {
  const { t } = useI18n();
  const from = noBreakHyphens(corridor.origin || '');
  const to = noBreakHyphens(corridor.destination || '');
  if (!from || !to) return <T variant={variant}>{corridor.code}</T>;
  return (
    <T variant={variant} accessibilityLabel={t('common.routeA11y', { from: corridor.origin, to: corridor.destination })}>
      {from} → {to}
    </T>
  );
}

/** "05.00 sampai 21.00", or the source text when it cannot be read. */
export function useHoursText() {
  const { t } = useI18n();
  return (corridor?: Corridor | null) => {
    const hours = parseOperatingHours(corridor?.operating_hours);
    if (!hours) return corridor?.operating_hours ?? '';
    return t('common.hoursRange', { open: formatClock(hours.open), close: formatClock(hours.close) });
  };
}

interface DividerRowProps {
  last?: boolean;
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  selected?: boolean;
}

/** Flat row with a hairline divider (bus rows and favourite rows are not cards). */
export function DividerRow({ last, children, onPress, accessibilityLabel, selected }: DividerRowProps) {
  const { c } = useTheme();
  const style = [styles.row, !last && { borderBottomWidth: 1, borderBottomColor: c.line }];
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected }}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {children}
    </Pressable>
  );
}

interface BusRowProps {
  vehicle: Vehicle;
  corridor?: Corridor;
  /** Minutes to show on the right, or null to hide the number (unknown ETA). */
  minutes: number | null;
  /** Main line; defaults to the bus direction. */
  title?: string;
  showPlate?: boolean;
  /** Extra line under the crowd status, e.g. the next stop. */
  detail?: string;
  last?: boolean;
  onPress?: () => void;
}

/** Plate, destination, crowd (icon + word + %), ETA 20 tabular. */
export function BusRow({ vehicle, corridor, minutes, title, showPlate = true, detail, last, onPress }: BusRowProps) {
  const { t } = useI18n();
  const level = crowdLevel(vehicle);
  return (
    <DividerRow last={last} onPress={onPress} accessibilityLabel={onPress ? `${plateLabel(corridor)} ${vehicle.plate_number}` : undefined}>
      {showPlate ? <Plate corridor={corridor} /> : null}
      <View style={styles.main}>
        <T variant="body">{noBreakHyphens(title ?? vehicle.toward ?? '')}</T>
        <CrowdChip status={level} percent={vehicle.load_factor} />
        {detail ? <T variant="secondary" color="text2" tabular>{detail}</T> : null}
      </View>
      {minutes !== null ? (
        <View style={styles.eta} accessible accessibilityLabel={`${minutes} ${t('common.min')}`}>
          <T variant="title" tabular>{minutes}</T>
          <T variant="secondary" color="text2">{t('common.min')}</T>
        </View>
      ) : null}
    </DividerRow>
  );
}

interface CorridorRowProps {
  corridor: Corridor;
  meta?: string;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  onPress?: () => void;
  last?: boolean;
}

/** Plate, route and meta line, with an optional favourite star (48). */
export function CorridorRow({ corridor, meta, favorite, onToggleFavorite, onPress, last }: CorridorRowProps) {
  const { t } = useI18n();
  const label = plateLabel(corridor);
  return (
    <DividerRow last={last}>
      <Pressable
        style={({ pressed }) => [styles.corridorMain, pressed && { opacity: 0.7 }]}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
      >
        <Plate corridor={corridor} />
        <View style={styles.main}>
          <RouteText corridor={corridor} />
          {meta ? <T variant="secondary" color="text2" tabular>{meta}</T> : null}
        </View>
      </Pressable>
      {onToggleFavorite ? (
        <IconButton
          icon={favorite ? 'favorit' : 'favorit-garis'}
          label={favorite ? t('map.favoriteRemove', { code: label }) : t('map.favoriteAdd', { code: label })}
          selected={favorite}
          onPress={onToggleFavorite}
        />
      ) : null}
    </DividerRow>
  );
}

export function useCorridorMeta() {
  const { locale } = useI18n();
  const hoursText = useHoursText();
  return (corridor: Corridor) =>
    [corridor.fare ? formatRupiah(corridor.fare, locale) : '', hoursText(corridor)].filter(Boolean).join(', ');
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    minHeight: TOUCH + spacing.md,
  },
  main: { flex: 1, gap: spacing.xs },
  corridorMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  eta: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
});
