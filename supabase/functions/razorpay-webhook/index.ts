// POST /functions/v1/razorpay-webhook   (called by Razorpay; JWT verification off)
// The ONLY place an order becomes paid. Signature is verified on the raw body.
// Always answers 200 for authentic events (even ones we ignore) so Razorpay stops retrying;
// the database makes every handler idempotent.
import { admin } from '../_shared/supabase.ts';
import { fail, ok } from '../_shared/http.ts';
import { razorpayEvent } from '../_shared/schemas.ts';
import { verifyRazorpaySignature } from '../_shared/signature.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'INVALID_INPUT');
  const raw = await req.text();
  const valid = await verifyRazorpaySignature(raw, req.headers.get('x-razorpay-signature'),
    Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '');
  if (!valid) return fail(400, 'UNAUTHORIZED', 'Bad signature');

  const parsed = razorpayEvent.safeParse(JSON.parse(raw));
  if (!parsed.success) return ok({ ignored: 'unrecognised payload' });
  const { event, payload } = parsed.data;

  switch (event) {
    case 'payment.captured':
    case 'order.paid': {
      const p = payload.payment?.entity;
      if (!p?.order_id || p.status !== 'captured') return ok({ ignored: 'not captured' });
      const { data: orderId, error } = await admin.rpc('finalize_checkout_svc', {
        p_razorpay_order_id: p.order_id, p_razorpay_payment_id: p.id, p_amount_paise: p.amount, p_payload: JSON.parse(raw),
      });
      if (error) {
        // Paid but cannot be turned into an order (unknown checkout / amount mismatch): needs admin attention.
        console.error('finalize failed', p.order_id, p.id, error.message, error.details);
        return ok({ ignored: error.message });
      }
      return ok({ orderId });
    }
    case 'refund.processed':
    case 'refund.failed': {
      const r = payload.refund?.entity;
      if (!r) return ok({ ignored: 'no refund entity' });
      const { data: row } = await admin.from('refunds').select('id').eq('razorpay_refund_id', r.id).maybeSingle();
      if (!row) return ok({ ignored: 'unknown refund' });
      const { error } = await admin.rpc('mark_refund_svc', {
        p_refund: row.id, p_status: event === 'refund.processed' ? 'processed' : 'failed', p_razorpay_refund_id: r.id,
      });
      if (error) console.error('mark refund failed', error);
      return ok({ refundId: row.id });
    }
    default:
      return ok({ ignored: event });
  }
});
