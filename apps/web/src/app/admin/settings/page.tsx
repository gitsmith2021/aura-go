'use client';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { Loading } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { t } from '@/i18n/en';

type Values = { baseKm: string; baseFee: string; perKm: string; platformFee: string; gstPct: string; ackTimeout: string };

/** Platform fees used by server pricing. Changes apply to new checkouts immediately. */
export default function SettingsPage() {
  const data = useLoad(async () => {
    const rows = must(await sb().from('platform_settings').select('key, value')) as { key: string; value: Record<string, number> }[];
    const v = (key: string, field: string) => String(rows.find((r) => r.key === key)?.value?.[field] ?? '');
    return {
      baseKm: v('delivery_fee', 'base_km'), baseFee: v('delivery_fee', 'base_fee'), perKm: v('delivery_fee', 'per_km'),
      platformFee: v('platform_fee', 'amount'), gstPct: v('tax', 'food_gst_pct'), ackTimeout: v('assignment', 'ack_timeout_s'),
    } satisfies Values;
  }, []);
  if (data.loading && !data.data) return <Loading label={t.common.loading} />;
  if (data.error || !data.data) return <ErrorNote>{data.error}</ErrorNote>;
  return <SettingsForm initial={data.data} onSaved={data.reload} />;
}

function SettingsForm({ initial, onSaved }: { initial: Values; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Values) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await rpc('admin_update_settings', {
        p_base_km: Number(v.baseKm), p_base_fee: Number(v.baseFee), p_per_km: Number(v.perKm),
        p_platform_fee: Number(v.platformFee), p_gst_pct: Number(v.gstPct), p_ack_timeout_s: Number(v.ackTimeout),
      });
      toast(t.toast.saved); onSaved();
    } catch (err) { toast(messageOf(err), 'error'); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="max-w-[42rem]">
      <PageHeader title={t.admin.settings} action={<Button type="submit" loading={busy}>{t.common.save}</Button>} />
      <Card title={t.admin.deliveryFee}>
        <div className="grid grid-cols-1 gap-md md:grid-cols-3">
          <Input label={t.admin.baseKm} type="number" min={0} step="0.5" value={v.baseKm} onChange={set('baseKm')} />
          <Input label={t.admin.baseFee} type="number" min={0} step="1" value={v.baseFee} onChange={set('baseFee')} />
          <Input label={t.admin.perKm} type="number" min={0} step="1" value={v.perKm} onChange={set('perKm')} />
        </div>
      </Card>
      <div className="mt-md">
        <Card>
          <div className="grid grid-cols-1 gap-md md:grid-cols-3">
            <Input label={t.admin.platformFeeAmt} type="number" min={0} step="1" value={v.platformFee} onChange={set('platformFee')} />
            <Input label={t.admin.gstPct} type="number" min={0} max={28} step="0.5" value={v.gstPct} onChange={set('gstPct')} />
            <Input label={t.admin.ackTimeout} type="number" min={30} max={300} step="5" value={v.ackTimeout} onChange={set('ackTimeout')} />
          </div>
        </Card>
      </div>
    </form>
  );
}
