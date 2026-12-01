import { useEffect, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { OrderStatus } from '@aurago/shared';
import { color, radius, spacing } from '@aurago/shared';
import { Button, Card, Divider, Icon, Loading, Note, Row, StatusBadge, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { haversine, inr, km, time } from '@/lib/format';
import { sb } from '@/lib/supabase';
import type { Tracking } from '@/lib/types';
import { t } from '@/i18n/en';

type OrderRow = {
  id: string; order_no: number; status: OrderStatus; placed_at: string; accepted_at: string | null; ready_at: string | null;
  picked_up_at: string | null; delivered_at: string | null; item_total: number; delivery_fee: number; platform_fee: number;
  tax_total: number; grand_total: number; notes: string | null;
  outlets: { name: string; phone: string | null; accept_timeout_s: number } | null;
  order_items: { id: string; name: string; variant_name: string | null; quantity: number; line_total: number }[];
};

const STEPS = ['accepted', 'preparing', 'picked_up', 'delivered'] as const;
const ORDER: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered'];
const ACTIVE: OrderStatus[] = ['accepted', 'preparing', 'ready', 'picked_up'];

/** C07 (placed, waiting) and C08 (tracking, without the map for now). */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const order = useLoad(async () => must<OrderRow>(await sb().from('orders')
    .select('id, order_no, status, placed_at, accepted_at, ready_at, picked_up_at, delivered_at, item_total, delivery_fee, platform_fee, tax_total, grand_total, notes, outlets(name, phone, accept_timeout_s), order_items(id, name, variant_name, quantity, line_total)')
    .eq('id', id).single()), [id]);
  const status = order.data?.status;
  const tracking = useLoad(() => (status && ACTIVE.includes(status) ? rpc<Tracking>('order_tracking', { p_order: id }) : Promise.resolve(null)), [id, status]);
  const otp = useLoad(async () => {
    const { data } = await sb().from('order_otps').select('delivery_otp').eq('order_id', id).maybeSingle();
    return (data?.delivery_otp as string | undefined) ?? null;
  }, [id]);
  const [live, setLive] = useState<{ lat: number; lng: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [cancelling, setCancelling] = useState(false);

  // Realtime: order status changes + the rider's live position (broadcast from the rider app).
  const { reload } = order;
  useEffect(() => {
    // `order:{id}` is a private channel: the server lets only this order's customer, rider, branch staff and admin join.
    const client = sb();
    let ch: ReturnType<typeof client.channel> | null = null;
    let gone = false;
    void client.realtime.setAuth().then(() => {
      if (gone) return;
      ch = client.channel(`order:${id}`, { config: { private: true } })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => reload())
        .on('broadcast', { event: 'location' }, (m) => {
          const p = m.payload as { lat?: number; lng?: number };
          if (typeof p.lat === 'number' && typeof p.lng === 'number') setLive({ lat: p.lat, lng: p.lng });
        })
        .subscribe();
    });
    return () => { gone = true; if (ch) void client.removeChannel(ch); };
  }, [id, reload]);

  useEffect(() => {
    if (status !== 'placed') return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [status]);

  function cancel() {
    Alert.alert(t.order.cancel, t.order.cancelConfirm, [
      { text: t.order.cancelNo, style: 'cancel' },
      { text: t.order.cancelYes, style: 'destructive', onPress: async () => {
        setCancelling(true);
        try { await rpc('order_transition', { p_order: id, p_to: 'cancelled' }); reload(); }
        catch (e) { Alert.alert(t.order.cancel, messageOf(e)); }
        finally { setCancelling(false); }
      } },
    ]);
  }

  const o = order.data;
  if (!o) return <Screen title="">{order.error ? <Note tone="error">{order.error}</Note> : <Loading />}</Screen>;

  const back = () => router.replace('/orders');
  const reached = ORDER.indexOf(o.status);
  const rider = tracking.data?.rider ?? null;
  const riderPos = live ?? (rider?.lat != null && rider.lng != null ? { lat: rider.lat, lng: rider.lng } : null);
  const distance = riderPos && tracking.data ? haversine(riderPos, tracking.data.drop) : null;

  return (
    <Screen title={`#${o.order_no}`} onBack={back} right={<View style={{ paddingRight: spacing.sm }}><StatusBadge status={o.status} label={t.status[o.status] ?? o.status} /></View>}>
      {o.status === 'placed' ? (
        <Card style={{ alignItems: 'center', gap: spacing.sm }}>
          <View style={styles.check}><Icon name="check" size={32} tint={color.status.successFg} /></View>
          <Txt v="h2" center>{t.order.placed}</Txt>
          <Txt v="bodyMedium" c={color.text.secondary} center>{t.order.waiting}</Txt>
          <View style={styles.track}>
            <View style={[styles.bar, { width: `${Math.min(100, ((now - Date.parse(o.placed_at)) / 1000 / (o.outlets?.accept_timeout_s ?? 180)) * 100)}%` }]} />
          </View>
          <Note>{t.order.refundNote}</Note>
          <Button title={t.order.cancel} variant="ghost" onPress={cancel} loading={cancelling} />
        </Card>
      ) : o.status === 'rejected' || o.status === 'cancelled' ? (
        <Card style={{ gap: spacing.sm }}>
          <Txt v="h2">{t.order.title(o.status)}</Txt>
          <Note tone="info">{t.order.refunded}</Note>
        </Card>
      ) : (
        <>
          <Card style={{ gap: spacing.md }}>
            <Txt v="h2">{t.order.title(o.status)}</Txt>
            <View style={{ gap: spacing.sm }}>
              {STEPS.map((s) => {
                const done = reached >= ORDER.indexOf(s);
                return (
                  <Row key={s} style={{ gap: spacing.sm }}>
                    <View style={[styles.dot, done && { backgroundColor: color.brand.purple700, borderColor: color.brand.purple700 }]}>
                      {done && <Icon name="check" size={12} tint={color.text.onBrand} />}
                    </View>
                    <Txt v={done ? 'bodyStrong' : 'bodyMedium'} c={done ? color.text.primary : color.text.secondary}>{t.order.steps[s]}</Txt>
                  </Row>
                );
              })}
            </View>
          </Card>

          {o.status !== 'delivered' && (
            <>
              <Card style={{ gap: spacing.sm }}>
                <Txt v="labelSmall" c={color.text.secondary} upper>{t.order.rider}</Txt>
                {rider ? (
                  <Row style={{ gap: spacing.sm }}>
                    <View style={styles.avatar}><Icon name="user" size={20} tint={color.text.brand} /></View>
                    <View style={{ flex: 1 }}>
                      <Txt v="bodyStrong">{rider.name}</Txt>
                      <Txt v="caption" c={color.text.secondary}>
                        {[rider.vehicleNumber, distance != null ? t.order.riderAway(km(Math.round(distance))) : null].filter(Boolean).join(' · ')}
                      </Txt>
                    </View>
                    <Button title={t.common.call} size="S" variant="secondary" icon="phone"
                      onPress={() => void Linking.openURL(`tel:+${rider.phone}`)} accessibilityLabel={`${t.common.call} ${rider.name}`} />
                  </Row>
                ) : <Txt v="bodyMedium" c={color.text.secondary}>{t.order.riderAssigning}</Txt>}
                <Txt v="caption" c={color.text.secondary}>{t.order.mapSoon}</Txt>
              </Card>
              {otp.data && (
                <View style={styles.otp}>
                  <Txt v="labelSmall" upper>{t.order.otpTitle}</Txt>
                  <Txt v="numericOtp">{otp.data.split('').join(' ')}</Txt>
                  <Txt v="caption" c={color.text.secondary}>{t.order.otpHelp}</Txt>
                </View>
              )}
            </>
          )}
        </>
      )}

      <Card style={{ gap: spacing.xs }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="bodyStrong">{o.outlets?.name}</Txt>
          <Txt v="caption" c={color.text.secondary}>{time(o.placed_at)}</Txt>
        </Row>
        {o.order_items.map((i) => (
          <Row key={i.id} style={{ justifyContent: 'space-between', gap: spacing.sm }}>
            <Txt v="bodyMedium" style={{ flex: 1 }}>{i.quantity} × {i.name}{i.variant_name ? ` (${i.variant_name})` : ''}</Txt>
            <Txt v="bodyMedium">{inr(i.line_total)}</Txt>
          </Row>
        ))}
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}><Txt v="caption" c={color.text.secondary}>{t.cart.itemTotal}</Txt><Txt v="caption">{inr(o.item_total)}</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt v="caption" c={color.text.secondary}>{t.cart.deliveryFee}</Txt><Txt v="caption">{inr(o.delivery_fee)}</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt v="caption" c={color.text.secondary}>{t.cart.platformFee}</Txt><Txt v="caption">{inr(o.platform_fee)}</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt v="caption" c={color.text.secondary}>{t.cart.gst}</Txt><Txt v="caption">{inr(o.tax_total)}</Txt></Row>
        <Row style={{ justifyContent: 'space-between' }}><Txt v="bodyStrong">{t.cart.toPay}</Txt><Txt v="numericPrice">{inr(o.grand_total)}</Txt></Row>
      </Card>

      {o.outlets?.phone && (
        <Button title={t.order.help} variant="ghost" icon="phone" onPress={() => void Linking.openURL(`tel:${o.outlets?.phone}`)} />
      )}
      {o.notes && <Txt v="caption" c={color.text.secondary}>“{o.notes}”</Txt>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  check: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: color.status.successBg, alignItems: 'center', justifyContent: 'center' },
  track: { alignSelf: 'stretch', height: 6, borderRadius: radius.full, backgroundColor: color.surface.disabled, overflow: 'hidden' },
  bar: { height: 6, backgroundColor: color.brand.purple700 },
  dot: { width: 22, height: 22, borderRadius: radius.full, borderWidth: 2, borderColor: color.border.strong, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: color.brand.purple100, alignItems: 'center', justifyContent: 'center' },
  otp: { backgroundColor: color.brand.gold100, borderWidth: 1, borderColor: color.brand.gold500, borderRadius: radius.lg, padding: spacing.md, gap: spacing.xs, alignItems: 'center' },
});
