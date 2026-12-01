import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, radius, spacing } from '@aurago/shared';
import { Icon, Txt } from './index';

/** Light screen with an App bar (title + back). */
export function Screen({ title, children, footer, scroll = true, right, onBack }: {
  title?: string; children: ReactNode; footer?: ReactNode; scroll?: boolean; right?: ReactNode; onBack?: () => void;
}) {
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {title !== undefined && <AppBar title={title} right={right} onBack={onBack} />}
      {scroll
        ? <ScrollView contentContainerStyle={[styles.content, footer ? { paddingBottom: layout.bottomNavClearance + spacing.xl } : null]}
            keyboardShouldPersistTaps="handled">{children}</ScrollView>
        : <View style={{ flex: 1 }}>{children}</View>}
      {footer && <StickyFooter>{footer}</StickyFooter>}
    </SafeAreaView>
  );
}

export function AppBar({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={styles.appBar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={12}
        onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}>
        <Icon name="chevron-left" />
      </Pressable>
      <Txt v="h3" style={{ flex: 1 }} lines={1}>{title}</Txt>
      {right}
    </View>
  );
}

/** Floating footer (shadow allowed: floating element). */
export function StickyFooter({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }, style]}>{children}</View>;
}

/** Bottom sheet (radius 16 top corners, `sheet` elevation). */
export function Sheet({ open, onClose, children, hero }: { open: boolean; onClose: () => void; children: ReactNode; hero?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
      <View style={styles.sheetWrap} pointerEvents="box-none">
        {hero}
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  content: { padding: layout.screenPaddingX, gap: spacing.md, paddingBottom: spacing['3xl'] },
  appBar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs, backgroundColor: color.surface.white, borderBottomWidth: 1, borderBottomColor: color.border.default },
  back: { width: layout.minTouchTarget, height: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.surface.white, paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md, gap: spacing.xs, ...elevation.raised },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: color.overlay.scrim },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: color.surface.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '88%', ...elevation.sheet },
});
