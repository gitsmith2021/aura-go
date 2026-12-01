import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, spacing } from '@aurago/shared';
import { Button, Card, Divider, Icon, IconDisc, Note, Row, Txt } from '@/components/ui';
import { messageOf } from '@/lib/api';
import { phone } from '@/lib/format';
import { useRider } from '@/lib/rider';
import { useSession } from '@/lib/session';
import { t } from '@/i18n/en';

export default function ProfileScreen() {
  const { profile } = useSession();
  const { home, job, signOut } = useRider();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSignOut() {
    if (job) return setError(t.profile.signOutBusy);
    setBusy(true); setError(null);
    try { await signOut(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  }

  const rows: [string, string][] = [
    [t.profile.phone, phone(profile?.phone) || '—'],
    [t.profile.vehicle, home?.vehicleNumber ?? '—'],
    [t.profile.restaurant, home?.brandName ?? '—'],
    [t.profile.branches, home?.outlets.map((o) => o.name).join(', ') || '—'],
    [t.profile.account, home ? t.riderStatus[home.status] ?? home.status : '—'],
  ];

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content}>
        <Txt v="h1">{t.profile.title}</Txt>
        <Row style={{ gap: spacing.md }}>
          <IconDisc name="user" />
          <Txt v="h2" style={{ flex: 1 }} lines={2}>{home?.name ?? profile?.full_name ?? ''}</Txt>
        </Row>

        <Card style={{ gap: spacing.sm }}>
          {rows.map(([label, value], i) => (
            <View key={label} style={{ gap: spacing.sm }}>
              {i > 0 && <Divider />}
              <View style={{ gap: spacing['2xs'] }}>
                <Txt v="labelSmall" c={color.text.secondary}>{label}</Txt>
                <Txt v="bodyLarge">{value}</Txt>
              </View>
            </View>
          ))}
        </Card>

        <Card onPress={() => router.push('/setup')} style={styles.link}>
          <Row style={{ gap: spacing.sm }}>
            <IconDisc name="smartphone" />
            <View style={{ flex: 1 }}>
              <Txt v="bodyStrong">{t.profile.setup}</Txt>
              <Txt v="bodyMedium" c={color.text.secondary}>{t.profile.setupHelp}</Txt>
            </View>
            <Icon name="chevron-right" tint={color.text.secondary} />
          </Row>
        </Card>

        {error && <Note tone="warning">{error}</Note>}
        <Button title={t.profile.signOut} variant="secondary" icon="log-out" loading={busy} onPress={() => void onSignOut()} />
        <Txt v="caption" c={color.text.secondary} center>{t.profile.version} {Constants.expoConfig?.version ?? ''}</Txt>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  content: { padding: layout.screenPaddingX, gap: spacing.md, paddingBottom: layout.bottomNavClearance },
  link: { minHeight: layout.riderMinTouchTarget, justifyContent: 'center' },
});
