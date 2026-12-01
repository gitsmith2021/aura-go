// Razorpay webhook signature: hex(HMAC-SHA256(rawBody, webhookSecret)).
// Pure WebCrypto so it runs in Deno (Edge Functions) and Node (unit tests).
const enc = new TextEncoder();

export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string compare (avoids timing leaks). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyRazorpaySignature(rawBody: string, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  return safeEqual(await hmacSha256Hex(secret, rawBody), signature.trim().toLowerCase());
}

/** Rupees (numeric string or number) → integer paise. */
export function toPaise(rupees: number | string): number {
  return Math.round(Number(rupees) * 100);
}

// ---------------------------------------------------------------------------
// Standard Webhooks (used by Supabase Auth hooks): signature header
// "v1,<base64(HMAC-SHA256(secret, `${id}.${timestamp}.${body}`))>", secret "v1,whsec_<base64>".
// ---------------------------------------------------------------------------
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes: ArrayBuffer): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

export async function signStandardWebhook(secret: string, id: string, timestamp: string, body: string): Promise<string> {
  const raw = secret.replace(/^v1,/, '').replace(/^whsec_/, '');
  const key = await crypto.subtle.importKey('raw', b64ToBytes(raw) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return 'v1,' + bytesToB64(await crypto.subtle.sign('HMAC', key, enc.encode(`${id}.${timestamp}.${body}`)));
}

/** Verifies id/timestamp/signature headers; rejects timestamps more than 5 minutes off. */
export async function verifyStandardWebhook(
  secret: string, headers: { id: string | null; timestamp: string | null; signature: string | null }, body: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > 300) return false;
  const expected = await signStandardWebhook(secret, id, timestamp, body);
  return signature.split(' ').some((s) => safeEqual(s.trim(), expected));
}

/** "98765 43210" / "+91 98765-43210" → "919876543210"; null if not a valid Indian mobile. */
export function normaliseIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? '91' + ten : null;
}
