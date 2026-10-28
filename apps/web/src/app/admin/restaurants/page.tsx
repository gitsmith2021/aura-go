'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { IconPlus } from '@/components/ui/icons';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { inr } from '@/lib/format';
import { t } from '@/i18n/en';

type Status = 'pending' | 'active' | 'inactive';
type Brand = { id: string; name: string; commission_pct: number; status: Status };
type Outlet = {
  id: string; brand_id: string; name: string; address: string; phone: string | null; lat: number; lng: number;
  delivery_radius_m: number; min_order_value: number; accept_timeout_s: number; is_paused: boolean; status: Status;
};

const statusTone = (s: Status) => (s === 'active' ? 'success' : s === 'pending' ? 'warning' : 'neutral');
const statusLabel = (s: Status) => (s === 'active' ? t.common.active : s === 'pending' ? t.admin.pending : t.common.inactive);

export default function RestaurantsPage() {
  const data = useLoad(async () => ({
    brands: must(await sb().from('brands').select('id, name, commission_pct, status').order('name')) as Brand[],
    outlets: await rpc<Outlet[]>('admin_outlets'),
  }), []);
  const [brandEdit, setBrandEdit] = useState<Brand | 'new' | null>(null);
  const [outletEdit, setOutletEdit] = useState<{ brandId: string; outlet?: Outlet } | null>(null);

  if (data.loading && !data.data) return <Loading label={t.common.loading} />;
  if (data.error || !data.data) return <ErrorNote>{data.error}</ErrorNote>;
  const { brands, outlets } = data.data;

  return (
    <div>
      <PageHeader title={t.admin.restaurants} action={<Button icon={<IconPlus />} onClick={() => setBrandEdit('new')}>{t.admin.addBrand}</Button>} />
      {!brands.length && <Empty>{t.admin.addBrand}</Empty>}
      <div className="flex flex-col gap-lg">
        {brands.map((b) => (
          <Card key={b.id} title={b.name}
            action={<div className="flex items-center gap-sm">
              <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
              <span className="text-caption text-text-secondary">{t.admin.commissionPct}: {Number(b.commission_pct)}%</span>
              <Button size="sm" variant="ghost" onClick={() => setBrandEdit(b)}>{t.common.edit}</Button>
              <Button size="sm" variant="secondary" icon={<IconPlus width={16} height={16} />} onClick={() => setOutletEdit({ brandId: b.id })}>{t.admin.addOutlet}</Button>
            </div>}>
            <Table rows={outlets.filter((o) => o.brand_id === b.id)} rowKey={(o) => o.id} onRow={(o) => setOutletEdit({ brandId: b.id, outlet: o })}
              empty={<p className="text-caption text-text-secondary">{t.admin.addOutlet}</p>}
              columns={[
                { key: 'name', label: t.admin.outlets, render: (o) => <span className="text-body-strong">{o.name}</span> },
                { key: 'address', label: t.admin.address, render: (o) => <span className="text-caption">{o.address}</span> },
                { key: 'radius', label: t.admin.radius, align: 'right', render: (o) => o.delivery_radius_m },
                { key: 'min', label: t.admin.minOrder, align: 'right', render: (o) => inr(o.min_order_value) },
                { key: 'status', label: t.common.status, render: (o) => (
                  <span className="flex gap-xs"><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                    {o.is_paused && <Badge tone="neutral">{t.board.paused}</Badge>}</span>) },
              ]} />
          </Card>
        ))}
      </div>
      {brandEdit && <BrandModal brand={brandEdit === 'new' ? null : brandEdit} onClose={() => setBrandEdit(null)}
        onSaved={() => { setBrandEdit(null); data.reload(); }} />}
      {outletEdit && <OutletModal brandId={outletEdit.brandId} outlet={outletEdit.outlet} onClose={() => setOutletEdit(null)}
        onSaved={() => { setOutletEdit(null); data.reload(); }} />}
    </div>
  );
}

