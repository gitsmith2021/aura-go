// Minimal Razorpay REST client (no SDK). Keys come from Edge Function secrets.
const API = 'https://api.razorpay.com/v1';

function authHeader(): string {
  const id = Deno.env.get('RAZORPAY_KEY_ID');
  const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
  if (!id || !secret) throw new Error('Razorpay keys are not configured');
  return 'Basic ' + btoa(`${id}:${secret}`);
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { description?: string } }).error?.description ?? res.statusText;
    throw new Error(`Razorpay ${res.status}: ${msg}`);
  }
  return data as T;
}

export type RzpOrder = { id: string; amount: number; currency: string; status: string };
export type RzpRefund = { id: string; amount: number; status: 'pending' | 'processed' | 'failed' };

export const createOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>('/orders', { amount: amountPaise, currency: 'INR', receipt, notes });

export const refundPayment = (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
  call<RzpRefund>(`/payments/${paymentId}/refund`, { amount: amountPaise, speed: 'normal', notes });

export const publicKeyId = () => Deno.env.get('RAZORPAY_KEY_ID') ?? '';
