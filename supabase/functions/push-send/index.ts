// POST /functions/v1/push-send   (called by the database via pg_net with x-cron-secret; JWT verification off)
// Sends one notification to every device of one user through the Expo push service.
// Body: { userId, kind: 'assignment' | 'missed_offline', data }.  See public.notify_push_svc().
import { z } from 'npm:zod@4.6.7';
import { admin } from '../_shared/supabase.ts';
import { fail, ok } from '../_shared/http.ts';
import { safeEqual } from '../_shared/signature.ts';
import { buildMessages, deadTokens, pushKinds } from '../_shared/push.ts';

const input = z.object({
  userId: z.uuid(),
  kind: z.enum(pushKinds),
  data: z.record(z.string(), z.unknown()).default({}),
});

const EXPO_PUSH_URL = Deno.env.get('EXPO_PUSH_URL') ?? 'https://exp.host/--/api/v2/push/send';

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (!secret || !safeEqual(req.headers.get('x-cron-secret') ?? '', secret)) return fail(401, 'UNAUTHORIZED');

  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'INVALID_INPUT', 'Bad push request', parsed.error.issues);
  const { userId, kind, data } = parsed.data;

  const { data: rows, error } = await admin.from('device_tokens').select('token').eq('user_id', userId);
  if (error) return fail(500, 'INTERNAL', error.message);
  const tokens = (rows ?? []).map((r) => r.token as string);
  if (!tokens.length) return ok({ sent: 0 });

  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');           // optional: only when "enhanced push security" is on
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;

  let tickets: Array<{ status: 'ok' | 'error'; message?: string; details?: { error?: string } }> = [];
  try {
    const res = await fetch(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(buildMessages(tokens, kind, data)) });
    const json = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(json?.data)) {
      console.error('push service refused', res.status, json);
      return fail(502, 'INTERNAL', 'Push service error');
    }
    tickets = json.data;
  } catch (e) {
    console.error('push service unreachable', e);
    return fail(502, 'INTERNAL', 'Push service unreachable');
  }

  const dead = deadTokens(tokens, tickets);
  if (dead.length) await admin.from('device_tokens').delete().eq('user_id', userId).in('token', dead);
  const failed = tickets.filter((t) => t.status === 'error');
  if (failed.length) console.error('push tickets failed', kind, failed.map((t) => t.details?.error ?? t.message));

  return ok({ sent: tickets.length - failed.length, failed: failed.length, removed: dead.length });
});
