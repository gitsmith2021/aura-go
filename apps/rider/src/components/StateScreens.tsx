import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, spacing } from '@aurago/shared';
import { Button, IconDisc, Txt, type IconName } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { goHome } from '@/lib/actions';
import { t } from '@/i18n/en';

/** Full-screen message with actions: wrong app, account not active, suspended. */
export function Blocked({ icon, title, body, children }: { icon: IconName; title: string; body?: string; children?: ReactNode }) {
  return (
    <SafeAreaView style={styles.blocked}>
      <StatusBar style="dark" />
      <View style={{ alignItems: 'center' }}><IconDisc name={icon} /></View>
      <Txt v="h2" center>{title}</Txt>
      {body && <Txt v="bodyLarge" c={color.text.secondary} center>{body}</Txt>}
      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>{children}</View>
    </SafeAreaView>
  );
}

/** A delivery screen whose job is no longer this rider's (cancelled, reassigned, finished). */
export function JobGone({ title }: { title: string }) {
  return (
    <Screen title={title} onBack={goHome}>
      <Txt v="bodyLarge" c={color.text.secondary}>{t.home.jobGone}</Txt>
      <Button title={t.delivery.backHome} onPress={goHome} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  blocked: { flex: 1, backgroundColor: color.surface.canvas, padding: layout.screenPaddingX, justifyContent: 'center', gap: spacing.md },
});
