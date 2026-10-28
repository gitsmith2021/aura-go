// POST /functions/v1/checkout-create   (customer, signed in)
// Prices the cart on the server, stores a checkout, creates the Razorpay order.
// The order itself is created only when the signed webhook confirms payment.
import { admin, requireUser } from '../_shared/supabase.ts';
import { fail, fromDbError, ok, preflight } from '../_shared/http.ts';
import { checkoutCreateInput } from '../_shared/schemas.ts';
import { createOrder, publicKeyId } from '../_shared/razorpay.ts';
import { toPaise } from '../_shared/signature.ts';

Deno.serve(async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== 'POST') return fail(405, 'INVALID_INPUT', 'POST only');

  const user = await requireUser(req);
  if (!user) return fail(401, 'UNAUTHORIZED');

  const parsed = checkoutCreateInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'INVALID_INPUT', 'Invalid cart', parsed.error.issues);
  const input = parsed.data;

  const { data: checkout, error } = await admin.rpc('create_checkout_svc', {
    p_customer: user.id, p_outlet: input.outletId, p_address: input.addressId,
    p_lines: input.lines, p_notes: input.notes ?? null,
  });
  if (error) return fromDbError(error);

  const amountPaise = toPaise(checkout.grand_total);
  let rzp;
  try {
    rzp = await createOrder(amountPaise, checkout.id, { checkout_id: checkout.id, outlet_id: input.outletId });
  } catch (e) {
    console.error('razorpay order failed', e);
    return fail(502, 'PAYMENT_PROVIDER_ERROR', 'Could not start payment. Please try again.');
  }

  const { error: upErr } = await admin.from('checkouts').update({ razorpay_order_id: rzp.id }).eq('id', checkout.id);
  if (upErr) return fromDbError(upErr);

  return ok({
    checkoutId: checkout.id,
    razorpay: { keyId: publicKeyId(), orderId: rzp.id, amount: amountPaise, currency: 'INR' },
    bill: {
      lines: checkout.lines,
      itemTotal: Number(checkout.item_total), deliveryFee: Number(checkout.delivery_fee),
      platformFee: Number(checkout.platform_fee), taxTotal: Number(checkout.tax_total),
      grandTotal: Number(checkout.grand_total),
    },
    expiresAt: checkout.expires_at,
  }, 201);
});
