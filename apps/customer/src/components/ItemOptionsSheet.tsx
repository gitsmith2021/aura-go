import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { color, layout, radius, spacing } from '@aurago/shared';
import { Button, Divider, Icon, QtyStepper, Row, Txt, VegMark, tap } from '@/components/ui';
import { Sheet } from '@/components/ui/layout';
import { Photo } from '@/components/RestaurantCard';
import { inr } from '@/lib/format';
import { groupOk, unitPriceOf } from '@/lib/options';
import type { MenuAddon, MenuAddonGroup, MenuItem } from '@/lib/types';
import { t } from '@/i18n/en';

export type ItemChoice = { variantId: string | null; variantName: string | null; addons: MenuAddon[]; qty: number; unitPrice: number };

/** C05 — options sheet: size (required radios), add-on groups (checkboxes within min/max), live total. */
export function ItemOptionsSheet({ item, onClose, onAdd }: { item: MenuItem | null; onClose: () => void; onAdd: (c: ItemChoice) => void }) {
  return (
    <Sheet open={!!item} onClose={onClose}>
      {item && <Body key={item.id} item={item} onClose={onClose} onAdd={onAdd} />}
    </Sheet>
  );
}

function Body({ item, onClose, onAdd }: { item: MenuItem; onClose: () => void; onAdd: (c: ItemChoice) => void }) {
  const [variantId, setVariantId] = useState<string | null>(item.variants[0]?.id ?? null);
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState(1);

  const allAddons = item.addonGroups.flatMap((g) => g.addons);
  const addons = allAddons.filter((a) => picked.includes(a.id));
  const unit = unitPriceOf(item, variantId, addons);
  const valid = (!item.variants.length || !!variantId) && item.addonGroups.every((g) => groupOk(g, picked));

  function toggle(g: MenuAddonGroup, id: string) {
    tap();
    setPicked((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      const inGroup = g.addons.filter((a) => cur.includes(a.id)).map((a) => a.id);
      if (g.max === 1) return [...cur.filter((x) => !inGroup.includes(x)), id];   // behaves like a radio
      return inGroup.length >= g.max ? cur : [...cur, id];
    });
  }

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.md }}>
        {item.imageUrl && <Photo uri={item.imageUrl} height={200} />}
        <View style={styles.pad}>
          <Row style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
            <View style={{ paddingTop: 4 }}><VegMark veg={item.isVeg} /></View>
            <Txt v="h2" style={{ flex: 1 }}>{item.name}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} hitSlop={12} onPress={onClose}>
              <Icon name="x" />
            </Pressable>
          </Row>
          {item.description && <Txt v="bodyMedium" c={color.text.secondary}>{item.description}</Txt>}

          {item.variants.length > 0 && (
            <Group title={t.item.chooseSize} badge={t.item.required} required>
              {item.variants.map((v) => (
                <Option key={v.id} radio selected={variantId === v.id} label={v.name}
                  price={v.priceDelta ? `+${inr(v.priceDelta)}` : undefined} onPress={() => { tap(); setVariantId(v.id); }} />
              ))}
            </Group>
          )}

          {item.addonGroups.map((g) => (
            <Group key={g.id} title={g.name} required={g.min > 0}
              badge={g.min > 0 ? t.item.chooseAtLeast(g.min) : g.max < g.addons.length ? t.item.upTo(g.max) : t.item.optional}>
              {g.addons.map((a) => (
                <Option key={a.id} radio={g.max === 1} selected={picked.includes(a.id)} label={a.name}
                  price={a.price ? `+${inr(a.price)}` : undefined} onPress={() => toggle(g, a.id)} />
              ))}
            </Group>
          ))}
        </View>
      </ScrollView>
      <Divider />
      <Row style={[styles.pad, { gap: spacing.md, paddingTop: spacing.md }]}>
        <QtyStepper qty={qty} onAdd={() => setQty((n) => Math.min(20, n + 1))} onRemove={() => setQty((n) => Math.max(1, n - 1))} />
        <Button title={t.item.addItem(inr(unit * qty))} disabled={!valid} style={{ flex: 1 }}
          onPress={() => onAdd({ variantId, variantName: item.variants.find((v) => v.id === variantId)?.name ?? null, addons, qty, unitPrice: unit })} />
      </Row>
    </>
  );
}

function Group({ title, badge, required, children }: { title: string; badge: string; required?: boolean; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="bodyStrong">{title}</Txt>
        <View style={[styles.badge, { backgroundColor: required ? color.brand.purple100 : color.surface.canvas }]}>
          <Txt v="labelSmall" c={required ? color.text.brand : color.text.secondary}>{badge}</Txt>
        </View>
      </Row>
      <View style={styles.box}>{children}</View>
    </View>
  );
}

function Option({ label, price, selected, radio, onPress }: { label: string; price?: string; selected: boolean; radio: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole={radio ? 'radio' : 'checkbox'} accessibilityState={{ checked: selected }} onPress={onPress} style={styles.option}>
      <View style={[radio ? styles.radio : styles.check, selected && { borderColor: color.brand.purple700, backgroundColor: radio ? color.surface.white : color.brand.purple700 }]}>
        {selected && (radio ? <View style={styles.radioDot} /> : <Icon name="check" size={14} tint={color.text.onBrand} />)}
      </View>
      <Txt v="bodyMedium" style={{ flex: 1 }}>{label}</Txt>
      {price && <Txt v="bodyMedium" c={color.text.secondary}>{price}</Txt>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.lg, gap: spacing.xs },
  badge: { borderRadius: radius.full, paddingHorizontal: spacing.xs, paddingVertical: 2 },
  box: { borderWidth: 1, borderColor: color.border.default, borderRadius: radius.lg, paddingHorizontal: spacing.md },
  option: { minHeight: layout.minTouchTarget + 4, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  radio: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: color.border.strong, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: color.brand.purple700 },
  check: { width: 20, height: 20, borderRadius: radius.sm, borderWidth: 2, borderColor: color.border.strong, alignItems: 'center', justifyContent: 'center' },
});
