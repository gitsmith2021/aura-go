import { FlatList, RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, spacing } from '@aurago/shared';
import { Button, Card, Loading, Note, Row, StatusBadge, Txt } from '@/components/ui';
import { must, useLoad } from '@/lib/api';
import { dateTime, inr } from '@/lib/format';
import { useSession } from '@/lib/session';
import { sb } from '@/lib/supabase';
import type { OrderSummary } from '@/lib/types';
import { t } from '@/i18n/en';

/** Orders list — newest first; refreshes whenever the tab is shown. */
export default function Orders() {
  const { profile } = useSession();
  const list = useLoad(async () => must<OrderSummary[]>(await sb().from('orders')
    .select('id, order_no, status, placed_at, grand_total, outlets(name), order_items(name, quantity)')
    .eq('customer_id', profile?.id ?? '').order('placed_at', { ascending: false }).limit(50)), [profile?.id]);

  const { reload } = list;
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: color.surface.canvas }}>
      <Txt v="h2" style={{ paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md }}>{t.orders.title}</Txt>
      {list.loading && !list.data ? <Loading /> : (
        <FlatList
          data={list.data ?? []}
          keyExtractor={(o) => o.id}
          refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}
          contentContainerStyle={{ padding: layout.screenPaddingX, gap: spacing.sm, paddingBottom: layout.bottomNavClearance }}
          ListHeaderComponent={list.error ? <Note tone="error">{list.error}</Note> : undefined}
          ListEmptyComponent={
            <View style={{ gap: spacing.md, paddingTop: spacing.xl }}>
              <Txt v="bodyMedium" c={color.text.secondary} center>{t.orders.empty}</Txt>
              <Button title={t.cart.browse} variant="secondary" onPress={() => router.navigate('/')} />
            </View>
          }
          renderItem={({ item: o }) => (
            <Card onPress={() => router.push({ pathname: '/order/[id]', params: { id: o.id } })} style={{ gap: spacing.xs }}>
              <Row style={{ justifyContent: 'space-between', gap: spacing.sm }}>
                <Txt v="bodyStrong" lines={1} style={{ flex: 1 }}>{o.outlets?.name ?? '—'}</Txt>
                <StatusBadge status={o.status} label={t.status[o.status] ?? o.status} />
              </Row>
              <Txt v="caption" c={color.text.secondary} lines={2}>
                {o.order_items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}
              </Txt>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt v="caption" c={color.text.secondary}>#{o.order_no} · {dateTime(o.placed_at)}</Txt>
                <Txt v="numericPrice">{inr(o.grand_total)}</Txt>
              </Row>
            </Card>
          )}
        />
      )}
    </SafeAreaView>
  );
}
