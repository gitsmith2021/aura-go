'use client';
import { useState } from 'react';
import { must } from '@/lib/api';
import { sb } from '@/lib/supabase';
import type { AddonGroup, Category, Item, Variant } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field';
import { ErrorNote } from '@/components/ui/Card';
import { t } from '@/i18n/en';

type Draft = Omit<Item, 'id' | 'item_variants' | 'addon_groups'> & { id?: string; item_variants: Variant[]; addon_groups: AddonGroup[] };

export function blankItem(brandId: string, categoryId: string | null): Draft {
  return { brand_id: brandId, category_id: categoryId, name: '', description: '', image_url: null, base_price: 0, is_veg: true,
    is_active: true, sort_order: 0, item_variants: [], addon_groups: [] };
}

/** Upload a dish/brand image to the public bucket under the brand's folder. */
export async function uploadBrandImage(brandId: string, file: File, folder: string): Promise<string> {
  const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `brands/${brandId}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from('public-media').upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return sb().storage.from('public-media').getPublicUrl(path).data.publicUrl;
}

/** Owner-only item editor: details, photo, sizes (variants) and add-on groups. */
export function ItemEditor({ item, categories, onClose, onSaved }: {
  item: Draft | null; categories: Category[]; onClose: () => void; onSaved: () => void;
}) {
  const [d, setD] = useState<Draft | null>(item);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!d) return null;
  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });

  const save = async () => {
    setSaving(true); setError(null);
    try {
      const row = {
        brand_id: d.brand_id, category_id: d.category_id, name: d.name.trim(), description: d.description?.trim() || null,
        image_url: d.image_url, base_price: Number(d.base_price), is_veg: d.is_veg, is_active: d.is_active, sort_order: d.sort_order,
      };
      const saved = d.id
        ? must(await sb().from('items').update(row).eq('id', d.id).select('id').single())
        : must(await sb().from('items').insert(row).select('id').single());
      const itemId: string = saved.id;

      // Variants: replace the set
      const keepV = d.item_variants.filter((v) => v.id).map((v) => v.id!);
      const delV = sb().from('item_variants').delete().eq('item_id', itemId);
      must(await (keepV.length ? delV.not('id', 'in', `(${keepV.join(',')})`) : delV));
      for (const v of d.item_variants.filter((x) => x.name.trim())) {
        const vr = { item_id: itemId, name: v.name.trim(), price_delta: Number(v.price_delta) || 0 };
        must(await (v.id ? sb().from('item_variants').update(vr).eq('id', v.id) : sb().from('item_variants').insert(vr)));
      }

      // Add-on groups and their add-ons
      const keepG = d.addon_groups.filter((g) => g.id).map((g) => g.id!);
      const delG = sb().from('addon_groups').delete().eq('item_id', itemId);
      must(await (keepG.length ? delG.not('id', 'in', `(${keepG.join(',')})`) : delG));
      for (const g of d.addon_groups.filter((x) => x.name.trim())) {
        const gr = { item_id: itemId, name: g.name.trim(), min_select: Number(g.min_select) || 0, max_select: Math.max(1, Number(g.max_select) || 1) };
        const groupId: string = g.id
          ? (must(await sb().from('addon_groups').update(gr).eq('id', g.id).select('id').single())).id
          : (must(await sb().from('addon_groups').insert(gr).select('id').single())).id;
        const keepA = g.addons.filter((a) => a.id).map((a) => a.id!);
        const delA = sb().from('addons').delete().eq('group_id', groupId);
        must(await (keepA.length ? delA.not('id', 'in', `(${keepA.join(',')})`) : delA));
        for (const a of g.addons.filter((x) => x.name.trim())) {
          const ar = { group_id: groupId, name: a.name.trim(), price: Number(a.price) || 0 };
          must(await (a.id ? sb().from('addons').update(ar).eq('id', a.id) : sb().from('addons').insert(ar)));
        }
      }
      onSaved(); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  };

  const valid = d.name.trim().length >= 2 && Number(d.base_price) >= 0;

  return (
    <Modal open onClose={onClose} wide title={d.id ? t.menu.editItem : t.menu.newItem}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        <Button loading={saving} disabled={!valid} onClick={() => void save()}>{t.common.save}</Button>
      </>}>
      <div className="grid grid-cols-1 gap-md md:grid-cols-2">
        <Input label={t.common.name} name="name" value={d.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
        <Select label={t.menu.category} name="category" value={d.category_id ?? ''} onChange={(e) => set({ category_id: e.target.value || null })}>
          <option value="">{t.menu.uncategorised}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Input label={t.menu.price} name="price" type="number" min={0} step="0.5" value={d.base_price}
          onChange={(e) => set({ base_price: Number(e.target.value) })} />
        <div className="flex items-end gap-lg pb-sm">
          <Checkbox label={t.menu.veg} checked={d.is_veg} onChange={(v) => set({ is_veg: v })} />
          <Checkbox label={t.menu.active} checked={d.is_active} onChange={(v) => set({ is_active: v })} />
        </div>
        <div className="md:col-span-2">
          <Textarea label={t.menu.description} name="description" maxLength={300} value={d.description ?? ''} onChange={(e) => set({ description: e.target.value })} />
        </div>
        <div className="flex items-center gap-md md:col-span-2">
          {d.image_url && <img src={d.image_url} alt="" className="h-16 w-16 rounded-md border border-border-default object-cover" />}
          <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-border-strong px-sm text-label-sm text-text-brand hover:bg-brand-purple-100">
            {t.menu.image}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = '';
              if (!f) return;
              try { set({ image_url: await uploadBrandImage(d.brand_id, f, 'items') }); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
            }} />
          </label>
        </div>
      </div>

      <h3 className="mt-lg text-h3 text-text-primary">{t.menu.variants}</h3>
      <div className="mt-xs flex flex-col gap-xs">
        {d.item_variants.map((v, i) => (
          <div key={v.id ?? `new-${i}`} className="grid grid-cols-[1fr_140px_auto] items-end gap-xs">
            <Input label={i === 0 ? t.menu.variantName : undefined} value={v.name} onChange={(e) => set({ item_variants: d.item_variants.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <Input label={i === 0 ? t.menu.priceDelta : undefined} type="number" step="0.5" value={v.price_delta}
              onChange={(e) => set({ item_variants: d.item_variants.map((x, j) => (j === i ? { ...x, price_delta: Number(e.target.value) } : x)) })} />
            <Button variant="ghost" size="sm" onClick={() => set({ item_variants: d.item_variants.filter((_, j) => j !== i) })}>{t.common.remove}</Button>
          </div>
        ))}
        <div><Button variant="secondary" size="sm" onClick={() => set({ item_variants: [...d.item_variants, { name: '', price_delta: 0 }] })}>{t.menu.addVariant}</Button></div>
      </div>

      <h3 className="mt-lg text-h3 text-text-primary">{t.menu.addons}</h3>
      <div className="mt-xs flex flex-col gap-md">
        {d.addon_groups.map((g, gi) => {
          const setG = (patch: Partial<AddonGroup>) => set({ addon_groups: d.addon_groups.map((x, j) => (j === gi ? { ...x, ...patch } : x)) });
          return (
            <div key={g.id ?? `g-${gi}`} className="rounded-md border border-border-default p-sm">
              <div className="grid grid-cols-[1fr_80px_80px_auto] items-end gap-xs">
                <Input label={t.menu.groupName} value={g.name} onChange={(e) => setG({ name: e.target.value })} />
                <Input label={t.menu.min} type="number" min={0} value={g.min_select} onChange={(e) => setG({ min_select: Number(e.target.value) })} />
                <Input label={t.menu.max} type="number" min={1} value={g.max_select} onChange={(e) => setG({ max_select: Number(e.target.value) })} />
                <Button variant="ghost" size="sm" onClick={() => set({ addon_groups: d.addon_groups.filter((_, j) => j !== gi) })}>{t.common.remove}</Button>
              </div>
              <div className="mt-xs flex flex-col gap-xs pl-md">
                {g.addons.map((a, ai) => (
                  <div key={a.id ?? `a-${ai}`} className="grid grid-cols-[1fr_120px_auto] items-end gap-xs">
                    <Input value={a.name} placeholder={t.menu.addonName}
                      onChange={(e) => setG({ addons: g.addons.map((x, j) => (j === ai ? { ...x, name: e.target.value } : x)) })} />
                    <Input type="number" step="0.5" value={a.price} placeholder="₹"
                      onChange={(e) => setG({ addons: g.addons.map((x, j) => (j === ai ? { ...x, price: Number(e.target.value) } : x)) })} />
                    <Button variant="ghost" size="sm" onClick={() => setG({ addons: g.addons.filter((_, j) => j !== ai) })}>{t.common.remove}</Button>
                  </div>
                ))}
                <div><Button variant="ghost" size="sm" onClick={() => setG({ addons: [...g.addons, { name: '', price: 0 }] })}>{t.menu.addAddon}</Button></div>
              </div>
            </div>
          );
        })}
        <div><Button variant="secondary" size="sm" onClick={() => set({ addon_groups: [...d.addon_groups, { name: '', min_select: 0, max_select: 1, addons: [] }] })}>{t.menu.addGroup}</Button></div>
      </div>
      {error && <div className="mt-md"><ErrorNote>{error}</ErrorNote></div>}
    </Modal>
  );
}
