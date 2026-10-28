'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { isAdminRole, isMerchant, useSession } from '@/lib/session';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { ErrorNote } from '@/components/ui/Card';
import { t } from '@/i18n/en';

const RESEND_S = 30;
const toE164 = (ten: string) => `+91${ten}`;

/** C01/C02 pattern for staff: purple header + white sheet, phone → 6-digit OTP. */
export default function LoginPage() {
  const router = useRouter();
  const { session, profile, loading, signOut } = useSession();
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0); // set when the code is sent (no clock reads during render)

  useEffect(() => {
    if (step !== 'otp') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step]);

  // Already signed in → go home (or explain if this number isn't staff)
  useEffect(() => {
    if (loading || !session) return;
    if (isAdminRole(profile)) router.replace('/admin');
    else if (isMerchant(profile)) router.replace('/merchant/orders');
  }, [loading, session, profile, router]);

  const validMobile = /^[6-9]\d{9}$/.test(mobile);

  async function sendOtp(e?: FormEvent) {
    e?.preventDefault();
    if (!validMobile) return setError(t.auth.invalidPhone);
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.signInWithOtp({ phone: toE164(mobile), options: { shouldCreateUser: false } });
    setBusy(false);
    if (err) return setError(err.message.includes('Signups not allowed') ? t.auth.notStaff : err.message);
    setStep('otp'); setOtp(''); setResendAt(Date.now() + RESEND_S * 1000); setNow(Date.now());
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) return setError(t.auth.invalidOtp);
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.verifyOtp({ phone: toE164(mobile), token: otp, type: 'sms' });
    setBusy(false);
    if (err) setError(t.auth.invalidOtp);
  }

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const signedInButNotStaff = !loading && session && profile && !isAdminRole(profile) && !isMerchant(profile);

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-canvas p-md">
      <div className="w-full max-w-[28rem] overflow-hidden rounded-xl border border-border-default bg-surface-white">
        <div className="bg-brand-purple-900 px-xl py-2xl text-text-on-brand">
          <p className="text-overline uppercase text-brand-gold-500">{t.app.name}</p>
          <h1 className="mt-xs text-h1">{t.auth.title}</h1>
          <p className="text-body-md text-brand-silver-300">{t.auth.subtitle}</p>
        </div>

        <div className="flex flex-col gap-md px-xl py-xl">
          {signedInButNotStaff ? (
            <>
              <ErrorNote>{t.auth.notStaff}</ErrorNote>
              <Button variant="secondary" onClick={() => void signOut()}>{t.common.signOut}</Button>
            </>
          ) : step === 'phone' ? (
            <form onSubmit={sendOtp} className="flex flex-col gap-md">
              <Input label={t.auth.phoneLabel} help={t.auth.phoneHelp} name="mobile" inputMode="numeric" autoComplete="tel-national"
                placeholder="98765 43210" value={mobile} maxLength={10} autoFocus
                onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} />
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button type="submit" loading={busy} disabled={!validMobile}>{t.auth.getOtp}</Button>
            </form>
          ) : (
            <form onSubmit={verify} className="flex flex-col gap-md">
              <p className="text-body-md text-text-secondary">+91 {mobile.replace(/(\d{5})(\d{5})/, '$1 $2')}</p>
              <Input label={t.auth.otpLabel} name="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
                className="text-center tracking-[0.5em]" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              {error && <ErrorNote>{error}</ErrorNote>}
              <Button type="submit" loading={busy} disabled={otp.length !== 6}>{t.auth.verify}</Button>
              <div className="flex justify-between text-label-sm">
                <button type="button" className="text-text-brand" onClick={() => { setStep('phone'); setError(null); }}>{t.auth.changeNumber}</button>
                <button type="button" className="text-text-brand disabled:text-text-disabled" disabled={wait > 0 || busy} onClick={() => void sendOtp()}>
                  {wait > 0 ? t.auth.resendIn(wait) : t.auth.resend}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
