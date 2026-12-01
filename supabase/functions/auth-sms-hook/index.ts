// Supabase Auth "Send SMS" hook (Dashboard → Authentication → Hooks → Send SMS → HTTPS).
// Verifies the Standard Webhooks signature, then sends the OTP through MSG91 (DLT template).
// Without MSG91 keys, and only when APP_ENV=staging is set, the OTP is written to this function's logs instead.
import { z } from 'npm:zod@4.6.7';
import { verifyStandardWebhook } from '../_shared/signature.ts';
import { isStaging, mask, sendTemplateSms } from '../_shared/sms.ts';

const payload = z.object({
  user: z.object({ phone: z.string() }),
  sms: z.object({ otp: z.string() }),
});

const hookError = (http_code: number, message: string) =>
  new Response(JSON.stringify({ error: { http_code, message } }), { status: http_code, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const body = await req.text();
  const valid = await verifyStandardWebhook(Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '', {
    id: req.headers.get('webhook-id'), timestamp: req.headers.get('webhook-timestamp'), signature: req.headers.get('webhook-signature'),
  }, body);
  if (!valid) return hookError(401, 'Invalid hook signature');

  const parsed = payload.safeParse(JSON.parse(body));
  if (!parsed.success) return hookError(400, 'Unexpected payload');
  const phone = parsed.data.user.phone.replace(/\D/g, '');
  const otp = parsed.data.sms.otp;

  const res = await sendTemplateSms(phone, 'MSG91_OTP_TEMPLATE_ID', { [Deno.env.get('MSG91_OTP_VAR') ?? 'otp']: otp });
  if (res.sent) return new Response('{}', { headers: { 'Content-Type': 'application/json' } });

  if (isStaging()) {
    console.log(`[staging] SMS not sent (${res.reason}). OTP for ${mask(phone)}: ${otp}`);
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  }
  console.error('OTP SMS failed', mask(phone), res.reason);
  return hookError(503, 'Could not send the code. Please try again.');
});
