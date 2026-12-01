// Typed JSON responses and error mapping shared by all Edge Functions.
export type ErrorCode =
  | 'UNAUTHORIZED' | 'FORBIDDEN' | 'INVALID_INPUT' | 'NOT_FOUND' | 'CONFLICT' | 'PAYMENT_PROVIDER_ERROR' | 'INTERNAL'
  | string; // database codes such as OUTLET_CLOSED pass through unchanged

export type ApiError = { ok: false; error: { code: ErrorCode; message?: string; details?: unknown } };
export type ApiOk<T> = { ok: true; data: T };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
export const ok = <T>(data: T, status = 200) => json({ ok: true, data } satisfies ApiOk<T>, status);
export const fail = (status: number, code: ErrorCode, message?: string, details?: unknown) =>
  json({ ok: false, error: { code, message, details } } satisfies ApiError, status);
export const preflight = (req: Request) => (req.method === 'OPTIONS' ? new Response('ok', { headers: cors }) : null);

// Business-rule codes raised by the database (public.app_error) → HTTP status
const dbStatus: Record<string, number> = {
  FORBIDDEN: 403, NOT_A_CUSTOMER: 403, ORDER_NOT_FOUND: 404, ADDRESS_NOT_FOUND: 404, CHECKOUT_NOT_FOUND: 404,
  TRANSITION_NOT_ALLOWED: 409, OTP_LOCKED: 423, AMOUNT_MISMATCH: 409,
};

/** Map a Supabase RPC error to a typed response. Codes like OUTLET_CLOSED become 422. */
export function fromDbError(err: { message?: string; details?: string } | null): Response {
  const code = err?.message ?? 'INTERNAL';
  if (/^[A-Z_]+$/.test(code)) return fail(dbStatus[code] ?? 422, code, undefined, err?.details || undefined);
  console.error('db error', err);
  return fail(500, 'INTERNAL');
}
