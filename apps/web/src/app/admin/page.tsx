'use client';
import Link from 'next/link';
import { Card, ErrorNote, PageHeader, Stat } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { rpc, useLoad } from '@/lib/api';
import { inr } from '@/lib/format';
import { t } from '@/i18n/en';

type Overview = {
  ordersToday: number; deliveredToday: number; gmvToday: number; activeOrders: number; unassigned: number;
  refundsFailed: number; refundsPending: number; ridersOnline: number; outletsPending: number;
};

export default function AdminOverviewPage() {
  const o = useLoad(() => rpc<Overview>('admin_overview'), []);
  if (o.loading && !o.data) return <Loading label={t.common.loading} />;
  if (o.error || !o.data) return <ErrorNote>{o.error}</ErrorNote>;
  const d = o.data;

  return (
    <div>
      <PageHeader title={t.admin.overview} />
      <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
        <Stat label={t.admin.ordersToday} value={d.ordersToday} />
        <Stat label={t.admin.deliveredToday} value={d.deliveredToday} />
        <Stat label={t.admin.gmvToday} value={inr(d.gmvToday)} />
        <Stat label={t.admin.activeOrders} value={d.activeOrders} />
        <Stat label={t.admin.unassigned} value={d.unassigned} tone={d.unassigned ? 'warn' : undefined} />
        <Stat label={t.admin.ridersOnline} value={d.ridersOnline} />
        <Stat label={t.admin.refundsPending} value={d.refundsPending} />
        <Stat label={t.admin.refundsFailed} value={d.refundsFailed} tone={d.refundsFailed ? 'error' : undefined} />
      </div>
      {(d.refundsFailed > 0 || d.outletsPending > 0 || d.unassigned > 0) && (
        <div className="mt-lg">
          <Card>
            <ul className="flex flex-col gap-xs text-body-md">
              {d.unassigned > 0 && <li><Link className="text-text-brand underline" href="/admin/orders">{t.admin.unassigned}: {d.unassigned}</Link></li>}
              {d.refundsFailed > 0 && <li><Link className="text-text-brand underline" href="/admin/refunds">{t.admin.refundsFailed}: {d.refundsFailed}</Link></li>}
              {d.outletsPending > 0 && <li><Link className="text-text-brand underline" href="/admin/restaurants">{t.admin.outletsPending}: {d.outletsPending}</Link></li>}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
