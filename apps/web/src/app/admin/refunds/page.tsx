'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { dateTime, inr } from '@/lib/format';
import { t } from '@/i18n/en';

type Refund = {
  id: string; amount: number; status: 'requested' | 'initiated' | 'processed' | 'failed'; reason: string | null;
  razorpay_refund_id: string | null; created_at: string;
  payments: { razorpay_payment_id: string | null; orders: { order_no: number } | null } | null;
};
const tone = (s: Refund['status']) => (s === 'processed' ? 'success' : s === 'failed' ? 'error' : 'info');

/** Refunds queue. Failed refunds can be sent again (the cron worker picks them up within ~30 s). */
export default function RefundsPage() {
  const toast = useToast();
  const [filter, setFilter] = useState<'open' | 'all' | Refund['status']>('open');
  const [retrying, setRetrying] = useState<string | null>(null);
  const refunds = useLoad(async () => {
    let q = sb().from('refunds')
      .select('id, amount, status, reason, razorpay_refund_id, created_at, payments(razorpay_payment_id, orders(order_no))')
      .order('created_at', { ascending: false }).limit(200);
    if (filter === 'open') q = q.in('status', ['requested', 'initiated', 'failed']);
    else if (filter !== 'all') q = q.eq('status', filter);
    return must(await q) as Refund[];
  }, [filter]);

  const retry = async (id: string) => {
    setRetrying(id);
    try { await rpc('retry_refund', { p_refund: id }); toast(t.toast.done); refunds.reload(); }
    catch (e) { toast(messageOf(e), 'error'); }
    finally { setRetrying(null); }
  };

  return (
    <div>
      <PageHeader title={t.admin.refundsTitle} action={<Button variant="secondary" size="sm" onClick={refunds.reload}>{t.common.retry}</Button>} />
      <div className="mb-md max-w-[20rem]">
        <Select label={t.common.status} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="open">{t.admin.refundsPending} / {t.admin.refundsFailed}</option>
          <option value="all">{t.common.all}</option>
          {(['requested', 'initiated', 'processed', 'failed'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
      {refunds.error && <ErrorNote>{refunds.error}</ErrorNote>}
      {refunds.loading && !refunds.data ? <Loading label={t.common.loading} /> : (
        <Table rows={refunds.data ?? []} rowKey={(r) => r.id} empty={<Empty>{t.board.empty}</Empty>} columns={[
          { key: 'order', label: t.admin.order, render: (r) => <span className="text-body-strong">#{r.payments?.orders?.order_no ?? '—'}</span> },
          { key: 'amount', label: t.admin.amount, align: 'right', render: (r) => inr(r.amount) },
          { key: 'reason', label: t.admin.reason, render: (r) => <span className="text-caption">{r.reason ?? '—'}</span> },
          { key: 'payment', label: t.admin.payment, render: (r) => <span className="text-caption">{r.payments?.razorpay_payment_id ?? '—'}</span> },
          { key: 'status', label: t.common.status, render: (r) => <Badge tone={tone(r.status)}>{r.status}</Badge> },
          { key: 'when', label: t.admin.placed, render: (r) => dateTime(r.created_at) },
          { key: 'x', label: '', align: 'right', render: (r) => r.status === 'failed'
            ? <Button size="sm" variant="secondary" loading={retrying === r.id} onClick={() => void retry(r.id)}>{t.admin.retry}</Button> : null },
        ]} />
      )}
    </div>
  );
}
