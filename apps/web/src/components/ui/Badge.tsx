import type { ReactNode } from 'react';
import { t } from '@/i18n/en';

type Tone = 'info' | 'brand' | 'warning' | 'gold' | 'success' | 'error' | 'neutral';
const tones: Record<Tone, string> = {
  info: 'bg-status-info-bg text-status-info-fg',
  brand: 'bg-brand-purple-100 text-text-brand',
  warning: 'bg-status-warning-bg text-status-warning-fg',
  gold: 'bg-brand-gold-100 text-text-primary',
  success: 'bg-status-success-bg text-status-success-fg',
  error: 'bg-status-error-bg text-status-error-fg',
  neutral: 'bg-brand-silver-100 text-text-secondary',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-xs text-label-sm ${tones[tone]}`}>{children}</span>;
}

// Same colour mapping as packages/shared orderStatusColor
const orderTone: Record<string, Tone> = {
  placed: 'info', accepted: 'brand', preparing: 'warning', ready: 'gold', picked_up: 'info',
  delivered: 'success', rejected: 'error', cancelled: 'error',
};
export const OrderStatusBadge = ({ status }: { status: string }) => (
  <Badge tone={orderTone[status] ?? 'neutral'}>{t.status[status] ?? status}</Badge>
);

const riderTone: Record<string, Tone> = { draft: 'neutral', verified: 'info', active: 'success', suspended: 'error' };
export const RiderStatusBadge = ({ status }: { status: string }) => (
  <Badge tone={riderTone[status] ?? 'neutral'}>{t.riderStatus[status] ?? status}</Badge>
);

export const VegMark = ({ veg }: { veg: boolean }) => (
  <span aria-label={veg ? 'Veg' : 'Non-veg'}
    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${veg ? 'border-status-success-fg' : 'border-status-error-fg'}`}>
    <span className={`h-2 w-2 rounded-full ${veg ? 'bg-status-success-fg' : 'bg-status-error-fg'}`} />
  </span>
);
