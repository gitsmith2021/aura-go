'use client';
import { useEffect, useMemo, useState } from 'react';
import type { TransitionResult } from '@aurago/shared';
import { useOutlet } from '@/components/shell/OutletContext';
import { useBoard } from '@/components/merchant/useBoard';
import { OrderCard } from '@/components/merchant/OrderCard';
import { AssignRiderModal, RejectModal } from '@/components/merchant/BoardModals';
import { Button } from '@/components/ui/Button';
import { Toggle } from '@/components/ui/Toggle';
import { Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { IconBell } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { must, rpc } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { useNow } from '@/lib/useNow';
import { chime, soundReady, unlock } from '@/lib/alertSound';
import { date, mmss, secondsLeft } from '@/lib/format';
import type { BoardOrder } from '@/lib/types';
import { t } from '@/i18n/en';

const COLUMNS = [
  { key: 'new', title: t.board.columns.new, statuses: ['placed'] },
  { key: 'preparing', title: t.board.columns.preparing, statuses: ['accepted', 'preparing'] },
  { key: 'ready', title: t.board.columns.ready, statuses: ['ready'] },
  { key: 'out', title: t.board.columns.out, statuses: ['picked_up'] },
] as const;

/** M01 — Live orders board. */
export default function LiveOrdersPage() {
  const { current, loading: outletsLoading, reload: reloadOutlets } = useOutlet();
  const { orders, riders } = useBoard(current?.outlet_id);
  const toast = useToast();
  const now = useNow(1000);
  const [rejecting, setRejecting] = useState<BoardOrder | null>(null);
  const [assigning, setAssigning] = useState<BoardOrder | null>(null);
  const [mutedUntil, setMutedUntil] = useState(0);
  const [soundOn, setSoundOn] = useState(() => soundReady());
  const [pausing, setPausing] = useState(false);

  const list = useMemo(() => orders.data ?? [], [orders.data]);
  const newOrders = list.filter((o) => o.status === 'placed');
  const busyRiderIds = useMemo(() => new Set(list.filter((o) => o.rider_id && o.status !== 'placed').map((o) => o.rider_id!)), [list]);

  // Repeat the chime every 4 s while new orders wait (unless muted).
  useEffect(() => {
    if (!newOrders.length || Date.now() < mutedUntil) return;
    chime();
    const id = setInterval(() => { if (Date.now() >= mutedUntil) chime(); }, 4000);
    return () => clearInterval(id);
  }, [newOrders.length, mutedUntil, soundOn]);

  if (outletsLoading) return <Loading label={t.common.loading} />;
  if (!current) return <Empty>{t.board.noOutlets}</Empty>;

  const transition = async (orderId: string, to: 'accepted' | 'preparing' | 'ready') => {
    try {
      const res = await rpc<TransitionResult>('order_transition', { p_order: orderId, p_to: to });
      if (res.needsManualAssign) toast(t.board.noRider, 'error');
      orders.reload();
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
  };
  const reject = async (orderId: string, reason: string) => {
    try { await rpc('order_transition', { p_order: orderId, p_to: 'rejected', p_note: reason }); orders.reload(); }
    catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); throw e; }
  };
  const assign = async (orderId: string, riderId: string) => {
    await rpc('assign_rider_manually', { p_order: orderId, p_rider: riderId });
    orders.reload();
  };
  const resetOtp = async (orderId: string) => {
    try { await rpc('reset_delivery_otp_attempts', { p_order: orderId }); toast(t.board.resetOtpDone); }
    catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
  };
  const setPaused = async (paused: boolean) => {
    setPausing(true);
    try { must(await sb().from('outlets').update({ is_paused: paused }).eq('id', current.outlet_id).select('id')); reloadOutlets(); }
    catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
    finally { setPausing(false); }
  };

  const oldest = newOrders[0];

  return (
    <div>
      <PageHeader title={t.nav.liveOrders} subtitle={`${current.brand_name} · ${current.outlet_name} · ${date(new Date().toISOString())}`}
        action={<div className="flex items-center gap-md">
          {!soundOn && <Button size="sm" variant="secondary" icon={<IconBell width={16} height={16} />}
            onClick={async () => setSoundOn(await unlock())}>{t.board.enableSound}</Button>}
          <Toggle label={current.is_paused ? t.board.paused : t.board.accepting} checked={!current.is_paused}
            disabled={pausing} onChange={(on) => void setPaused(!on)} />
        </div>} />

      {oldest && (
        <div role="status" className="mb-lg flex flex-wrap items-center justify-between gap-sm rounded-lg bg-brand-purple-700 px-lg py-sm text-text-on-brand">
          <span className="flex items-center gap-xs text-body-strong">
            <IconBell /> {t.board.newOrderAlert(newOrders.length)} · #{oldest.order_no} ·{' '}
            {mmss(secondsLeft(new Date(oldest.placed_at).getTime() + current.accept_timeout_s * 1000, now))}
          </span>
          <Button size="sm" variant="onDark" onClick={() => setMutedUntil(Date.now() + 60000)}>{t.board.mute}</Button>
        </div>
      )}

      {orders.error && <div className="mb-md"><ErrorNote>{orders.error}</ErrorNote></div>}

      <div className="grid grid-cols-1 gap-md md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const colOrders = list.filter((o) => (col.statuses as readonly string[]).includes(o.status));
          return (
            <section key={col.key} className="flex min-h-[60vh] flex-col rounded-lg bg-brand-silver-100 p-sm">
              <h2 className="mb-sm flex items-center justify-between px-2xs text-overline uppercase text-text-secondary">
                {col.title} <span className="rounded-full bg-surface-white px-xs text-label-sm text-text-primary">{colOrders.length}</span>
              </h2>
              <div className="flex flex-col gap-sm">
                {colOrders.map((o) => (
                  <OrderCard key={o.id} order={o} riders={riders.data ?? []} now={now} acceptTimeoutS={current.accept_timeout_s}
                    onTransition={transition} onReject={setRejecting} onAssign={setAssigning} onResetOtp={resetOtp} />
                ))}
                {!colOrders.length && !orders.loading && <p className="px-2xs py-lg text-center text-caption text-text-secondary">{t.board.empty}</p>}
              </div>
            </section>
          );
        })}
      </div>

      <RejectModal key={rejecting?.id ?? 'none'} order={rejecting} onClose={() => setRejecting(null)} onConfirm={reject} />
      <AssignRiderModal order={assigning} riders={riders.data ?? []} busyRiderIds={busyRiderIds}
        onClose={() => setAssigning(null)} onAssign={assign} />
    </div>
  );
}
