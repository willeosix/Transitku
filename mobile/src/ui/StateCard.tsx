import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, IconName } from '../icons/Icon';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { Button } from './Button';
import { T } from './T';

export type Illustration =
  | 'ilustrasi-offline'
  | 'ilustrasi-gps-ditolak'
  | 'ilustrasi-server-error'
  | 'ilustrasi-laporan-kosong'
  | 'ilustrasi-favorit-kosong'
  | 'ilustrasi-di-luar-area'
  | 'ilustrasi-tidak-ada-bus';

interface StateCardProps {
  illustration?: Illustration;
  /** Small icon + title row instead of the illustration (map sheets keep the map visible). */
  icon?: IconName;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' };
  secondary?: { label: string; onPress: () => void };
  /** Plain block without the card container (inside a section that already has one). */
  bare?: boolean;
}

/** Explains what happened and gives one next action (design-system section 7). */
export function StateCard({ illustration, icon, title, body, action, secondary, bare }: StateCardProps) {
  const { c } = useTheme();
  return (
    <View
      style={[
        styles.card,
        !bare && { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, padding: spacing.xl },
        icon && styles.left,
      ]}
    >
      {illustration ? <Icon name={illustration} size={160} /> : null}
      <View style={[styles.titleRow, icon && styles.titleRowLeft]}>
        {icon ? <Icon name={icon} size={24} /> : null}
        <T variant="title" style={[styles.text, icon && styles.textLeft]} accessibilityRole="header">{title}</T>
      </View>
      {body ? <T variant="body" color="text2" style={[styles.text, styles.body, icon && styles.textLeft]}>{body}</T> : null}
      {action || secondary ? (
        <View style={[styles.actions, icon && styles.actionsLeft]}>
          {action ? <Button label={action.label} onPress={action.onPress} kind={action.kind ?? 'primary'} /> : null}
          {secondary ? <Button label={secondary.label} onPress={secondary.onPress} kind="text" style={styles.secondary} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, alignItems: 'center', gap: spacing.sm },
  left: { alignItems: 'stretch' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titleRowLeft: { alignSelf: 'stretch' },
  text: { textAlign: 'center' },
  textLeft: { textAlign: 'left', flexShrink: 1 },
  body: { lineHeight: 24 },
  actions: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.sm, alignSelf: 'stretch' },
  actionsLeft: { alignItems: 'flex-start' },
  secondary: { alignSelf: 'center' },
});