function BrandModal({ brand, onClose, onSaved }: { brand: Brand | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(brand?.name ?? '');
  const [pct, setPct] = useState(String(brand?.commission_pct ?? 15));
  const [status, setStatus] = useState<Status>(brand?.status ?? 'active');
  const [busy, setBusy] = useState(false);
  const valid = name.trim().length >= 2 && Number(pct) >= 0 && Number(pct) <= 100;
  const save = async () => {
    setBusy(true);
    try {
      const row = { name: name.trim(), commission_pct: Number(pct), status };
      must(brand ? await sb().from('brands').update(row).eq('id', brand.id).select('id')
                 : await sb().from('brands').insert(row).select('id'));
      toast(t.toast.saved); onSaved();
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={brand ? brand.name : t.admin.addBrand}
      footer={<><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        <Button loading={busy} disabled={!valid} onClick={save}>{t.common.save}</Button></>}>
      <div className="flex flex-col gap-md">
        <Input label={t.common.name} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Input label={t.admin.commissionPct} type="number" min={0} max={100} step="0.5" value={pct} onChange={(e) => setPct(e.target.value)} />
        <Select label={t.common.status} value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          <option value="active">{t.common.active}</option><option value="pending">{t.admin.pending}</option>
          <option value="inactive">{t.common.inactive}</option>
        </Select>
      </div>
    </Modal>
  );
}

function OutletModal({ brandId, outlet, onClose, onSaved }: { brandId: string; outlet?: Outlet; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: outlet?.name ?? '', address: outlet?.address ?? '', phone: outlet?.phone ?? '',
    lat: outlet ? String(outlet.lat) : '', lng: outlet ? String(outlet.lng) : '',
    radius: String(outlet?.delivery_radius_m ?? 5000), min: String(outlet?.min_order_value ?? 100),
    timeout: String(outlet?.accept_timeout_s ?? 180), status: (outlet?.status ?? 'pending') as Status,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const valid = f.name.trim() && f.address.trim() && f.lat && f.lng;
  const save = async (status: Status = f.status) => {
    setBusy(true);
    try {
      await rpc('admin_save_outlet', {
        p_id: outlet?.id ?? null, p_brand: brandId, p_name: f.name, p_address: f.address, p_phone: f.phone,
        p_lat: Number(f.lat), p_lng: Number(f.lng), p_radius_m: Number(f.radius), p_min_order: Number(f.min),
        p_accept_timeout_s: Number(f.timeout), p_status: status,
      });
      toast(t.toast.saved); onSaved();
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open wide onClose={onClose} title={outlet ? outlet.name : t.admin.addOutlet}
      footer={<><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        {outlet?.status === 'pending' && <Button variant="secondary" loading={busy} disabled={!valid}
          onClick={() => void save('active')}>{t.admin.approve}</Button>}
        <Button loading={busy} disabled={!valid} onClick={() => void save()}>{t.common.save}</Button></>}>
      <div className="grid grid-cols-1 gap-md md:grid-cols-2">
        <Input label={t.common.name} value={f.name} maxLength={80} onChange={set('name')} />
        <Input label={t.outlet.phone} value={f.phone} maxLength={16} onChange={set('phone')} />
        <div className="md:col-span-2"><Input label={t.admin.address} value={f.address} maxLength={200} onChange={set('address')} /></div>
        <Input label={t.admin.lat} type="number" step="any" value={f.lat} onChange={set('lat')} placeholder="13.0850" />
        <Input label={t.admin.lng} type="number" step="any" value={f.lng} onChange={set('lng')} placeholder="80.2101" />
        <Input label={t.admin.radius} type="number" min={500} max={20000} step="100" value={f.radius} onChange={set('radius')} />
        <Input label={t.admin.minOrder} type="number" min={0} value={f.min} onChange={set('min')} />
        <Input label={t.admin.acceptTimeout} type="number" min={60} max={900} value={f.timeout} onChange={set('timeout')} />
        <Select label={t.common.status} value={f.status} onChange={(e) => setF((s) => ({ ...s, status: e.target.value as Status }))}>
          <option value="pending">{t.admin.pending}</option><option value="active">{t.common.active}</option>
          <option value="inactive">{t.common.inactive}</option>
        </Select>
      </div>
    </Modal>
  );
}
