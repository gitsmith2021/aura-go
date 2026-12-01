'use client';
import type { ReactNode } from 'react';
import { RoleGate } from '@/components/shell/RoleGate';
import { AppShell, type NavItem } from '@/components/shell/AppShell';
import { IconBike, IconCash, IconChart, IconHome, IconImage, IconOrders, IconRefund, IconSettings, IconStore, IconUsers } from '@/components/ui/icons';
import { t } from '@/i18n/en';

const nav: NavItem[] = [
  { href: '/admin', label: t.nav.overview, icon: IconHome },
  { href: '/admin/orders', label: t.nav.orders, icon: IconOrders },
  { href: '/admin/restaurants', label: t.nav.restaurants, icon: IconStore },
  { href: '/admin/staff', label: t.nav.staff, icon: IconUsers },
  { href: '/admin/riders', label: t.nav.riders, icon: IconBike },
  { href: '/admin/refunds', label: t.nav.refunds, icon: IconRefund },
  { href: '/admin/settlements', label: t.nav.settlements, icon: IconCash },
  { href: '/admin/reports', label: t.nav.reports, icon: IconChart },
  { href: '/admin/banners', label: t.nav.banners, icon: IconImage },
  { href: '/admin/settings', label: t.nav.settings, icon: IconSettings },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGate roles={['admin']}>
      <AppShell nav={nav}>{children}</AppShell>
    </RoleGate>
  );
}
