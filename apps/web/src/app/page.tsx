'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isAdminRole, isMerchant, useSession } from '@/lib/session';
import { Loading } from '@/components/ui/Spinner';
import { t } from '@/i18n/en';

/** Sends each role to its home screen. */
export default function Home() {
  const { loading, session, profile } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace('/login');
    else if (isAdminRole(profile)) router.replace('/admin');
    else if (isMerchant(profile)) router.replace('/merchant/orders');
    else router.replace('/login');
  }, [loading, session, profile, router]);

  return <Loading label={t.common.loading} />;
}
