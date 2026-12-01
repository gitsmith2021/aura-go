import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, radius, spacing, typography } from '@aurago/shared';
import { Card, Icon, Note, Row, Txt, VegMark } from '@/components/ui';
import { must, rpc, useLoad } from '@/lib/api';
import { useAddress } from '@/lib/address';
import { filterFeed } from '@/lib/feed';
import { inr, km } from '@/lib/format';
import { sb } from '@/lib/supabase';
import type { HomeOutlet } from '@/lib/types';
import { t } from '@/i18n/en';

type Dish = { id: string; name: string; brand_id: string; base_price: number; is_veg: boolean };
type Hit = { kind: 'outlet'; outlet: HomeOutlet } | { kind: 'dish'; dish: Dish; outlet: HomeOutlet };

/** Search restaurants (by name/cuisine) and dishes, limited to outlets that deliver to the selected address. */
export default function Search() {
  const { current } = useAddress();
  const [q, setQ] = useState('');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const outlets = useLoad(
    () => (current ? rpc<HomeOutlet[]>('home_outlets', { p_lat: current.lat, p_lng: current.lng }) : Promise.resolve([])),
    [current?.id],
  );

  const term = q.trim();
  useEffect(() => {
    if (term.length < 2) return;
    let alive = true;
    const id = setTimeout(async () => {
      try {
        const rows = must<Dish[]>(await sb().from('items').select('id, name, brand_id, base_price, is_veg')
          .eq('is_active', true).ilike('name', `%${term.replace(/[%_]/g, '')}%`).limit(30));
        if (alive) setDishes(rows);
      } catch { if (alive) setDishes([]); }
    }, 250);
    return () => { alive = false; clearTimeout(id); };
  }, [term]);

  const hits = useMemo<Hit[]>(() => {
    if (term.length < 2) return [];
    const all = outlets.data ?? [];
    const byOutlet = filterFeed(all, { tile: null, veg: false, category: 'All', segment: 'near', query: term }).outlets
      .map((o): Hit => ({ kind: 'outlet', outlet: o }));
    // A dish shows once, at the nearest branch of its brand that delivers here.
    const nearest = new Map<string, HomeOutlet>();
    for (const o of filterFeed(all, { tile: null, veg: false, category: 'All', segment: 'near' }).outlets) {
      if (!nearest.has(o.brand_id)) nearest.set(o.brand_id, o);
    }
    const byDish = dishes.flatMap((d): Hit[] => {
      const o = nearest.get(d.brand_id);
      return o ? [{ kind: 'dish', dish: d, outlet: o }] : [];
    });
    return [...byOutlet, ...byDish];
  }, [term, outlets.data, dishes]);

  const open = (o: HomeOutlet) => router.push({ pathname: '/restaurant/[outletId]', params: { outletId: o.outlet_id } });

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: color.surface.canvas }}>
      <View style={styles.head}>
        <Txt v="h2">{t.search.title}</Txt>
        <View style={styles.input}>
          <Icon name="search" size={20} tint={color.text.secondary} />
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder={t.search.placeholder} placeholderTextColor={color.text.disabled}
            returnKeyType="search" accessibilityLabel={t.search.placeholder} style={[typography.bodyLarge, styles.field]} />
          {!!q && <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} hitSlop={12} onPress={() => setQ('')}><Icon name="x" size={18} tint={color.text.secondary} /></Pressable>}
        </View>
      </View>
      <FlatList
        data={hits}
        keyExtractor={(h) => (h.kind === 'outlet' ? `o-${h.outlet.outlet_id}` : `d-${h.dish.id}`)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: layout.screenPaddingX, gap: spacing.sm, paddingBottom: layout.bottomNavClearance }}
        ListEmptyComponent={!current ? <Note>{t.home.needAddress}</Note>
          : <Txt v="bodyMedium" c={color.text.secondary} center>{term.length < 2 ? t.search.hint : t.search.none}</Txt>}
        renderItem={({ item: h }) => h.kind === 'outlet' ? (
          <Card onPress={() => open(h.outlet)}>
            <Row style={{ gap: spacing.sm }}>
              <View style={styles.iconBox}><Icon name="shopping-bag" size={18} tint={color.brand.purple700} /></View>
              <View style={{ flex: 1 }}>
                <Txt v="bodyStrong" lines={1}>{h.outlet.brand_name}</Txt>
                <Txt v="caption" c={color.text.secondary} lines={1}>
                  {h.outlet.outlet_name} · {km(h.outlet.distance_m)} · {t.home.mins(h.outlet.eta_min)}
                </Txt>
              </View>
              <Icon name="chevron-right" size={18} tint={color.text.secondary} />
            </Row>
          </Card>
        ) : (
          <Card onPress={() => open(h.outlet)}>
            <Row style={{ gap: spacing.sm }}>
              <VegMark veg={h.dish.is_veg} />
              <View style={{ flex: 1 }}>
                <Txt v="bodyStrong" lines={1}>{h.dish.name}</Txt>
                <Txt v="caption" c={color.text.secondary} lines={1}>{h.outlet.brand_name} · {h.outlet.outlet_name}</Txt>
              </View>
              <Txt v="numericPrice">{inr(h.dish.base_price)}</Txt>
            </Row>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.md, gap: spacing.sm },
  input: { height: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.border.strong, borderRadius: radius.md },
  field: { flex: 1, color: color.text.primary, height: 48 },
  iconBox: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: color.brand.purple100, alignItems: 'center', justifyContent: 'center' },
});
