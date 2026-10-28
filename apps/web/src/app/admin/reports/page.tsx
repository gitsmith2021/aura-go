'use client';
import { RiderDeliveriesReport } from '@/components/reports/RiderDeliveriesReport';
import { PageHeader } from '@/components/ui/Card';
import { t } from '@/i18n/en';

export default function AdminReportsPage() {
  return (
    <div>
      <PageHeader title={t.reports.title} />
      <RiderDeliveriesReport showBrand />
    </div>
  );
}
