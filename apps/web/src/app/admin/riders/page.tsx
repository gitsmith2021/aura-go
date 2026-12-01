'use client';
import { RiderList } from '@/components/merchant/RiderList';
import { PageHeader } from '@/components/ui/Card';
import { t } from '@/i18n/en';

/** All riders across restaurants. Admin can verify, activate, suspend or deactivate any rider. */
export default function AdminRidersPage() {
  return (
    <div>
      <PageHeader title={t.riders.title} />
      <RiderList canEdit={() => true} isAdmin showBrand />
    </div>
  );
}
