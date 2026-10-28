'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, ErrorNote } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { RiderStatusBadge } from '@/components/ui/Badge';
import { rpc, useLoad } from '@/lib/api';
import { dateTime, downloadText, istDate, toCsv } from '@/lib/format';
import { t } from '@/i18n/en';

type Row = { rider_id: string; rider_name: string; brand_name: string; status: string; deliveries: number; last_delivery: string | null };

/** Deliveries per rider for a date range (merchant: own brand, admin: all — enforced by the RPC). */
export function RiderDeliveriesReport({ showBrand }: { showBrand?: boolean }) {
  const [from, setFrom] = useState(istDate(-6));
  const [to, setTo] = useState(istDate());
  const [range, setRange] = useState({ from, to });
  const report = useLoad(() => rpc<Row[]>('rider_delivery_report', { p_from: range.from, p_to: range.to }), [range.from, range.to]);

  const rows = report.data ?? [];
  const exportCsv = () => downloadText(`deliveries-${range.from}-to-${range.to}.csv`, toCsv(rows, [
    { key: 'rider_name', label: t.reports.rider }, { key: 'brand_name', label: t.reports.brand },
    { key: 'status', label: t.common.status }, { key: 'deliveries', label: t.reports.deliveries },
    { key: 'last_delivery', label: t.reports.last },
  ]));

  return (
    <div className="flex flex-col gap-md">
      <Card>
        <form className="flex flex-wrap items-end gap-md" onSubmit={(e) => { e.preventDefault(); setRange({ from, to }); }}>
          <Input label={t.common.from} type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          <Input label={t.common.to} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          <Button type="submit" variant="secondary">{t.common.apply}</Button>
          <Button type="button" variant="ghost" disabled={!rows.length} onClick={exportCsv}>{t.common.download}</Button>
        </form>
        <p className="mt-sm text-caption text-text-secondary">{t.reports.note}</p>
      </Card>
      {report.error && <ErrorNote>{report.error}</ErrorNote>}
      {report.loading && !report.data ? <Loading label={t.common.loading} /> : (
        <Table rows={rows} rowKey={(r) => r.rider_id} empty={<Empty>{t.riders.empty}</Empty>} columns={[
          { key: 'name', label: t.reports.rider, render: (r) => <span className="text-body-strong">{r.rider_name}</span> },
          ...(showBrand ? [{ key: 'brand', label: t.reports.brand, render: (r: Row) => r.brand_name }] : []),
          { key: 'status', label: t.common.status, render: (r) => <RiderStatusBadge status={r.status} /> },
          { key: 'deliveries', label: t.reports.deliveries, align: 'right', render: (r) => r.deliveries },
          { key: 'last', label: t.reports.last, render: (r) => dateTime(r.last_delivery) },
        ]} />
      )}
    </div>
  );
}
