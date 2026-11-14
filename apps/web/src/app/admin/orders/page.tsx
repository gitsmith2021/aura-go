'use client';
import { useState } from 'react';
import { Badge, OrderStatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/Field';
import { Drawer, Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { dateTime, inr, istDate, phone } from '@/lib/format';
import type { Address } from '@/lib/types';
import { t } from '@/i18n/en';

type Row = {
  id: string; order_no: number; status: string; placed_at: string; grand_total: number; customer_phone: string;
  rider_id: string | null; outlets: { name: string } | null;
};
const ACTIVE = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'];
const FILTERS = ['active', 'all', 'placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'rejected', 'cancelled'];

/** All orders across restaurants, with a detail drawer and admin cancellation. */
export default function AdminOrdersPage() {
  const [filter, setFilter] = useState('active');
  const [day, setDay] = useState(istDate());
  const [open, setOpen] = useState<string | null>(null);

  const orders = useLoad(async () => {
    let q = sb().from('orders')
      .select('id, order_no, status, placed_at, grand_total, customer_phone, rider_id, outlets(name)')
      .order('placed_at', { ascending: false }).limit(200);
    if (filter === 'active') q = q.in('status', ACTIVE);
    else {
      if (filter !== 'all') q = q.eq('status', filter);
      q = q.gte('placed_at', `${day}T00:00:00+05:30`).lt('placed_at', `${day}T23:59:59.999+05:30`);
    }
    return must(await q) as Row[];
  }, [filter, day]);

  return (
    <div>
      <PageHeader title={t.admin.orders} action={<Button variant="secondary" size="sm" onClick={orders.reload}>{t.common.retry}</Button>} />
      <div className="mb-md flex flex-wrap items-end gap-md">
        <Select label={t.common.status} value={filter} onChange={(e) => setFilter(e.target.value)}>
          {FILTERS.map((f) => <option key={f} value={f}>{f === 'active' ? t.admin.activeOrders : f === 'all' ? t.common.all : t.status[f]}</option>)}
        </Select>
        {filter !== 'active' && <Input label={t.admin.placed} type="date" value={day} onChange={(e) => setDay(e.target.value)} />}
      </div>
      {orders.error && <ErrorNote>{orders.error}</ErrorNote>}
      {orders.loading && !orders.data ? <Loading label={t.common.loading} /> : (
        <Table rows={orders.data ?? []} rowKey={(r) => r.id} onRow={(r) => setOpen(r.id)} empty={<Empty>{t.board.empty}</Empty>}
          columns={[
            { key: 'no', label: t.admin.order, render: (r) => <span className="text-body-strong">#{r.order_no}</span> },
            { key: 'branch', label: t.admin.branch, render: (r) => r.outlets?.name ?? '—' },
            { key: 'customer', label: t.admin.customer, render: (r) => phone(r.customer_phone) },
            { key: 'status', label: t.common.status, render: (r) => (
              <span className="flex items-center gap-xs"><OrderStatusBadge status={r.status} />
                {['accepted', 'preparing', 'ready'].includes(r.status) && !r.rider_id && <Badge tone="warning">{t.admin.unassigned}</Badge>}
              </span>) },
            { key: 'placed', label: t.admin.placed, render: (r) => dateTime(r.placed_at) },
            { key: 'total', label: t.admin.total, align: 'right', render: (r) => inr(r.grand_total) },
          ]} />
      )}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={t.admin.order}>
        {open && <OrderDetail orderId={open} onChanged={orders.reload} />}
      </Drawer>
    </div>
  );
}

type Detail = {
  id: string; order_no: number; status: string; placed_at: string; item_total: number; delivery_fee: number; platform_fee: number;
  tax_total: number; grand_total: number; commission_amount: number; notes: string | null; cancel_reason: string | null;
  customer_phone: string; address_snapshot: Address;
  outlets: { name: string; brands: { name: string } | null } | null;
  riders: { full_name: string; phone: string } | null;
  order_items: { id: string; name: string; variant_name: string | null; quantity: number; line_total: number; addons: { name: string }[] }[];
  order_status_events: { id: number; from_status: string | null; to_status: string; note: string | null; created_at: string }[];
  payments: { id: string; razorpay_payment_id: string | null; amount: number; status: string;
    refunds: { id: string; amount: number; status: string; reason: string | null; created_at: string }[] }[];
};

function OrderDetail({ orderId, onChanged }: { orderId: string; onChanged: () => void }) {
  const [cancelling, setCancelling] = useState(false);
  const [resetting, setResetting] = useState(false);
  const toast = useToast();
  const d = useLoad(async () => must(await sb().from('orders').select(`
      id, order_no, status, placed_at, item_total, delivery_fee, platform_fee, tax_total, grand_total, commission_amount,
      notes, cancel_reason, customer_phone, address_snapshot,
      outlets(name, brands(name)), riders(full_name, phone),
      order_items(id, name, variant_name, quantity, line_total, addons),
      order_status_events(id, from_status, to_status, note, created_at),
      payments(id, razorpay_payment_id, amount, status, refunds(id, amount, status, reason, created_at))`)
    .eq('id', orderId).single()) as Detail, [orderId]);

  if (d.loading && !d.data) return <Loading label={t.common.loading} />;
  if (d.error || !d.data) return <ErrorNote>{d.error}</ErrorNote>;
  const o = d.data;
  const a = o.address_snapshot;
  const canCancel = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'].includes(o.status);
  const events = [...o.order_status_events].sort((x, y) => x.created_at.localeCompare(y.created_at));

  return (
    <div className="flex flex-col gap-md">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-h2 text-text-primary">#{o.order_no}</p>
          <p className="text-caption text-text-secondary">{o.outlets?.brands?.name} · {o.outlets?.name} · {dateTime(o.placed_at)}</p>
        </div>
        <OrderStatusBadge status={o.status} />
      </div>

      <Card title={t.admin.customer}>
        <p className="text-body-md">{phone(o.customer_phone)}</p>
        <p className="text-caption text-text-secondary">{[a.line1, a.line2, a.landmark, a.city, a.pincode].filter(Boolean).join(', ')}</p>
        {o.notes && <p className="mt-xs text-caption text-text-secondary">{t.board.note}: {o.notes}</p>}
        {o.riders && <p className="mt-xs text-body-md">{t.admin.rider}: {o.riders.full_name} · {phone(o.riders.phone)}</p>}
      </Card>

      <Card title={t.admin.bill}>
        <ul className="flex flex-col gap-2xs text-body-md">
          {o.order_items.map((i) => (
            <li key={i.id} className="flex justify-between gap-md">
              <span>{i.quantity} × {i.name}{i.variant_name ? ` (${i.variant_name})` : ''}{i.addons?.length ? ` + ${i.addons.map((x) => x.name).join(', ')}` : ''}</span>
              <span className="tabular-nums">{inr(i.line_total)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-sm grid grid-cols-2 gap-y-2xs border-t border-border-default pt-sm text-body-md">
          <dt>{t.admin.itemTotal}</dt><dd className="text-right tabular-nums">{inr(o.item_total)}</dd>
          <dt>{t.admin.deliveryFee}</dt><dd className="text-right tabular-nums">{inr(o.delivery_fee)}</dd>
          <dt>{t.admin.platformFee}</dt><dd className="text-right tabular-nums">{inr(o.platform_fee)}</dd>
          <dt>{t.admin.taxes}</dt><dd className="text-right tabular-nums">{inr(o.tax_total)}</dd>
          <dt className="text-body-strong">{t.admin.toPay}</dt><dd className="text-right text-body-strong tabular-nums">{inr(o.grand_total)}</dd>
          <dt className="text-text-secondary">{t.admin.commission}</dt><dd className="text-right tabular-nums text-text-secondary">{inr(o.commission_amount)}</dd>
        </dl>
      </Card>

      <Card title={t.admin.payment}>
        {o.payments.map((p) => (
          <div key={p.id} className="text-body-md">
            <p className="flex justify-between"><span>{p.razorpay_payment_id ?? '—'}</span><Badge tone={p.status === 'paid' ? 'success' : 'neutral'}>{p.status}</Badge></p>
            {p.refunds.map((r) => (
              <p key={r.id} className="mt-2xs flex justify-between text-caption text-text-secondary">
                <span>{t.admin.refunds}: {inr(r.amount)} · {r.reason}</span><Badge tone={r.status === 'failed' ? 'error' : r.status === 'processed' ? 'success' : 'info'}>{r.status}</Badge>
              </p>
            ))}
          </div>
        ))}
      </Card>

      <Card title={t.admin.timeline}>
        <ol className="flex flex-col gap-xs text-body-md">
          {events.map((e) => (
            <li key={e.id} className="flex justify-between gap-md">
              <span>{t.status[e.to_status] ?? e.to_status}{e.note ? ` — ${e.note}` : ''}</span>
              <span className="text-caption text-text-secondary">{dateTime(e.created_at)}</span>
            </li>
          ))}
        </ol>
        {o.cancel_reason && <p className="mt-xs text-caption text-text-secondary">{t.admin.reason}: {o.cancel_reason}</p>}
      </Card>

      {o.status === 'picked_up' && (
        <Button variant="secondary" loading={resetting} onClick={async () => {
          setResetting(true);
          try { await rpc('reset_delivery_otp_attempts', { p_order: o.id }); toast(t.board.resetOtpDone); d.reload(); }
          catch (e) { toast(messageOf(e), 'error'); }
          finally { setResetting(false); }
        }}>{t.board.resetOtp}</Button>
      )}
      {canCancel && <Button variant="danger" onClick={() => setCancelling(true)}>{t.admin.cancelOrder}</Button>}
      <CancelModal open={cancelling} orderId={o.id} placed={o.status === 'placed'} onClose={() => setCancelling(false)}
        onDone={() => { setCancelling(false); d.reload(); onChanged(); }} />
    </div>
  );
}

function CancelModal({ open, orderId, placed, onClose, onDone }: {
  open: boolean; orderId: string; placed: boolean; onClose: () => void; onDone: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(true);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await rpc('admin_cancel_order', { p_order: orderId, p_refund: placed || refund, p_reason: reason });
      toast(t.toast.done); onDone();
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={t.admin.cancelOrder}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t.common.close}</Button>
        <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={submit}>{t.common.confirm}</Button>
      </>}>
      <div className="flex flex-col gap-md">
        <p className="text-body-md text-text-secondary">{t.admin.cancelHelp}</p>
        <Textarea label={t.admin.cancelReason} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        {placed ? <p className="text-caption text-text-secondary">{t.board.rejectHelp}</p>
          : <Checkbox label={t.admin.refundFull} checked={refund} onChange={setRefund} />}
      </div>
    </Modal>
  );
}
