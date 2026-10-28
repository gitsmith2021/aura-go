'use client';
import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { useOutlet } from '@/components/shell/OutletContext';
import { RiderPanel } from '@/components/merchant/RiderPanel';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { Badge } from '@/components/ui/Badge';
import { Card, Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { callFn } from '@/lib/api';
import type { Rider } from '@/lib/types';
import { t } from '@/i18n/en';

/** M02 — Add rider: details + branch mapping → draft; then documents, verification, activate. */
export default function NewRiderPage() {
  const { outlets, loading } = useOutlet();
  const toast = useToast();
  const ownedBrands = useMemo(() => {
    const m = new Map<string, string>();
    outlets.filter((o) => o.is_owner).forEach((o) => m.set(o.brand_id, o.brand_name));
    return [...m.entries()].map(([id, name]) => ({ id, name }));
  }, [outlets]);

  const [brandId, setBrandId] = useState<string>('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [mapped, setMapped] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Rider | null>(null);

  if (loading) return <Loading label={t.common.loading} />;
  if (!ownedBrands.length) return <Empty>{t.riders.ownerOnly}</Empty>;

  const brand = brandId || ownedBrands[0]!.id;
  const brandOutlets = outlets.filter((o) => o.brand_id === brand);
  const valid = name.trim().length >= 2 && /^[6-9]\d{9}$/.test(mobile) && mapped.length > 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    try {
      const res = await callFn<{ rider: Rider }>('rider-admin', {
        action: 'create', fullName: name.trim(), phone: mobile, vehicleNumber: vehicle.trim() || undefined, outletIds: mapped,
      });
      setCreated(res.rider);
      toast(t.riders.created);
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    finally { setSaving(false); }
  };

  return (
    <div className="max-w-[56rem]">
      <p className="mb-xs text-caption text-text-secondary"><Link href="/merchant/riders" className="text-text-brand">{t.riders.title}</Link> / {t.riders.addTitle}</p>
      <PageHeader title={created ? created.full_name : t.riders.addTitle} action={<Badge>{t.riderStatus.draft}</Badge>} />

      {created ? (
        <RiderPanel riderId={created.id} canEdit />
      ) : (
        <form onSubmit={submit}>
          <Card title={t.riders.details}>
            <div className="grid grid-cols-1 gap-md md:grid-cols-2">
              {ownedBrands.length > 1 && (
                <Select label={t.admin.brand} name="brand" value={brand} onChange={(e) => { setBrandId(e.target.value); setMapped([]); }}>
                  {ownedBrands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              )}
              <Input label={t.common.name} name="name" value={name} onChange={(e) => setName(e.target.value)} required />
              <Input label={t.riders.loginPhone} name="mobile" inputMode="numeric" placeholder="98765 43210" value={mobile} maxLength={10}
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} required />
              <Input label={t.riders.vehicle} name="vehicle" placeholder="TN 01 AB 1234" value={vehicle} maxLength={20}
                onChange={(e) => setVehicle(e.target.value.toUpperCase())} />
            </div>
            <fieldset className="mt-md">
              <legend className="text-label-sm text-text-primary">{t.riders.branches}</legend>
              <p className="mb-xs text-caption text-text-secondary">{t.riders.branchesHelp}</p>
              <div className="flex flex-wrap gap-md">
                {brandOutlets.map((o) => (
                  <Checkbox key={o.outlet_id} label={o.outlet_name} checked={mapped.includes(o.outlet_id)}
                    onChange={(v) => setMapped((m) => (v ? [...m, o.outlet_id] : m.filter((x) => x !== o.outlet_id)))} />
                ))}
              </div>
            </fieldset>
          </Card>
          {error && <div className="mt-md"><ErrorNote>{error}</ErrorNote></div>}
          <div className="mt-lg flex items-center justify-end gap-sm">
            <Link href="/merchant/riders" className="inline-flex h-11 items-center px-md text-label-btn text-text-brand">{t.common.cancel}</Link>
            <Button type="submit" loading={saving} disabled={!valid}>{t.riders.saveDraft}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
