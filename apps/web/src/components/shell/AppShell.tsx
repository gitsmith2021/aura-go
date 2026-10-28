'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentType, ReactNode, SVGProps } from 'react';
import { useSession } from '@/lib/session';
import { phone } from '@/lib/format';
import { IconPower } from '@/components/ui/icons';
import { t } from '@/i18n/en';

export type NavItem = { href: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; badge?: number };

/** Dark purple-900 sidebar (one of the four allowed dark areas) + light content. */
export function AppShell({ nav, top, children }: { nav: NavItem[]; top?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const { profile, signOut } = useSession();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-brand-purple-900 px-md py-xl text-text-on-brand">
        <div className="px-xs">
          <p className="text-overline uppercase text-brand-gold-500">{t.app.name}</p>
          <p className="text-caption text-brand-silver-300">{profile?.role === 'admin' ? t.app.admin : t.app.console}</p>
        </div>
        {top && <div className="mt-lg">{top}</div>}
        <nav className="mt-lg flex flex-1 flex-col gap-2xs" aria-label="Main">
          {nav.map(({ href, label, icon: Icon, badge }) => {
            const active = pathname === href || (href !== '/admin' && pathname.startsWith(href + '/'));
            return (
              <Link key={href} href={href}
                className={`flex h-11 items-center gap-sm rounded-md px-sm text-body-strong transition-colors ${active ? 'glass text-text-on-brand' : 'text-brand-silver-300 hover:bg-glass-fill hover:text-text-on-brand'}`}>
                <Icon />
                <span className="flex-1">{label}</span>
                {!!badge && <span className="rounded-full bg-brand-gold-500 px-xs text-label-sm text-text-primary">{badge}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="mt-lg border-t border-glass-stroke pt-md">
          <p className="truncate px-xs text-body-strong">{profile?.full_name ?? '—'}</p>
          <p className="px-xs text-caption text-brand-silver-300">{phone(profile?.phone)}</p>
          <button onClick={() => void signOut()}
            className="mt-sm flex h-9 w-full items-center gap-xs rounded-md px-xs text-label-sm text-brand-silver-300 hover:bg-glass-fill hover:text-text-on-brand">
            <IconPower width={16} height={16} /> {t.common.signOut}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-surface-canvas px-2xl py-xl">{children}</main>
    </div>
  );
}
