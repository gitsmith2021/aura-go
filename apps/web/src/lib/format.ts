const inrWhole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Money is stored as numeric rupees; Supabase returns it as number or string. */
/** ₹165 for whole rupees, ₹24,890.50 when there are paise. */
export const inr = (v: number | string | null | undefined) => {
  if (v == null) return '—';
  const n = Number(v);
  return Number.isInteger(n) ? inrWhole.format(n) : inrPaise.format(n);
};
export const time = (ts: string | null | undefined) => (ts ? timeFmt.format(new Date(ts)) : '—');
export const date = (ts: string | null | undefined) => (ts ? dateFmt.format(new Date(ts)) : '—');
export const dateTime = (ts: string | null | undefined) => (ts ? dateTimeFmt.format(new Date(ts)) : '—');

/** "919876543210" → "+91 98765 43210" */
export const phone = (p: string | null | undefined) =>
  p ? p.replace(/^91(\d{5})(\d{5})$/, '+91 $1 $2') : '—';

/** Seconds left until `deadline` (never negative). */
export const secondsLeft = (deadline: string | number, now = Date.now()) =>
  Math.max(0, Math.round((new Date(deadline).getTime() - now) / 1000));

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Today and n days ago in IST as YYYY-MM-DD. */
export function istDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

/** Previous Monday–Sunday in IST (weekly settlement). */
export function lastWeekRange(): { from: string; to: string } {
  const today = new Date(istDate() + 'T00:00:00');
  const dow = (today.getDay() + 6) % 7; // Monday = 0
  const thisMonday = new Date(today.getTime() - dow * 86400000);
  const lastMonday = new Date(thisMonday.getTime() - 7 * 86400000);
  const lastSunday = new Date(thisMonday.getTime() - 86400000);
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: f(lastMonday), to: f(lastSunday) };
}

/** CSV with a header row; values are quoted when needed. */
export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]): string {
  const q = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map((c) => q(c.label)).join(','), ...rows.map((r) => columns.map((c) => q(r[c.key])).join(','))].join('\n');
}

export function downloadText(filename: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
