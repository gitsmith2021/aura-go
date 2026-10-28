'use client';
import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/session';
import type { Role } from '@/lib/types';
import { Loading } from '@/components/ui/Spinner';
import { Button } from '@/components/ui/Button';
import { t } from '@/i18n/en';

/** Client-side route guard (UX only — data access is enforced by RLS on the server). */
export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { loading, session, profile, signOut } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
  }, [loading, session, router]);

  if (loading || !session) return <Loading label={t.common.loading} />;
  if (!profile || !profile.is_active || !roles.includes(profile.role)) {
    return (
      <div className="mx-auto mt-3xl max-w-[28rem] rounded-lg border border-border-default bg-surface-white p-xl text-center">
        <p className="text-body-lg text-text-primary">{t.auth.notStaff}</p>
        <Button className="mt-lg" variant="secondary" onClick={() => void signOut()}>{t.common.signOut}</Button>
      </div>
    );
  }
  return <>{children}</>;
}
