import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../src/i18n';
import { useTheme } from '../src/theme/ThemeContext';
import { spacing } from '../src/theme/tokens';
import { StateCard } from '../src/ui/StateCard';

export default function NotFoundScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <StateCard
        illustration="ilustrasi-server-error"
        title={t('notFound.title')}
        action={{ label: t('notFound.action'), onPress: () => router.replace('/') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: spacing.lg },
});
