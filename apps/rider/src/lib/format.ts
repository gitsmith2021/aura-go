const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Times are stored in UTC and always shown in IST. */
export const time = (ts: string | null | undefined) => (ts ? timeFmt.format(new Date(ts)) : '—');
export const dateTime = (ts: string | null | undefined) => (ts ? dateTimeFmt.format(new Date(ts)) : '—');

export const km = (m: number | null | undefined) => (m == null ? '' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`);

/** "919876543210" → "+91 98765 43210" */
export const phone = (p: string | null | undefined) => (p ? p.replace(/^91(\d{5})(\d{5})$/, '+91 $1 $2') : '');

export const toE164 = (mobile10: string) => `+91${mobile10}`;

/** One-line address from the parts that exist. */
export const addressLine = (parts: (string | null | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(', ');
