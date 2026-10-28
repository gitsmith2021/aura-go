'use client';
import { useState, type FormEvent } from 'react';
import { useOutlet } from '@/components/shell/OutletContext';
import { Button } from '@/components/ui/Button';
import { Card, Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Checkbox, Input } from '@/components/ui/Field';
import { Loading } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { messageOf, must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { t } from '@/i18n/en';

type Day = { weekday: number; open: boolean; opens: string; closes: string };
type OutletRow = { id: string; phone: string | null; min_order_value: number };

const hhmm = (v: string) => v.slice(0, 5);

/** Branch settings: weekly hours, minimum order, phone. (Location, radius, approval: admin.) */
export default function OutletSettingsPage() {
  const { current, loading } = useOutlet();
  if (loading) return <Loading label={t.common.loading} />;
  if (!current) return <Empty>{t.board.noOutlets}</Empty>;
  return <OutletSettings key={current.outlet_id} outletId={current.outlet_id} title={`${current.brand_name} · ${current.outlet_name}`} />;
}

function OutletSettings({ outletId, title }: { outletId: string; title: string }) {
  const data = useLoad(async () => {
    const outlet = must(await sb().from('outlets').select('id, phone, min_order_value').eq('id', outletId).single()) as OutletRow;
    const hours = must(await sb().from('outlet_hours').select('weekday, opens_at, closes_at').eq('outlet_id', outletId)) as
      { weekday: number; opens_at: string; closes_at: string }[];
    const days: Day[] = t.outlet.days.map((_, weekday) => {
      const h = hours.find((x) => x.weekday === weekday);
      return { weekday, open: !!h, opens: h ? hhmm(h.opens_at) : '09:00', closes: h ? hhmm(h.closes_at) : '22:00' };
    });
    return { outlet, days };
  }, [outletId]);

  if (data.loading && !data.data) return <Loading label={t.common.loading} />;
  if (data.error || !data.data) return <ErrorNote>{data.error}</ErrorNote>;
  return <Form title={title} outletId={outletId} initial={data.data} onSaved={data.reload} />;
}

function Form({ title, outletId, initial, onSaved }: {
  title: string; outletId: string; initial: { outlet: OutletRow; days: Day[] }; onSaved: () => void;
}) {
  const toast = useToast();
  const [days, setDays] = useState(initial.days);
  const [phone, setPhone] = useState(initial.outlet.phone ?? '');
  const [minOrder, setMinOrder] = useState(String(initial.outlet.min_order_value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setDay = (i: number, patch: Partial<Day>) => setDays((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const bad = days.find((d) => d.open && d.closes <= d.opens);
    if (bad) return setError(`${t.outlet.days[bad.weekday]}: ${t.outlet.closes} > ${t.outlet.opens}`);
    const min = Number(minOrder);
    if (!Number.isFinite(min) || min < 0) return setError(t.outlet.minOrder);
    setBusy(true);
    try {
      must(await sb().from('outlets').update({ phone: phone.trim() || null, min_order_value: min }).eq('id', outletId).select('id'));
      must(await sb().from('outlet_hours').delete().eq('outlet_id', outletId).select('outlet_id'));
      const rows = days.filter((d) => d.open).map((d) => ({ outlet_id: outletId, weekday: d.weekday, opens_at: d.opens, closes_at: d.closes }));
      if (rows.length) must(await sb().from('outlet_hours').insert(rows).select('outlet_id'));
      toast(t.outlet.saved);
      onSaved();
    } catch (err) { setError(messageOf(err)); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className="max-w-[48rem]">
      <PageHeader title={t.outlet.title} subtitle={title}
        action={<Button type="submit" loading={busy}>{busy ? t.common.saving : t.common.save}</Button>} />
      {error && <div className="mb-md"><ErrorNote>{error}</ErrorNote></div>}
      <Card title={t.outlet.hours}>
        <div className="flex flex-col gap-sm">
          {days.map((d, i) => (
            <div key={d.weekday} className="grid grid-cols-[140px_120px_1fr_1fr] items-center gap-md">
              <span className="text-body-strong text-text-primary">{t.outlet.days[d.weekday]}</span>
              <Checkbox label={d.open ? t.outlet.opens : t.outlet.closed} checked={d.open} onChange={(v) => setDay(i, { open: v })} />
              <Input aria-label={`${t.outlet.days[d.weekday]} ${t.outlet.opens}`} type="time" value={d.opens} disabled={!d.open}
                onChange={(e) => setDay(i, { opens: e.target.value })} />
              <Input aria-label={`${t.outlet.days[d.weekday]} ${t.outlet.closes}`} type="time" value={d.closes} disabled={!d.open}
                onChange={(e) => setDay(i, { closes: e.target.value })} />
            </div>
          ))}
        </div>
      </Card>
      <div className="mt-md">
        <Card>
          <div className="grid grid-cols-1 gap-md md:grid-cols-2">
            <Input label={t.outlet.minOrder} type="number" min={0} step="1" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
            <Input label={t.outlet.phone} inputMode="tel" maxLength={16} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </Card>
      </div>
    </form>
  );
}
