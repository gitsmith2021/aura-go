import { StatusBar } from 'expo-status-bar';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, spacing } from '@aurago/shared';
import { Card, Loading, Note, Row, StatusBadge, Txt } from '@/components/ui';
import { rpc, useLoad } from '@/lib/api';
import { dateTime } from '@/lib/format';
import type { HistoryRow } from '@/lib/types';
import { t } from '@/i18n/en';

/** Past deliveries (no customer details — the server never sends them here). */
export default function HistoryScreen() {
  const list = useLoad(() => rpc<HistoryRow[]>('rider_delivery_history', { p_limit: 50 }), []);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <StatusBar style="dark" />
      <Txt v="h1" style={styles.title}>{t.history.title}</Txt>
      {list.loading && !list.data ? <Loading /> : (
        <FlatList
          data={list.data ?? []}
          keyExtractor={(d) => d.order_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={false} onRefresh={list.reload} tintColor={color.brand.purple700} />}
          ListHeaderComponent={list.error ? <Note tone="error">{list.error}</Note> : undefined}
          ListEmptyComponent={list.error ? undefined : <Txt v="bodyLarge" c={color.text.secondary}>{t.history.empty}</Txt>}
          renderItem={({ item: d }) => (
            <Card style={{ gap: spacing.xs }}>
              <Row style={{ justifyContent: 'space-between', gap: spacing.sm }}>
                <Txt v="h3">{t.alert.order(d.order_no)}</Txt>
                <StatusBadge status={d.status} label={t.status[d.status] ?? d.status} />
              </Row>
              <Txt v="bodyLarge" c={color.text.secondary} lines={1}>{d.outlet_name}</Txt>
              <View style={{ gap: spacing['2xs'] }}>
                <Txt v="bodyMedium" c={color.text.secondary}>{t.history.pickedUp}: {dateTime(d.picked_up_at)}</Txt>
                {d.delivered_at && <Txt v="bodyMedium" c={color.text.secondary}>{t.history.delivered}: {dateTime(d.delivered_at)}</Txt>}
              </View>
            </Card>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  title: { paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md, paddingBottom: spacing.sm },
  list: { paddingHorizontal: layout.screenPaddingX, gap: spacing.sm, paddingBottom: layout.bottomNavClearance },
});
