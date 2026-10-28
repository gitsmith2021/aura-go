// POST /functions/v1/refund-worker   (called by pg_cron via pg_net with x-cron-secret; JWT verification off)
// Sends queued refunds to Razorpay. Each refund is claimed (requested → initiated) before the API call,
// so a refund is never sent twice. Final status arrives via the refund.processed / refund.failed webhook.
import { admin } from '../_shared/supabase.ts';
import { fail, ok } from '../_shared/http.ts';
import { refundPayment } from '../_shared/razorpay.ts';
import { safeEqual, toPaise } from '../_shared/signature.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (!secret || !safeEqual(req.headers.get('x-cron-secret') ?? '', secret)) return fail(401, 'UNAUTHORIZED');

  const { data: queued, error } = await admin
    .from('refunds').select('id, amount, payment:payments(razorpay_payment_id)')
    .eq('status', 'requested').order('created_at').limit(10);
  if (error) return fail(500, 'INTERNAL', error.message);

  const results: Array<{ id: string; status: string; error?: string }> = [];
  for (const r of queued ?? []) {
    // Claim it first: only one worker run can move it out of `requested`.
    const { data: claimed } = await admin.from('refunds').update({ status: 'initiated' })
      .eq('id', r.id).eq('status', 'requested').select('id').maybeSingle();
    if (!claimed) continue;

    const paymentId = (r.payment as unknown as { razorpay_payment_id: string | null } | null)?.razorpay_payment_id;
    try {
      if (!paymentId) throw new Error('payment has no Razorpay payment id');
      const rf = await refundPayment(paymentId, toPaise(r.amount), { refund_id: r.id });
      await admin.rpc('mark_refund_svc', {
        p_refund: r.id, p_status: rf.status === 'processed' ? 'processed' : 'initiated', p_razorpay_refund_id: rf.id,
      });
      results.push({ id: r.id, status: rf.status });
    } catch (e) {
      // Leave it visible to admins as failed; they can retry from the dashboard (Stage 3).
      await admin.rpc('mark_refund_svc', { p_refund: r.id, p_status: 'failed' });
      results.push({ id: r.id, status: 'failed', error: String(e) });
    }
  }
  return ok({ processed: results.length, results });
});
