import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SHEET_ANIM_MS, SHEET_DISMISS_DISTANCE, SHEET_SNAP_VELOCITY, SHEET_TAP_SLOP } from '../config/constants';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { useI18n } from '../i18n';
import { useTheme } from '../theme/ThemeContext';
import { radius, spacing } from '../theme/tokens';
import { IconButton } from './IconButton';
import { T } from './T';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Text, or a node such as a line of icon + text. */
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  /** Shows the close button (48) at the top right. */
  closeButton?: boolean;
  /** Shown left of the title, e.g. a category tile. */
  lead?: React.ReactNode;
  /** Stays at the bottom under the scrolling content, e.g. the sheet's primary action. */
  footer?: React.ReactNode;
}

/** Modal bottom sheet over a scrim: handle, optional title, content. Back, scrim tap and pulling the top down close it. */
export function Sheet({ visible, onClose, title, subtitle, children, closeButton, lead, footer }: SheetProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const dragY = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (visible) dragY.setValue(0);
  }, [visible, dragY]);

  // Only the handle and title area drag, so the content can still scroll.
  const pan = useMemo(
    () =>
      PanResponder.create({
        // Claim the touch at once: buttons inside (close) still get it first, as the deepest responder.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_e, g) => g.dy > SHEET_TAP_SLOP && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_e, g) => dragY.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > SHEET_DISMISS_DISTANCE || g.vy > SHEET_SNAP_VELOCITY) {
            closeRef.current();
            return;
          }
          Animated.timing(dragY, { toValue: 0, duration: reduceMotion ? 0 : SHEET_ANIM_MS, useNativeDriver: true }).start();
        },
      }),
    [dragY, reduceMotion]
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* A search field inside the sheet must stay above the keyboard. */}
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
          onPress={onClose}
          accessibilityLabel={t('common.close')}
          accessibilityRole="button"
        />
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: c.surface, paddingBottom: spacing.xl + insets.bottom, transform: [{ translateY: dragY }] },
          ]}
        >
          <View {...pan.panHandlers}>
            <View style={styles.handleZone}>
              <View style={[styles.handle, { backgroundColor: c.border }]} />
            </View>
            {title || closeButton ? (
              <View style={styles.head}>
                {lead}
                <View style={styles.headText}>
                  {title ? <T variant="title" accessibilityRole="header">{title}</T> : null}
                  {typeof subtitle === 'string' ? <T variant="secondary" color="text2">{subtitle}</T> : subtitle ?? null}
                </View>
                {closeButton ? <IconButton icon="tutup" label={t('common.close')} onPress={onClose} /> : null}
              </View>
            ) : null}
          </View>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {children}
          </ScrollView>
          {footer ? <View style={[styles.footer, { borderTopColor: c.line }]}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  footer: { borderTopWidth: 1, paddingTop: spacing.md, gap: spacing.sm },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    maxHeight: '85%',
  },
  handleZone: { height: spacing.xl, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 32, height: 4, borderRadius: 2 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingTop: spacing.sm },
  headText: { flex: 1, gap: spacing.xs, paddingTop: spacing.sm },
  content: { gap: spacing.sm, paddingTop: spacing.sm },
});
