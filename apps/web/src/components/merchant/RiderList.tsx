'use client';
import { useState } from 'react';
import { must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { dateTime, phone } from '@/lib/format';
import type { Rider } from '@/lib/types';
import { Table } from '@/components/ui/Table';
import { Badge, RiderStatusBadge } from '@/components/ui/Badge';
import { Empty, ErrorNote } from '@/components/ui/Card';
import { Drawer } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { RiderPanel } from './RiderPanel';
import { t } from '@/i18n/en';

type Row = Rider & { brands?: { name: string } | null };

/** Rider table + detail drawer. `brandIds` limits the list (merchant); omit for all (admin, RLS allows). */
export function RiderList({ brandIds, canEdit, isAdmin, showBrand }: {
  brandIds?: string[]; canEdit: (r: Rider) => boolean; isAdmin?: boolean; showBrand?: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const riders = useLoad(async () => {
    let q = sb().from('riders')
      .select('id, brand_id, full_name, phone, vehicle_number, status, bg_verified_at, bg_notes, is_online, last_seen_at, created_at, brands(name)')
      .order('created_at', { ascending: false });
    if (brandIds) q = q.in('brand_id', brandIds);
    return must(await q) as Row[];
  }, [brandIds?.join()]);

  if (riders.loading && !riders.data) return <Loading label={t.common.loading} />;
  if (riders.error) return <ErrorNote>{riders.error}</ErrorNote>;
  const selected = riders.data?.find((r) => r.id === open);

  return (
    <>
      <Table rows={riders.data ?? []} rowKey={(r) => r.id} onRow={(r) => setOpen(r.id)} empty={<Empty>{t.riders.empty}</Empty>}
        columns={[
          { key: 'name', label: t.common.name, render: (r) => <span className="text-body-strong">{r.full_name}</span> },
          ...(showBrand ? [{ key: 'brand', label: t.admin.brand, render: (r: Row) => r.brands?.name ?? '—' }] : []),
          { key: 'phone', label: t.common.phone, render: (r) => phone(r.phone) },
          { key: 'vehicle', label: t.riders.vehicle, render: (r) => r.vehicle_number ?? '—' },
          { key: 'status', label: t.common.status, render: (r) => <RiderStatusBadge status={r.status} /> },
          { key: 'online', label: t.riders.online, render: (r) => r.status === 'active'
            ? <Badge tone={r.is_online ? 'success' : 'neutral'}>{r.is_online ? t.board.online : t.board.offline}</Badge> : '—' },
          { key: 'seen', label: t.riders.lastSeen, render: (r) => dateTime(r.last_seen_at) },
        ]} />
      <Drawer open={!!selected} onClose={() => setOpen(null)} title={selected?.full_name ?? ''}>
        {selected && <RiderPanel riderId={selected.id} canEdit={canEdit(selected)} isAdmin={isAdmin} onChanged={riders.reload} />}
      </Drawer>
    </>
  );
}
