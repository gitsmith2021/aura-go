import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { View } from 'react-native';
import { color, spacing } from '@aurago/shared';
import { JobGone } from '@/components/StateScreens';
import { StepProgress } from '@/components/StepProgress';
import { Button, Card, Divider, IconDisc, Loading, Note, Row, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { callPhone, goHome, navigateTo } from '@/lib/actions';
import { messageOf, rpc } from '@/lib/api';
import { canPickUp, itemCount } from '@/lib/job';
import { useRider } from '@/lib/rider';
import { useDeliveryJob } from '@/lib/useDeliveryJob';
import { t } from '@/i18n/en';

/** R03 — Pickup: branch (Navigate, Call), items, "match the bag" tip, Mark picked up (only once ready). */
export default function PickupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { job, gone } = useDeliveryJob(id, 'pickup');
  const { refresh } = useRider();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!job) return gone ? <JobGone title={t.delivery.pickupTitle} /> : <Loading />;
  const ready = canPickUp(job.order.status);

  async function markPickedUp() {
    setBusy(true); setError(null);
    try {
      await rpc('order_transition', { p_order: id, p_to: 'picked_up' });
      await refresh();                     // the screen moves on to Drop by itself
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={`${t.delivery.pickupTitle} · ${t.alert.order(job.order.orderNo)}`} onBack={goHome} onRefresh={() => void refresh()}
      footer={<>
        {error && <Txt v="bodyMedium" c={color.status.errorFg}>{error}</Txt>}
        <Button title={t.delivery.markPickedUp} icon="package" disabled={!ready} loading={busy} onPress={() => void markPickedUp()} />
      </>}>
      <StatusBar style="dark" />
      <StepProgress current={0} />

      <Card style={{ gap: spacing.sm }}>
        <Row style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <IconDisc name="shopping-bag" />
          <View style={{ flex: 1, gap: spacing['2xs'] }}>
            <Txt v="overline" c={color.text.secondary} upper>{t.delivery.branch}</Txt>
            <Txt v="h3">{job.outlet.name}</Txt>
            <Txt v="bodyMedium" c={color.text.secondary}>{job.outlet.address}</Txt>
          </View>
        </Row>
        <Row style={{ gap: spacing.sm }}>
          <Button title={t.common.navigate} icon="navigation" variant="secondary" size="L" style={{ flex: 1 }}
            onPress={() => void navigateTo(job.outlet)} />
          <Button title={t.common.call} icon="phone" variant="secondary" size="L" style={{ flex: 1 }}
            onPress={() => void callPhone(job.outlet.phone)} />
        </Row>
      </Card>

      <Note tone={ready ? 'success' : 'info'}>{ready ? t.delivery.ready : t.delivery.notReady}</Note>

      <Card style={{ gap: spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="h3">{t.delivery.itemsTitle}</Txt>
          <Txt v="bodyStrong" c={color.text.secondary}>{t.alert.items(itemCount(job.order.items))}</Txt>
        </Row>
        {job.order.items.map((it, i) => (
          <View key={i} style={{ gap: spacing.sm }}>
            {i > 0 && <Divider />}
            <Row style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
              <Txt v="bodyStrong" c={color.text.brand}>{it.qty} ×</Txt>
              <View style={{ flex: 1 }}>
                <Txt v="bodyLarge">{it.name}</Txt>
                {it.variantName && <Txt v="bodyMedium" c={color.text.secondary}>{it.variantName}</Txt>}
              </View>
            </Row>
          </View>
        ))}
      </Card>

      <Note tone="warning">{t.delivery.matchBag(job.order.orderNo)}</Note>
    </Screen>
  );
}
