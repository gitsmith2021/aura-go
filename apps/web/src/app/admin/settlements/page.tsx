'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { rpc, useLoad } from '@/lib/api';
import { downloadText, inr, lastWeekRange, toCsv } from '@/lib/format';
import { t } from '@/i18n/en';

type Row = {
  brand_name: string; outlet_name: string; orders: number; item_total: number; delivery_fee: number; commission: number;
  platform_fee: number; tax_total: number; collected: number; restaurant_payout: number;
};
const MONEY: (keyof Row)[] = ['item_total', 'delivery_fee', 'commission', 'platform_fee', 'tax_total', 'collected', 'restaurant_payout'];

/** Weekly settlement export: what each branch is owed for delivered orders (IST dates). */
export default function SettlementsPage() {
  const [range0] = useState(lastWeekRange);
  const [from, setFrom] = useState(range0.from);
  const [to, setTo] = useState(range0.to);
  const [range, setRange] = useState(range0);
  const report = useLoad(() => rpc<Row[]>('settlement_report', { p_from: range.from, p_to: range.to }), [range.from, range.to]);
  const rows = report.data ?? [];

  const total = MONEY.reduce((acc, k) => ({ ...acc, [k]: rows.reduce((s, r) => s + Number(r[k]), 0) }), {} as Record<string, number>);
  const orders = rows.reduce((s, r) => s + Number(r.orders), 0);

  const exportCsv = () => downloadText(`settlement-${range.from}-to-${range.to}.csv`, toCsv(rows, [
    { key: 'brand_name', label: t.admin.brand }, { key: 'outlet_name', label: t.admin.branch }, { key: 'orders', label: t.admin.ordersCount },
    { key: 'item_total', label: t.admin.itemTotal }, { key: 'delivery_fee', label: t.admin.deliveryFee },
    { key: 'commission', label: t.admin.commission }, { key: 'platform_fee', label: t.admin.platformFee },
    { key: 'tax_total', label: t.admin.taxes }, { key: 'collected', label: t.admin.collected },
    { key: 'restaurant_payout', label: t.admin.payout },
  ]));

  return (
    <div>
      <PageHeader title={t.admin.settlements} />
      <Card>
        <form className="flex flex-wrap items-end gap-md" onSubmit={(e) => { e.preventDefault(); setRange({ from, to }); }}>
          <Input label={t.common.from} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <Input label={t.common.to} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          <Button type="submit" variant="secondary">{t.common.apply}</Button>
          <Button type="button" variant="ghost" disabled={!rows.length} onClick={exportCsv}>{t.common.download}</Button>
        </form>
        <p className="mt-sm text-caption text-text-secondary">{t.admin.settlementNote}</p>
      </Card>
      <div className="mt-md">
        {report.error && <ErrorNote>{report.error}</ErrorNote>}
        {report.loading && !report.data ? <Loading label={t.common.loading} /> : (
          <Table rows={rows} rowKey={(r) => r.brand_name + r.outlet_name} empty={<Empty>{t.board.empty}</Empty>} columns={[
            { key: 'outlet', label: t.admin.branch, render: (r) => <span><span className="text-body-strong">{r.brand_name}</span> · {r.outlet_name}</span> },
            { key: 'orders', label: t.admin.ordersCount, align: 'right', render: (r) => r.orders },
            { key: 'items', label: t.admin.itemTotal, align: 'right', render: (r) => inr(r.item_total) },
            { key: 'fee', label: t.admin.deliveryFee, align: 'right', render: (r) => inr(r.delivery_fee) },
            { key: 'comm', label: t.admin.commission, align: 'right', render: (r) => inr(r.commission) },
            { key: 'plat', label: t.admin.platformFee, align: 'right', render: (r) => inr(r.platform_fee) },
            { key: 'coll', label: t.admin.collected, align: 'right', render: (r) => inr(r.collected) },
            { key: 'pay', label: t.admin.payout, align: 'right', render: (r) => <span className="text-body-strong">{inr(r.restaurant_payout)}</span> },
          ]} />
        )}
        {rows.length > 0 && (
          <p className="mt-sm text-right text-body-strong text-text-primary">
            {t.admin.ordersCount}: {orders} · {t.admin.collected}: {inr(total.collected)} · {t.admin.payout}: {inr(total.restaurant_payout)} · {t.admin.commission} + {t.admin.platformFee}: {inr((total.commission ?? 0) + (total.platform_fee ?? 0))}
          </p>
        )}
      </div>
    </div>
  );
}
