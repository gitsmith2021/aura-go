'use client';
import type { ReactNode } from 'react';
import { RoleGate } from '@/components/shell/RoleGate';
import { AppShell, type NavItem } from '@/components/shell/AppShell';
import { OutletProvider } from '@/components/shell/OutletContext';
import { BranchSelector } from '@/components/shell/BranchSelector';
import { IconBike, IconChart, IconMenu, IconOrders, IconStore } from '@/components/ui/icons';
import { t } from '@/i18n/en';

const nav: NavItem[] = [
  { href: '/merchant/orders', label: t.nav.liveOrders, icon: IconOrders },
  { href: '/merchant/riders', label: t.nav.riders, icon: IconBike },
  { href: '/merchant/menu', label: t.nav.menu, icon: IconMenu },
  { href: '/merchant/outlet', label: t.nav.outlet, icon: IconStore },
  { href: '/merchant/reports', label: t.nav.reports, icon: IconChart },
];

export default function MerchantLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate roles={['merchant_owner', 'merchant_manager']}>
      <OutletProvider>
        <AppShell nav={nav} top={<BranchSelector />}>{children}</AppShell>
      </OutletProvider>
    </RoleGate>
  );
}
