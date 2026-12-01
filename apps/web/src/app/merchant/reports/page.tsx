'use client';
import { RiderDeliveriesReport } from '@/components/reports/RiderDeliveriesReport';
import { PageHeader } from '@/components/ui/Card';
import { t } from '@/i18n/en';

export default function MerchantReportsPage() {
  return (
    <div>
      <PageHeader title={t.reports.title} />
      <RiderDeliveriesReport />
    </div>
  );
}
