import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, elevation, layout, radius, spacing } from '@aurago/shared';
import { Button, Glass, Icon, Loading, Note, QtyStepper, Row, Txt, VegMark, tap } from '@/components/ui';
import { Photo } from '@/components/RestaurantCard';
import { ItemOptionsSheet, type ItemChoice } from '@/components/ItemOptionsSheet';
import { rpc, useLoad } from '@/lib/api';
import { useAddress } from '@/lib/address';
import { useCart } from '@/lib/cart';
import { hhmm, inr, km } from '@/lib/format';
import type { MenuItem, OutletMenu } from '@/lib/types';
import { t } from '@/i18n/en';

/** C04 — Restaurant menu. */
export default function Restaurant() {
  const { outletId, cover } = useLocalSearchParams<{ outletId: string; cover?: string }>();
  const { current } = useAddress();
  const cart = useCart();
  const insets = useSafeAreaInsets();
  const menu = useLoad(() => rpc<OutletMenu>('outlet_menu', { p_outlet: outletId, p_lat: current?.lat ?? null, p_lng: current?.lng ?? null }),
    [outletId, current?.id]);
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const [activeCat, setActiveCat] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const catY = useRef<number[]>([]);
  const tabsY = useRef(0);

  const o = menu.data?.outlet;
  const canOrder = !!o && o.isOpen && !o.isPaused && o.serviceable;
  const cats = useMemo(() => (menu.data?.categories ?? []).filter((c) => c.items.length), [menu.data]);

  /** Ask before replacing a cart from another restaurant. */
  function guard(then: () => void) {
    if (!o || !cart.outletId || cart.outletId === o.id || !cart.lines.length) return then();
    Alert.alert(t.cart.replaceTitle, t.cart.replaceBody(cart.outletName ?? ''), [
      { text: t.cart.keep, style: 'cancel' },
      { text: t.cart.replace, style: 'destructive', onPress: then },
    ]);
  }

  function addPlain(item: MenuItem) {
    guard(() => cart.add({ id: o!.id, name: o!.brandName }, {
      itemId: item.id, variantId: null, addonIds: [], qty: 1, name: item.name, isVeg: item.isVeg,
      variantName: null, addonNames: [], unitPrice: item.price,
    }));
  }
  function addChoice(item: MenuItem, c: ItemChoice) {
    setSheetItem(null);
    guard(() => cart.add({ id: o!.id, name: o!.brandName }, {
      itemId: item.id, variantId: c.variantId, addonIds: c.addons.map((a) => a.id), qty: c.qty, name: item.name,
      isVeg: item.isVeg, variantName: c.variantName, addonNames: c.addons.map((a) => a.name), unitPrice: c.unitPrice,
    }));
  }
  /** − on the menu row removes from the most recent line of that item. */
  function removeOne(item: MenuItem) {
    const line = [...cart.lines].reverse().find((l) => l.itemId === item.id);
    if (line) cart.setQty(line.key, line.qty - 1);
  }
  const hasOptions = (i: MenuItem) => i.variants.length > 0 || i.addonGroups.length > 0;

  if (menu.loading && !menu.data) return <View style={{ flex: 1, backgroundColor: color.brand.purple900 }}><Loading /></View>;
  if (!o) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Note tone="error">{menu.error ?? t.home.none}</Note>
        <Button title={t.common.retry} variant="secondary" onPress={menu.reload} />
      </View>
    );
  }

  const cartHere = cart.outletId === o.id && cart.count > 0;
  const status = o.isPaused ? t.menu.pausedBanner : !o.isOpen ? t.menu.closedBanner : !o.serviceable ? t.menu.notServiceable : null;

  return (
    <View style={{ flex: 1, backgroundColor: color.surface.canvas }}>
      <StatusBar style="light" />
      <ScrollView ref={scroll} stickyHeaderIndices={[1]} scrollEventThrottle={64}
        contentContainerStyle={{ paddingBottom: cartHere ? 120 : spacing['3xl'] }}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y + 60;
          let i = 0;
          catY.current.forEach((cy, idx) => { if (tabsY.current + cy <= y) i = idx; });
          if (i !== activeCat) setActiveCat(i);
        }}>
        {/* Header: photo + purple-900 info block */}
        <View style={{ backgroundColor: color.brand.purple900 }}>
          <View>
            <Photo uri={cover || menu.data?.categories.flatMap((c) => c.items).find((i) => i.imageUrl)?.imageUrl} height={180} />
            <View style={styles.fade} />
            <View style={[styles.topBtns, { top: insets.top + spacing.xs }]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
                <Glass style={styles.round}><Icon name="chevron-left" tint={color.text.onBrand} /></Glass>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t.search.title} onPress={() => router.push('/search')}>
                <Glass style={styles.round}><Icon name="search" size={20} tint={color.text.onBrand} /></Glass>
              </Pressable>
            </View>
          </View>
          <View style={styles.info}>
            <Txt v="h1" c={color.text.onBrand}>{o.brandName}</Txt>
            <Txt v="bodyMedium" c={color.brand.silver300} lines={2}>{cats.map((c) => c.name).filter(Boolean).join(' · ')}</Txt>
            <Row style={{ gap: spacing.xs, flexWrap: 'wrap', marginTop: spacing.xs }}>
              <Glass style={styles.pill}>
                <Icon name="clock" size={14} tint={o.isOpen ? color.brand.gold500 : color.brand.silver300} />
                <Txt v="labelSmall" c={color.text.onBrand}>
                  {o.isOpen ? t.menu.open(hhmm(o.closesAt)) : o.opensAt ? t.menu.opensAt(hhmm(o.opensAt)) : t.menu.closedNow}
                </Txt>
              </Glass>
              <Glass style={styles.pill}>
                <Icon name="map-pin" size={14} tint={color.text.onBrand} />
                <Txt v="labelSmall" c={color.text.onBrand}>{o.name}{o.distanceM != null ? ` · ${km(o.distanceM)}` : ''}</Txt>
              </Glass>
              {o.etaMin != null && (
                <Glass style={styles.pill}><Txt v="labelSmall" c={color.text.onBrand}>{t.home.mins(o.etaMin)}</Txt></Glass>
              )}
              {o.deliveryFee != null && (
                <Glass style={styles.pill}><Txt v="labelSmall" c={color.text.onBrand}>{t.menu.deliveryFee(inr(o.deliveryFee))}</Txt></Glass>
              )}
            </Row>
          </View>
        </View>

        {/* Sticky category tabs */}
        <View onLayout={(e) => { tabsY.current = e.nativeEvent.layout.y; }} style={styles.tabsWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
            {cats.map((c, i) => (
              <Pressable key={c.id} accessibilityRole="tab" accessibilityState={{ selected: i === activeCat }}
                onPress={() => { tap(); scroll.current?.scrollTo({ y: tabsY.current + (catY.current[i] ?? 0) - 52, animated: true }); }}
                style={[styles.tab, i === activeCat && { borderBottomColor: color.brand.purple700 }]}>
                <Txt v="labelButton" c={i === activeCat ? color.text.brand : color.text.secondary}>{c.name ?? t.menu.other}</Txt>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={{ padding: layout.screenPaddingX, gap: spacing.md }}>
          {status && <Note tone={o.isPaused || !o.serviceable ? 'warning' : 'info'}>{status}</Note>}
          {cats.map((c, ci) => (
            <View key={c.id} onLayout={(e) => { catY.current[ci] = e.nativeEvent.layout.y + layout.screenPaddingX; }} style={{ gap: spacing.xs }}>
              <Txt v="h3">{c.name ?? t.menu.other}</Txt>
              <View style={styles.list}>
                {c.items.map((item, ii) => (
                  <View key={item.id} style={[styles.item, ii > 0 && { borderTopWidth: 1, borderTopColor: color.border.default }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <VegMark veg={item.isVeg} />
                      <Txt v="bodyStrong">{item.name}</Txt>
                      <Txt v="numericPrice">{inr(item.price)}</Txt>
                      {item.description && <Txt v="caption" c={color.text.secondary} lines={2}>{item.description}</Txt>}
                    </View>
                    <View style={{ alignItems: 'center', gap: spacing['2xs'] }}>
                      {item.imageUrl && <View style={styles.thumb}><Photo uri={item.imageUrl} height={88} iconSize={20} /></View>}
                      <View style={item.imageUrl ? { marginTop: -spacing.lg } : undefined}>
                        {!item.inStock ? <View style={styles.soldOut}><Txt v="labelSmall" c={color.text.secondary}>{t.menu.soldOut}</Txt></View>
                          : (
                            <QtyStepper qty={cart.outletId === o.id ? cart.qtyOf(item.id) : 0} disabled={!canOrder} addLabel={t.menu.add}
                              onAdd={() => (hasOptions(item) ? guard(() => setSheetItem(item)) : addPlain(item))}
                              onRemove={() => removeOne(item)} />
                          )}
                      </View>
                      {hasOptions(item) && item.inStock && <Txt v="caption" c={color.text.secondary}>{t.menu.customisable}</Txt>}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {cartHere && (
        <Pressable accessibilityRole="button" accessibilityLabel={t.menu.viewCart} onPress={() => { tap(); router.push('/cart'); }}
          style={[styles.cartBar, { bottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={{ flex: 1 }}>
            <Txt v="labelSmall" c={color.brand.silver300}>{t.menu.items(cart.count)}</Txt>
            <Txt v="numericPrice" c={color.text.onBrand}>{inr(cart.displayTotal)}</Txt>
          </View>
          <Txt v="labelButton" c={color.text.onBrand}>{t.menu.viewCart}</Txt>
          <Icon name="chevron-right" size={20} tint={color.text.onBrand} />
        </Pressable>
      )}

      <ItemOptionsSheet item={sheetItem} onClose={() => setSheetItem(null)} onAdd={(c) => sheetItem && addChoice(sheetItem, c)} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, padding: layout.screenPaddingX, gap: spacing.md, justifyContent: 'center', backgroundColor: color.surface.canvas },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, backgroundColor: color.overlay.photo },
  topBtns: { position: 'absolute', left: layout.screenPaddingX, right: layout.screenPaddingX, flexDirection: 'row', justifyContent: 'space-between' },
  round: { width: layout.minTouchTarget, height: layout.minTouchTarget, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  info: { paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing['2xs'] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing['2xs'], borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: spacing['2xs'] },
  tabsWrap: { backgroundColor: color.surface.white, borderBottomWidth: 1, borderBottomColor: color.border.default },
  tabs: { paddingHorizontal: layout.screenPaddingX, gap: spacing.lg },
  tab: { height: 48, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  list: { backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.border.default, borderRadius: radius.lg, paddingHorizontal: spacing.md },
  item: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
  thumb: { width: 104, borderRadius: radius.lg, overflow: 'hidden' },
  soldOut: { width: 92, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface.disabled },
  cartBar: { position: 'absolute', left: layout.bottomNav.inset, right: layout.bottomNav.inset, minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, borderRadius: radius.lg, backgroundColor: color.brand.purple700, ...elevation.raised },
});
