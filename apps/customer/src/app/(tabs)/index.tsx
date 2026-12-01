import { useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, radius, spacing } from '@aurago/shared';
import { Button, Glass, Icon, Loading, Note, Txt, tap, type IconName } from '@/components/ui';
import { Photo, RestaurantCard } from '@/components/RestaurantCard';
import { must, rpc, useLoad } from '@/lib/api';
import { useAddress } from '@/lib/address';
import { useCart } from '@/lib/cart';
import { inr } from '@/lib/format';
import { filterFeed, type Segment, type Tile } from '@/lib/feed';
import { sb } from '@/lib/supabase';
import type { Banner, HomeOutlet } from '@/lib/types';
import { t } from '@/i18n/en';

const tiles: { key: Exclude<Tile, null>; label: string; icon: IconName }[] = [
  { key: 'most', label: t.home.tileMostOrdered, icon: 'trending-up' },
  { key: 'fast', label: t.home.tileUnder15, icon: 'zap' },
  { key: 'chaats', label: t.home.tileChaats, icon: 'coffee' },
];

/** C03 — Home: dark band (address, tiles, search, categories, banners) + light restaurant feed. */
export default function Home() {
  const { current, loading: addrLoading } = useAddress();
  const cart = useCart();
  const insets = useSafeAreaInsets();
  const [tile, setTile] = useState<Tile>(null);
  const [veg, setVeg] = useState(false);
  const [category, setCategory] = useState('All');
  const [segment, setSegment] = useState<Segment>('near');

  const feed = useLoad(
    () => (current ? rpc<HomeOutlet[]>('home_outlets', { p_lat: current.lat, p_lng: current.lng }) : Promise.resolve([])),
    [current?.id],
  );
  const banners = useLoad(async () => must<Banner[]>(await sb().from('banners')
    .select('id, title, subtitle, image_url, link_type, link_value').order('sort_order').limit(6)), []);

  const result = useMemo(() => filterFeed(feed.data ?? [], { tile, veg, category, segment }), [feed.data, tile, veg, category, segment]);

  function openBanner(b: Banner) {
    if (b.link_type === 'outlet' && b.link_value) router.push({ pathname: '/restaurant/[outletId]', params: { outletId: b.link_value } });
    else if (b.link_type === 'url' && b.link_value?.startsWith('https://')) void Linking.openURL(b.link_value);
  }

  return (
    <View style={{ flex: 1, backgroundColor: color.surface.canvas }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ paddingBottom: layout.bottomNavClearance + (cart.count ? 72 : 0) }}
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => { feed.reload(); banners.reload(); }} />}>
        {/* ---------------- Dark band ---------------- */}
        <SafeAreaView edges={['top']} style={styles.band}>
          <View style={styles.addressRow}>
            <Pressable accessibilityRole="button" accessibilityLabel={t.home.deliverTo} style={{ flex: 1 }}
              onPress={() => { tap(); router.push('/addresses'); }}>
              <View style={styles.row}>
                <Icon name="map-pin" size={18} tint={color.brand.gold500} />
                <Txt v="bodyStrong" c={color.text.onBrand} lines={1}>{current ? current.label : t.home.addAddress}</Txt>
                <Icon name="chevron-down" size={18} tint={color.text.onBrand} />
              </View>
              {current && (
                <Txt v="caption" c={color.brand.silver300} lines={1} style={{ marginTop: 2 }}>
                  {[current.line1, current.line2, current.city].filter(Boolean).join(', ')}
                </Txt>
              )}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t.tabs.account} onPress={() => router.push('/account')}>
              <Glass style={styles.avatar}><Icon name="user" size={20} tint={color.text.onBrand} /></Glass>
            </Pressable>
          </View>

          <View style={styles.tiles}>
            {tiles.map((x) => {
              const on = tile === x.key;
              return (
                <Pressable key={x.key} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1 }}
                  onPress={() => { tap(); setTile(on ? null : x.key); }}>
                  <Glass style={[styles.tile, on && { borderColor: color.brand.gold500 }]}>
                    <View style={[styles.tileDisc, on && { backgroundColor: color.brand.gold500 }]}>
                      <Icon name={x.icon} size={18} tint={on ? color.brand.purple900 : color.text.onBrand} />
                    </View>
                    <Txt v="labelSmall" c={color.text.onBrand} center lines={2}>{x.label}</Txt>
                  </Glass>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.row}>
            <Pressable accessibilityRole="search" accessibilityLabel={t.home.searchPlaceholder} style={styles.search}
              onPress={() => router.push('/search')}>
              <Icon name="search" size={20} tint={color.text.secondary} />
              <Txt v="bodyMedium" c={color.text.secondary} lines={1} style={{ flex: 1 }}>{t.home.searchPlaceholder}</Txt>
            </Pressable>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: veg }} accessibilityLabel={t.home.veg}
              onPress={() => { tap(); setVeg(!veg); }} style={[styles.veg, veg && { borderColor: color.status.successFg }]}>
              <Txt v="labelSmall" c={veg ? color.status.successFg : color.text.secondary}>{t.home.veg}</Txt>
              <View style={[styles.switch, veg && { backgroundColor: color.status.successFg }]}>
                <View style={[styles.knob, veg && { alignSelf: 'flex-end' }]} />
              </View>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
            {t.home.categories.map((c) => {
              const on = category === c;
              return (
                <Pressable key={c} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { tap(); setCategory(c); }}
                  style={[styles.cat, on && { borderBottomColor: color.brand.gold500 }]}>
                  <Txt v="labelButton" c={on ? color.text.onBrand : color.brand.silver300}>{c}</Txt>
                </Pressable>
              );
            })}
          </ScrollView>

          {!!banners.data?.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.banners}>
              {banners.data.map((b, i) => {
                const body = (
                  <View style={styles.bannerInner}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt v="h3" c={i === 0 ? color.brand.purple900 : color.text.onBrand} lines={2}>{b.title}</Txt>
                      {b.subtitle && <Txt v="caption" c={i === 0 ? color.brand.purple900 : color.brand.silver300} lines={2}>{b.subtitle}</Txt>}
                    </View>
                    {b.image_url && <View style={styles.bannerImg}><Photo uri={b.image_url} height={64} iconSize={20} /></View>}
                  </View>
                );
                return (
                  <Pressable key={b.id} accessibilityRole={b.link_type === 'none' ? undefined : 'link'} onPress={() => openBanner(b)}>
                    {i === 0
                      ? <View style={[styles.banner, { backgroundColor: color.brand.gold500 }]}>{body}</View>
                      : <Glass style={styles.banner}>{body}</Glass>}
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>

        {/* ---------------- Light feed ---------------- */}
        <View style={styles.feed}>
          <View style={styles.segment}>
            {(['near', 'open'] as const).map((s) => (
              <Pressable key={s} accessibilityRole="tab" accessibilityState={{ selected: segment === s }}
                onPress={() => { tap(); setSegment(s); }} style={[styles.segBtn, segment === s && styles.segOn]}>
                <Txt v="labelButton" c={segment === s ? color.text.brand : color.text.secondary}>
                  {s === 'near' ? t.home.feedNearYou : t.home.feedOpenNow}
                </Txt>
              </Pressable>
            ))}
          </View>

          {addrLoading || (feed.loading && !feed.data) ? <Loading />
            : !current ? (
              <View style={{ gap: spacing.md }}>
                <Note>{t.home.needAddress}</Note>
                <Button title={t.address.add} icon="map-pin" onPress={() => router.push('/addresses/new')} />
              </View>
            )
            : feed.error ? (
              <View style={{ gap: spacing.md }}>
                <Note tone="error">{feed.error}</Note>
                <Button title={t.common.retry} variant="secondary" onPress={feed.reload} />
              </View>
            )
            : !feed.data?.length ? <Txt v="bodyMedium" c={color.text.secondary} center>{t.home.none}</Txt>
            : !result.outlets.length ? <Txt v="bodyMedium" c={color.text.secondary} center>{t.home.noneFiltered}</Txt>
            : (
              <>
                {result.note === 'fastest' && <Note tone="warning">{t.home.fastestNote}</Note>}
                <View style={styles.grid}>
                  {result.outlets.map((o) => (
                    <View key={o.outlet_id} style={styles.cell}>
                      <RestaurantCard outlet={o}
                        onPress={() => router.push({ pathname: '/restaurant/[outletId]', params: { outletId: o.outlet_id, cover: o.cover_url ?? '' } })} />
                    </View>
                  ))}
                </View>
              </>
            )}
        </View>
      </ScrollView>

      {cart.count > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={t.menu.viewCart} onPress={() => { tap(); router.push('/cart'); }}
          style={[styles.cartBar, { bottom: Math.max(insets.bottom, layout.bottomNav.inset) + layout.bottomNav.height + spacing.xs }]}>
          <View style={{ flex: 1 }}>
            <Txt v="labelSmall" c={color.brand.silver300} lines={1}>{cart.outletName} · {t.menu.items(cart.count)}</Txt>
            <Txt v="numericPrice" c={color.text.onBrand}>{inr(cart.displayTotal)}</Txt>
          </View>
          <Txt v="labelButton" c={color.text.onBrand}>{t.menu.viewCart}</Txt>
          <Icon name="chevron-right" size={20} tint={color.text.onBrand} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { backgroundColor: color.brand.purple900, paddingHorizontal: layout.screenPaddingX, paddingBottom: spacing.lg, gap: spacing.md, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm },
  avatar: { width: layout.minTouchTarget, height: layout.minTouchTarget, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { minHeight: 92, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  tileDisc: { width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.overlay.glassFill },
  search: { flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, backgroundColor: color.surface.white, borderRadius: radius.md, ...elevation.raised },
  veg: { height: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, backgroundColor: color.surface.white, borderRadius: radius.md, borderWidth: 1, borderColor: color.surface.white },
  switch: { width: 30, height: 18, borderRadius: radius.full, backgroundColor: color.border.strong, padding: 2, justifyContent: 'center' },
  knob: { width: 14, height: 14, borderRadius: radius.full, backgroundColor: color.surface.white },
  cats: { gap: spacing.lg },
  cat: { paddingVertical: spacing.xs, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  banners: { gap: spacing.sm },
  banner: { width: 272, minHeight: 96, borderRadius: radius.lg, overflow: 'hidden' },
  bannerInner: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  bannerImg: { width: 64, borderRadius: radius.md, overflow: 'hidden' },
  feed: { padding: layout.screenPaddingX, gap: spacing.md },
  segment: { flexDirection: 'row', backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.border.default, borderRadius: radius.md, padding: 3 },
  segBtn: { flex: 1, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: color.brand.purple100 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs / 2, rowGap: spacing.sm },
  cartBar: { position: 'absolute', left: layout.bottomNav.inset, right: layout.bottomNav.inset, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, borderRadius: radius.lg, backgroundColor: color.brand.purple700, ...elevation.raised },
  cell: { width: '50%', paddingHorizontal: spacing.xs / 2 },
});
