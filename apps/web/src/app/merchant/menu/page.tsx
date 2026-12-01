'use client';
import { useState } from 'react';
import { useOutlet } from '@/components/shell/OutletContext';
import { ItemEditor, blankItem } from '@/components/merchant/ItemEditor';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Badge, VegMark } from '@/components/ui/Badge';
import { Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Toggle } from '@/components/ui/Toggle';
import { Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { IconPlus } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { inr } from '@/lib/format';
import type { Category, Item, Override } from '@/lib/types';
import { t } from '@/i18n/en';

export default function MenuPage() {
  const { current, isOwner, loading } = useOutlet();
  const toast = useToast();
  const brandId = current?.brand_id;
  const [editing, setEditing] = useState<ReturnType<typeof blankItem> | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const menu = useLoad(async () => {
    if (!brandId || !current) return null;
    const [categories, items, overrides] = await Promise.all([
      sb().from('categories').select('id, brand_id, name, sort_order').eq('brand_id', brandId).order('sort_order'),
      sb().from('items').select('id, brand_id, category_id, name, description, image_url, base_price, is_veg, is_active, sort_order, item_variants(id, item_id, name, price_delta), addon_groups(id, item_id, name, min_select, max_select, addons(id, group_id, name, price))')
        .eq('brand_id', brandId).order('sort_order'),
      sb().from('outlet_item_overrides').select('outlet_id, item_id, price, in_stock').eq('outlet_id', current.outlet_id),
    ]);
    return { categories: must(categories) as Category[], items: must(items) as Item[], overrides: must(overrides) as Override[] };
  }, [brandId, current?.outlet_id]);

  if (loading || (menu.loading && !menu.data)) return <Loading label={t.common.loading} />;
  if (!current) return <Empty>{t.board.noOutlets}</Empty>;
  if (menu.error) return <ErrorNote>{menu.error}</ErrorNote>;
  const { categories, items, overrides } = menu.data!;

  const override = (itemId: string) => overrides.find((o) => o.item_id === itemId);
  const setOverride = async (itemId: string, patch: Partial<Override>) => {
    const cur = override(itemId);
    const row = { outlet_id: current.outlet_id, item_id: itemId, price: cur?.price ?? null, in_stock: cur?.in_stock ?? true, ...patch };
    try { must(await sb().from('outlet_item_overrides').upsert(row, { onConflict: 'outlet_id,item_id' }).select('item_id')); menu.reload(); }
    catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
  };
  const addCategory = async () => {
    if (!newCategory?.trim()) return;
    try {
      must(await sb().from('categories').insert({ brand_id: current.brand_id, name: newCategory.trim(), sort_order: categories.length + 1 }).select('id'));
      setNewCategory(null); menu.reload();
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
  };

  const groups = [...categories.map((c) => ({ id: c.id as string | null, name: c.name })), { id: null, name: t.menu.uncategorised }];

  return (
    <div>
      <PageHeader title={t.menu.title} subtitle={`${current.brand_name} · ${current.outlet_name}`}
        action={isOwner && <div className="flex gap-sm">
          <Button variant="secondary" onClick={() => setNewCategory('')}>{t.menu.addCategory}</Button>
          <Button icon={<IconPlus />} onClick={() => setEditing(blankItem(current.brand_id, categories[0]?.id ?? null))}>{t.menu.addItem}</Button>
        </div>} />
      {!isOwner && <p className="mb-md text-body-md text-text-secondary">{t.menu.ownerOnly}</p>}

      <div className="flex flex-col gap-lg">
        {groups.map((g) => {
          const rows = items.filter((i) => i.category_id === g.id);
          if (!rows.length && g.id === null) return null;
          return (
            <section key={g.id ?? 'none'} className="rounded-lg border border-border-default bg-surface-white">
              <h2 className="border-b border-border-default px-lg py-sm text-h3 text-text-primary">{g.name}</h2>
              {!rows.length ? <p className="px-lg py-md text-body-md text-text-secondary">{t.menu.noItems}</p> : (
                <ul className="divide-y divide-border-default">
                  {rows.map((i) => {
                    const ov = override(i.id);
                    return (
                      <li key={i.id} className="flex flex-wrap items-center gap-md px-lg py-sm">
                        {i.image_url ? <img src={i.image_url} alt="" className="h-12 w-12 rounded-md object-cover" />
                          : <div className="h-12 w-12 rounded-md bg-brand-purple-100" />}
                        <div className="min-w-48 flex-1">
                          <p className="flex items-center gap-xs text-body-strong text-text-primary"><VegMark veg={i.is_veg} /> {i.name}
                            {!i.is_active && <Badge>{t.common.inactive}</Badge>}</p>
                          <p className="text-caption text-text-secondary">
                            {inr(i.base_price)}
                            {i.item_variants.length > 0 && ` · ${i.item_variants.map((v) => v.name).join(' / ')}`}
                            {i.addon_groups.length > 0 && ` · ${i.addon_groups.map((x) => x.name).join(', ')}`}
                          </p>
                        </div>
                        <Toggle label={t.menu.inStock} checked={ov?.in_stock ?? true} onChange={(v) => void setOverride(i.id, { in_stock: v })} />
                        <div className="w-36">
                          <Input aria-label={t.menu.branchPrice} type="number" min={0} step="0.5" placeholder={String(i.base_price)}
                            defaultValue={ov?.price ?? ''} key={`${i.id}-${ov?.price ?? ''}`}
                            onBlur={(e) => {
                              const v = e.target.value.trim();
                              const next = v === '' ? null : Number(v);
                              if (next !== (ov?.price ?? null)) void setOverride(i.id, { price: next });
                            }} />
                        </div>
                        {isOwner && <Button size="sm" variant="ghost" onClick={() => setEditing({ ...i, item_variants: i.item_variants, addon_groups: i.addon_groups })}>{t.common.edit}</Button>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {editing && <ItemEditor key={editing.id ?? 'new'} item={editing} categories={categories} onClose={() => setEditing(null)} onSaved={menu.reload} />}
      <Modal open={newCategory !== null} onClose={() => setNewCategory(null)} title={t.menu.addCategory}
        footer={<><Button variant="ghost" onClick={() => setNewCategory(null)}>{t.common.cancel}</Button>
          <Button disabled={!newCategory?.trim()} onClick={() => void addCategory()}>{t.common.save}</Button></>}>
        <Input label={t.menu.categoryName} value={newCategory ?? ''} maxLength={40} autoFocus onChange={(e) => setNewCategory(e.target.value)} />
      </Modal>
    </div>
  );
}
