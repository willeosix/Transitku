import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import { spacing } from '../theme/tokens';
import { IconButton } from './IconButton';
import { T } from './T';

interface AppBarProps {
  title: string;
  /** "kembali" (back arrow) for deeper screens, "tutup" (close) for the report form. */
  leading?: 'kembali' | 'tutup';
  onLeading?: () => void;
  right?: React.ReactNode;
}

/** Surface with bottom hairline, back 48, title 20/600, optional action 48. */
export function AppBar({ title, leading = 'kembali', onLeading, right }: AppBarProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderBottomColor: c.line, paddingTop: insets.top + spacing.xs }]}>
      <IconButton
        icon={leading}
        label={leading === 'tutup' ? t('common.close') : t('common.back')}
        onPress={onLeading ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
      />
      <T variant="title" style={styles.title} accessibilityRole="header">{title}</T>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
  },
  title: { flex: 1 },
});
