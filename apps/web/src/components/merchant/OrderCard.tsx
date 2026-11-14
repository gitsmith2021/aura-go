'use client';
import { useState } from 'react';
import type { BoardOrder, Rider } from '@/lib/types';
import { inr, mmss, phone, secondsLeft, time } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { OrderStatusBadge } from '@/components/ui/Badge';
import { IconAlert, IconPhone } from '@/components/ui/icons';
import { t } from '@/i18n/en';

type Props = {
  order: BoardOrder;
  riders: Rider[];
  now: number;
  acceptTimeoutS: number;
  onTransition: (orderId: string, to: 'accepted' | 'preparing' | 'ready') => Promise<void>;
  onReject: (order: BoardOrder) => void;
  onAssign: (order: BoardOrder) => void;
  onResetOtp: (orderId: string) => Promise<void>;
};

/** Order card on the live board (Figma: Order card — New / Preparing / Ready / Out for delivery). */
export function OrderCard({ order, riders, now, acceptTimeoutS, onTransition, onReject, onAssign, onResetOtp }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const rider = riders.find((r) => r.id === order.rider_id);
  const pending = order.delivery_assignments.find((a) => a.status === 'pending_ack' && a.rider_id === order.rider_id);
  const acked = order.delivery_assignments.some((a) => a.status === 'acknowledged' && a.rider_id === order.rider_id);
  const items = order.order_items.reduce((n, i) => n + i.quantity, 0);
  const needsRider = ['accepted', 'preparing', 'ready'].includes(order.status) && !order.rider_id;
  const acceptLeft = secondsLeft(new Date(order.placed_at).getTime() + acceptTimeoutS * 1000, now);

  const act = async (to: 'accepted' | 'preparing' | 'ready') => {
    setBusy(to);
    try { await onTransition(order.id, to); } finally { setBusy(null); }
  };

  return (
    <article className={`rounded-lg border bg-surface-white p-md ${needsRider ? 'border-status-error-fg' : order.status === 'placed' ? 'border-brand-purple-500' : 'border-border-default'}`}>
      <header className="flex items-start justify-between gap-xs">
        <div>
          <p className="text-h3 text-text-primary">#{order.order_no}</p>
          <p className="text-caption text-text-secondary">{time(order.placed_at)} · {t.board.items(items)} · {inr(order.item_total)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </header>

      <ul className="mt-sm space-y-2xs text-body-md text-text-primary">
        {order.order_items.map((i, idx) => (
          <li key={idx}>
            <span className="font-semibold">{i.quantity} ×</span> {i.name}
            {i.variant_name && <span className="text-text-secondary"> · {i.variant_name}</span>}
            {i.addons?.length > 0 && <span className="text-text-secondary"> + {i.addons.map((a) => a.name).join(', ')}</span>}
          </li>
        ))}
      </ul>
      {order.notes && <p className="mt-xs rounded-md bg-status-warning-bg px-xs py-2xs text-caption text-status-warning-fg">{t.board.note}: {order.notes}</p>}

      <p className="mt-sm text-caption text-text-secondary">
        {order.address_snapshot.line1}{order.address_snapshot.landmark ? ` · ${order.address_snapshot.landmark}` : ''}
      </p>
      <a href={`tel:+${order.customer_phone}`} className="mt-2xs inline-flex items-center gap-2xs text-label-sm text-text-brand">
        <IconPhone width={14} height={14} /> {phone(order.customer_phone)}
      </a>

      {/* Rider state */}
      {needsRider && (
        <div className="mt-sm flex items-center justify-between gap-xs rounded-md bg-status-error-bg px-sm py-xs">
          <span className="flex items-center gap-2xs text-label-sm text-status-error-fg"><IconAlert width={16} height={16} />{t.board.noRider}</span>
          <Button size="sm" onClick={() => onAssign(order)}>{t.board.assign}</Button>
        </div>
      )}
      {rider && order.status !== 'placed' && (
        <div className="mt-sm flex items-center justify-between gap-xs rounded-md bg-surface-canvas px-sm py-xs">
          <div>
            <p className="text-body-strong text-text-primary">{rider.full_name}</p>
            <p className="text-caption text-text-secondary">
              {order.status === 'picked_up' ? `${t.board.pickedUp} ${time(order.picked_up_at)}`
                : pending ? t.board.waitingAck(secondsLeft(pending.ack_deadline, now))
                : acked ? t.board.acknowledged : ''}
            </p>
          </div>
          {order.status !== 'picked_up'
            ? <Button size="sm" variant="ghost" onClick={() => onAssign(order)}>{t.board.reassign}</Button>
            : <Button size="sm" variant="ghost" loading={busy === 'otp'}
                onClick={async () => { setBusy('otp'); try { await onResetOtp(order.id); } finally { setBusy(null); } }}>{t.board.resetOtp}</Button>}
        </div>
      )}

      {/* Actions */}
      {order.status === 'placed' && (
        <>
          <p className={`mt-sm text-label-sm ${acceptLeft < 60 ? 'text-status-error-fg' : 'text-text-secondary'}`}>{t.board.acceptIn(mmss(acceptLeft))}</p>
          <div className="mt-xs grid grid-cols-2 gap-xs">
            <Button variant="danger" size="sm" onClick={() => onReject(order)}>{t.board.reject}</Button>
            <Button size="sm" loading={busy === 'accepted'} onClick={() => void act('accepted')}>{t.board.accept}</Button>
          </div>
        </>
      )}
      {order.status === 'accepted' && (
        <Button className="mt-sm w-full" size="sm" variant="secondary" loading={busy === 'preparing'} onClick={() => void act('preparing')}>{t.board.startPreparing}</Button>
      )}
      {order.status === 'preparing' && (
        <Button className="mt-sm w-full" size="sm" loading={busy === 'ready'} onClick={() => void act('ready')}>{t.board.markReady}</Button>
      )}
    </article>
  );
}
