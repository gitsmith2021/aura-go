import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, spacing } from '@aurago/shared';
import { Icon, Txt } from './index';
import { t } from '@/i18n/en';

/** Light screen with an App bar (title + back) and an optional sticky footer for the primary action. */
export function Screen({ title, children, footer, right, onBack, onRefresh, refreshing }: {
  title?: string; children: ReactNode; footer?: ReactNode; right?: ReactNode; onBack?: () => void;
  onRefresh?: () => void; refreshing?: boolean;
}) {
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {title !== undefined && <AppBar title={title} right={right} onBack={onBack} />}
      <ScrollView contentContainerStyle={[styles.content, footer ? { paddingBottom: FOOTER_CLEARANCE } : null]} keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={color.brand.purple700} /> : undefined}>
        {children}
      </ScrollView>
      {footer && <StickyFooter>{footer}</StickyFooter>}
    </SafeAreaView>
  );
}

export function AppBar({ title, right, onBack }: { title: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <View style={styles.appBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.common.back} hitSlop={12}
        onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}>
        <Icon name="chevron-left" size={28} />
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

/** Room for a sticky footer holding one 56-tall button plus a caption line. */
const FOOTER_CLEARANCE = layout.riderMinTouchTarget + layout.bottomNavClearance;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  content: { padding: layout.screenPaddingX, gap: spacing.md, paddingBottom: spacing['3xl'] },
  appBar: { height: layout.riderMinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs, backgroundColor: color.surface.white, borderBottomWidth: 1, borderBottomColor: color.border.default },
  back: { width: layout.riderMinTouchTarget, height: layout.riderMinTouchTarget, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.surface.white, paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md, gap: spacing.xs, ...elevation.raised },
});
