import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Animated, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, radius, spacing } from '@aurago/shared';
import { Button, Card, Glass, Icon, Note, Row, StatusBadge, Txt, type IconName } from '@/components/ui';
import { messageOf, rpc, useLoad } from '@/lib/api';
import { time } from '@/lib/format';
import { deliveryPath } from '@/lib/job';
import { useRider } from '@/lib/rider';
import type { HistoryRow } from '@/lib/types';
import { t } from '@/i18n/en';

/** R01 — Home: purple-900 header with the Online switch, waiting card, today's stats, recent deliveries. */
export default function HomeScreen() {
  const r = useRider();
  const { home, job, stale, notice, needsSetup } = r;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const recent = useLoad(() => rpc<HistoryRow[]>('rider_delivery_history', { p_limit: 3 }), [home?.deliveredToday]);

  // Back from Phone setup or Settings: permissions may have changed.
  const { recheckSetup } = r;
  useFocusEffect(useCallback(() => { void recheckSetup(); }, [recheckSetup]));

  const online = !!home?.isOnline;
  const current = job?.assignmentStatus === 'acknowledged' ? job : null;

  async function setOnline(next: boolean) {
    setError(null);
    if (!next && job) return setError(t.home.busyOffline);
    setBusy(true);
    try {
      if ((await r.setOnline(next)) === 'setup') router.push('/setup');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await r.refresh();
    recent.reload();
    setRefreshing(false);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: layout.bottomNavClearance }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={color.brand.purple700} />}>
      <StatusBar style="light" />
      <View style={styles.band}>
        <SafeAreaView edges={['top']} style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing['2xs'] }}>
            <Txt v="overline" c={color.brand.silver300} upper>{home?.brandName ?? t.common.appName}</Txt>
            <Txt v="h1" c={color.text.onBrand} lines={1}>{t.home.greeting(home?.name ?? '')}</Txt>
          </View>
          <Glass style={styles.switchCard}>
            <Row style={{ gap: spacing.sm }}>
              <View style={[styles.dot, { backgroundColor: online ? color.brand.gold500 : color.brand.silver300 }]} />
              <View style={{ flex: 1 }}>
                <Txt v="h3" c={color.text.onBrand}>{online ? t.home.online : t.home.offline}</Txt>
                <Txt v="bodyMedium" c={color.brand.silver300}>{online ? t.home.onlineHelp : t.home.offlineHelp}</Txt>
              </View>
              <Switch accessibilityLabel={t.home.switchLabel} value={online} disabled={busy || !home}
                onValueChange={(v) => void setOnline(v)}
                trackColor={{ false: color.overlay.glassStroke, true: color.brand.gold500 }} thumbColor={color.surface.white} />
            </Row>
          </Glass>
        </SafeAreaView>
      </View>

      <View style={styles.body}>
        {error && <Note tone="error">{error}</Note>}
        {stale && <Note tone="error">{t.home.noInternet}</Note>}
        {needsSetup && (
          <Note tone="warning" action={<Button title={t.home.setupOpen} size="M" onPress={() => router.push('/setup')} />}>
            {t.home.setupNeeded}. {t.home.setupNeededBody}
          </Note>
        )}
        {notice === 'missedOffline' && !online && (
          <Note tone="warning" action={<Button title={t.home.goOnline} size="M" loading={busy} onPress={() => void setOnline(true)} />}>
            {t.home.missedOffline}
          </Note>
        )}
        {notice === 'jobGone' && (
          <Note tone="info" action={<Button title={t.common.ok} size="M" variant="secondary" onPress={r.dismissNotice} />}>
            {t.home.jobGone}
          </Note>
        )}

        {current ? (
          <Card style={styles.current} onPress={() => router.push(deliveryPath(current.order.id, current.order.status))}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="overline" c={color.text.brand} upper>{t.home.current}</Txt>
              <StatusBadge status={current.order.status} label={t.status[current.order.status] ?? current.order.status} />
            </Row>
            <Txt v="h2">{t.alert.order(current.order.orderNo)}</Txt>
            <Txt v="bodyLarge" c={color.text.secondary}>{current.outlet.name} → {current.drop.area}</Txt>
            <Button title={t.home.continue} icon="arrow-right"
              onPress={() => router.push(deliveryPath(current.order.id, current.order.status))} />
          </Card>
        ) : (
          <Card style={styles.waiting}>
            <Row style={{ gap: spacing.md }}>
              <Pulse on={online} />
              <View style={{ flex: 1, gap: spacing['2xs'] }}>
                <Txt v="h3">{online ? t.home.waitingTitle : t.home.offlineTitle}</Txt>
                <Txt v="bodyMedium" c={color.text.secondary}>{online ? t.home.waitingBody : t.home.offlineBody}</Txt>
              </View>
            </Row>
            <View style={{ gap: spacing.xs }}>
              <Txt v="labelSmall" c={color.text.secondary}>{t.home.branches}</Txt>
              {home?.outlets.length
                ? <View style={styles.chips}>{home.outlets.map((o) => (
                  <View key={o.id} style={styles.chip}><Txt v="labelSmall" c={color.text.brand}>{o.name}</Txt></View>
                ))}</View>
                : <Txt v="bodyMedium" c={color.text.secondary}>{t.home.noBranches}</Txt>}
            </View>
          </Card>
        )}

        <Txt v="h3">{t.home.today}</Txt>
        <Row style={{ gap: spacing.sm }}>
          <Stat icon="check-circle" value={home?.deliveredToday ?? 0} label={t.home.deliveries} />
          <Stat icon="shopping-bag" value={home?.outlets.length ?? 0} label={t.home.branchCount} />
        </Row>

        <Txt v="h3">{t.home.recent}</Txt>
        {recent.data?.length ? (
          <Card style={{ gap: spacing.sm }}>
            {recent.data.map((d) => (
              <Row key={d.order_id} style={{ gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Txt v="bodyStrong">{t.alert.order(d.order_no)}</Txt>
                  <Txt v="bodyMedium" c={color.text.secondary} lines={1}>{d.outlet_name} · {time(d.delivered_at ?? d.picked_up_at)}</Txt>
                </View>
                <StatusBadge status={d.status} label={t.status[d.status] ?? d.status} />
              </Row>
            ))}
          </Card>
        ) : (
          <Txt v="bodyMedium" c={color.text.secondary}>{recent.loading ? t.common.loading : t.home.noRecent}</Txt>
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <Card style={styles.stat}>
      <Icon name={icon} size={20} tint={color.text.brand} />
      <Txt v="h1">{value}</Txt>
      <Txt v="bodyMedium" c={color.text.secondary}>{label}</Txt>
    </Card>
  );
}

/** Slow pulse while waiting for orders; still when offline. */
function Pulse({ on }: { on: boolean }) {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on) { scale.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scale, { toValue: 1.15, duration: 900, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 900, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [on, scale]);
  return (
    <Animated.View style={[styles.pulse, { backgroundColor: on ? color.brand.purple100 : color.surface.disabled, transform: [{ scale }] }]}>
      <Icon name={on ? 'radio' : 'moon'} tint={on ? color.text.brand : color.text.secondary} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  band: { backgroundColor: color.brand.purple900, paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md, paddingBottom: spacing.xl },
  switchCard: { padding: spacing.md },
  dot: { width: spacing.sm, height: spacing.sm, borderRadius: radius.full },
  body: { padding: layout.screenPaddingX, gap: spacing.md },
  current: { gap: spacing.xs, borderColor: color.brand.purple700 },
  waiting: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { backgroundColor: color.brand.purple100, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: spacing['2xs'] },
  stat: { flex: 1, gap: spacing['2xs'] },
  pulse: { width: layout.riderMinTouchTarget, height: layout.riderMinTouchTarget, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
