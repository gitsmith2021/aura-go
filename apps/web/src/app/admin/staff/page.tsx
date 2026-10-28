'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { IconPlus } from '@/components/ui/icons';
import { callFn, messageOf, must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { date, phone } from '@/lib/format';
import { t } from '@/i18n/en';

type Staff = {
  id: string; brand_id: string; outlet_id: string | null; created_at: string;
  profiles: { full_name: string | null; phone: string | null } | null;
  brands: { name: string } | null; outlets: { name: string } | null;
};
type BrandWithOutlets = { id: string; name: string; outlets: { id: string; name: string }[] };

/** Merchant staff (owners and branch managers). Accounts log in with phone OTP — no passwords. */
export default function StaffPage() {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Staff | null>(null);
  const [busy, setBusy] = useState(false);
  const data = useLoad(async () => ({
    staff: must(await sb().from('merchant_staff')
      .select('id, brand_id, outlet_id, created_at, profiles(full_name, phone), brands(name), outlets(name)')
      .order('created_at', { ascending: false })) as Staff[],
    brands: must(await sb().from('brands').select('id, name, outlets(id, name)').order('name')) as BrandWithOutlets[],
  }), []);

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try { await callFn('staff-admin', { action: 'remove', staffId: removing.id }); toast(t.toast.done); setRemoving(null); data.reload(); }
    catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };

  if (data.loading && !data.data) return <Loading label={t.common.loading} />;
  if (data.error || !data.data) return <ErrorNote>{data.error}</ErrorNote>;

  return (
    <div>
      <PageHeader title={t.admin.staff} action={<Button icon={<IconPlus />} onClick={() => setAdding(true)}>{t.admin.addStaff}</Button>} />
      <Table rows={data.data.staff} rowKey={(s) => s.id} empty={<Empty>{t.admin.addStaff}</Empty>} columns={[
        { key: 'name', label: t.common.name, render: (s) => <span className="text-body-strong">{s.profiles?.full_name ?? '—'}</span> },
        { key: 'phone', label: t.common.phone, render: (s) => phone(s.profiles?.phone) },
        { key: 'brand', label: t.admin.brand, render: (s) => s.brands?.name ?? '—' },
        { key: 'role', label: t.admin.role, render: (s) => s.outlet_id
          ? <Badge tone="info">{t.admin.oneBranch}: {s.outlets?.name}</Badge> : <Badge tone="brand">{t.admin.allBranches}</Badge> },
        { key: 'since', label: t.admin.placed, render: (s) => date(s.created_at) },
        { key: 'x', label: '', align: 'right', render: (s) => <Button size="sm" variant="ghost" onClick={() => setRemoving(s)}>{t.common.remove}</Button> },
      ]} />
      {adding && <AddStaffModal brands={data.data.brands} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); data.reload(); }} />}
      <Modal open={!!removing} onClose={() => setRemoving(null)} title={t.common.remove}
        footer={<><Button variant="ghost" onClick={() => setRemoving(null)}>{t.common.cancel}</Button>
          <Button variant="danger" loading={busy} onClick={remove}>{t.common.remove}</Button></>}>
        <p className="text-body-md">{removing?.profiles?.full_name} · {removing?.brands?.name} · {removing?.outlet_id ? removing.outlets?.name : t.admin.allBranches}</p>
      </Modal>
    </div>
  );
}

function AddStaffModal({ brands, onClose, onSaved }: { brands: BrandWithOutlets[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [brandId, setBrandId] = useState(brands[0]?.id ?? '');
  const [outletId, setOutletId] = useState<string>('');   // '' = owner (all branches)
  const [busy, setBusy] = useState(false);
  const outlets = brands.find((b) => b.id === brandId)?.outlets ?? [];
  const valid = name.trim().length >= 2 && /^[6-9]\d{9}$/.test(mobile) && brandId;

  const save = async () => {
    setBusy(true);
    try {
      await callFn('staff-admin', { action: 'add', fullName: name, phone: mobile, brandId, outletId: outletId || null });
      toast(t.toast.saved); onSaved();
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={t.admin.addStaff}
      footer={<><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        <Button loading={busy} disabled={!valid} onClick={save}>{t.common.save}</Button></>}>
      <div className="flex flex-col gap-md">
        <Input label={t.common.name} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Input label={t.auth.phoneLabel} inputMode="numeric" maxLength={10} value={mobile} help={t.auth.phoneHelp}
          onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} />
        <Select label={t.admin.brand} value={brandId} onChange={(e) => { setBrandId(e.target.value); setOutletId(''); }}>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select label={t.admin.role} value={outletId} onChange={(e) => setOutletId(e.target.value)}>
          <option value="">{t.admin.allBranches}</option>
          {outlets.map((o) => <option key={o.id} value={o.id}>{t.admin.oneBranch}: {o.name}</option>)}
        </Select>
      </div>
    </Modal>
  );
}
