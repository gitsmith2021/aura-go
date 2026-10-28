// POST /functions/v1/complete-delivery   (rider, signed in)
// The rider submits the customer's 4-digit OTP; riders can never read it themselves.
import { admin, requireUser } from '../_shared/supabase.ts';
import { fail, fromDbError, ok, preflight } from '../_shared/http.ts';
import { completeDeliveryInput } from '../_shared/schemas.ts';

Deno.serve(async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== 'POST') return fail(405, 'INVALID_INPUT', 'POST only');

  const user = await requireUser(req);
  if (!user) return fail(401, 'UNAUTHORIZED');

  const parsed = completeDeliveryInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'INVALID_INPUT', 'Enter the 4-digit code', parsed.error.issues);

  const { data, error } = await admin.rpc('complete_delivery_svc', {
    p_order: parsed.data.orderId, p_rider: user.id, p_otp: parsed.data.otp,
  });
  if (error) return fromDbError(error);
  if (!data.ok) return fail(422, 'OTP_INVALID', 'Wrong code', { attemptsLeft: data.attemptsLeft });
  return ok({ orderId: data.orderId, status: 'delivered' });
});
