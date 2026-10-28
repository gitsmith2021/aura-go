const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** ₹165 for whole rupees, ₹376.25 when there are paise. Display only — totals come from the server. */
export function inr(v: number | string | null | undefined): string {
  if (v == null) return '—';
  const n = Number(v);
  return Number.isInteger(n) ? inrWhole.format(n) : inrPaise.format(n);
}

export const time = (ts: string | null | undefined) => (ts ? timeFmt.format(new Date(ts)) : '—');
export const dateTime = (ts: string | null | undefined) => (ts ? dateTimeFmt.format(new Date(ts)) : '—');

/** "22:30:00" → "10:30 pm" */
export function hhmm(t: string | null | undefined): string {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const hr = ((h ?? 0) % 12) || 12;
  return `${hr}:${String(m ?? 0).padStart(2, '0')} ${(h ?? 0) < 12 ? 'am' : 'pm'}`;
}

export const km = (m: number | null | undefined) => (m == null ? '' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

/** "919876543210" → "+91 98765 43210" */
export const phone = (p: string | null | undefined) => (p ? p.replace(/^91(\d{5})(\d{5})$/, '+91 $1 $2') : '');

/** Straight-line distance in metres (for "rider is 1.2 km away"). */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export const toE164 = (mobile10: string) => `+91${mobile10}`;
