// deno test supabase/functions/_shared/signature.test.ts
import { hmacSha256Hex, safeEqual, toPaise, verifyRazorpaySignature } from './signature.ts';

const eq = (a: unknown, b: unknown, msg: string) => { if (a !== b) throw new Error(`${msg}: ${a} !== ${b}`); };

// Known-answer vector (RFC 4231 test case 2)
Deno.test('HMAC-SHA256 matches RFC 4231 vector', async () => {
  eq(await hmacSha256Hex('Jefe', 'what do ya want for nothing?'),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843', 'hmac');
});

Deno.test('accepts a correctly signed webhook body', async () => {
  const body = '{"event":"payment.captured","payload":{}}';
  const sig = await hmacSha256Hex('whsec', body);
  eq(await verifyRazorpaySignature(body, sig, 'whsec'), true, 'valid');
  eq(await verifyRazorpaySignature(body, sig.toUpperCase(), 'whsec'), true, 'case-insensitive hex');
});

Deno.test('rejects tampered body, wrong secret, missing header', async () => {
  const body = '{"event":"payment.captured","amount":30800}';
  const sig = await hmacSha256Hex('whsec', body);
  eq(await verifyRazorpaySignature(body.replace('30800', '100'), sig, 'whsec'), false, 'tampered');
  eq(await verifyRazorpaySignature(body, sig, 'other'), false, 'wrong secret');
  eq(await verifyRazorpaySignature(body, null, 'whsec'), false, 'no header');
  eq(await verifyRazorpaySignature(body, sig, ''), false, 'secret not configured');
});

Deno.test('safeEqual and toPaise', () => {
  eq(safeEqual('abc', 'abc'), true, 'equal');
  eq(safeEqual('abc', 'abd'), false, 'differ');
  eq(safeEqual('abc', 'ab'), false, 'length');
  eq(toPaise('376.25'), 37625, 'string rupees');
  eq(toPaise(0.1 + 0.2), 30, 'float rounding');
});
