import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Icon, IconName } from '../icons/Icon';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing, TOUCH } from '../theme/tokens';
import { T } from './T';

export type ButtonKind = 'primary' | 'secondary' | 'text' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  icon?: IconName;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  fill?: boolean;
}

/** Min height 48, padding 12/24, r12, label 16/600 (design-system section 4). */
export function Button({ label, onPress, kind = 'primary', disabled, icon, accessibilityHint, style, fill }: ButtonProps) {
  const { c } = useTheme();
  const palette = {
    primary: { bg: c.primary, fg: c.onPrimary, border: c.primary },
    secondary: { bg: c.surface, fg: c.primaryText, border: c.border },
    text: { bg: 'transparent', fg: c.primaryText, border: 'transparent' },
    danger: { bg: c.surface, fg: c.error, border: c.error },
  }[kind];
  const disabledStyle = disabled && kind === 'primary' ? { backgroundColor: c.line, borderColor: c.line } : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        kind === 'text' && styles.text,
        fill && styles.fill,
        { backgroundColor: palette.bg, borderColor: palette.border },
        disabledStyle,
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <Icon name={icon} size={24} /> : null}
        <T
          variant="bodyStrong"
          style={[styles.label, { color: disabled ? c.text2 : palette.fg }]}
        >
          {label}
        </T>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TOUCH,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { paddingHorizontal: spacing.sm, alignSelf: 'flex-start' },
  fill: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { textAlign: 'center' },
  pressed: { opacity: 0.8 },
});
