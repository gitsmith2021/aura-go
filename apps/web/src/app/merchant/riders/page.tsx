'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useOutlet } from '@/components/shell/OutletContext';
import { RiderList } from '@/components/merchant/RiderList';
import { PageHeader } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { IconPlus } from '@/components/ui/icons';
import { t } from '@/i18n/en';

export default function RidersPage() {
  const { outlets, loading } = useOutlet();
  const brandIds = useMemo(() => [...new Set(outlets.map((o) => o.brand_id))], [outlets]);
  const ownerBrands = useMemo(() => new Set(outlets.filter((o) => o.is_owner).map((o) => o.brand_id)), [outlets]);

  if (loading) return <Loading label={t.common.loading} />;
  return (
    <div>
      <PageHeader title={t.riders.title}
        action={ownerBrands.size > 0 && (
          <Link href="/merchant/riders/new" className="inline-flex h-11 items-center gap-xs rounded-md bg-brand-purple-700 px-md text-label-btn text-text-on-brand hover:bg-brand-purple-900">
            <IconPlus /> {t.riders.add}
          </Link>
        )} />
      <RiderList brandIds={brandIds} canEdit={(r) => ownerBrands.has(r.brand_id)} />
    </div>
  );
}
