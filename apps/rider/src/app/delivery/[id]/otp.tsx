import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, radius, spacing, layout } from '@aurago/shared';
import { Keypad } from '@/components/Keypad';
import { JobGone } from '@/components/StateScreens';
import { StepProgress } from '@/components/StepProgress';
import { Button, IconDisc, Loading, Note, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { callPhone, goHome } from '@/lib/actions';
import { AppError, callFn, codeOfError, messageOf } from '@/lib/api';
import { OTP_LENGTH, attemptsLeft, isComplete, pressKey } from '@/lib/otp';
import { useRider } from '@/lib/rider';
import { useDeliveryJob } from '@/lib/useDeliveryJob';
import { t } from '@/i18n/en';

/** R05 — Delivery OTP: the customer's 4-digit code, checked only on the server (complete-delivery). */
export default function OtpScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { job, gone } = useDeliveryJob(id, 'drop');
  const { refresh, jobFinished } = useRider();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [done, setDone] = useState(false);

  // Delivered: show the tick for a moment, then go Home.
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => { goHome(); void refresh(); }, 1_500);
    return () => clearTimeout(timer);
  }, [done, refresh]);

  if (done) {
    return (
      <SafeAreaView style={styles.done}>
        <StatusBar style="dark" />
        <IconDisc name="check" />
        <Txt v="h1" center>{t.delivery.delivered}</Txt>
      </SafeAreaView>
    );
  }
  if (!job) return gone ? <JobGone title={t.delivery.otpTitle} /> : <Loading />;

  async function complete() {
    setBusy(true); setError(null);
    try {
      await callFn('complete-delivery', { orderId: id, otp: value });
      jobFinished();                        // its disappearance is not a cancellation
      setDone(true);
    } catch (e) {
      const code = codeOfError(e);
      setValue('');
      if (code === 'OTP_LOCKED') setLocked(true);
      else if (code === 'OTP_INVALID') {
        const left = attemptsLeft(e instanceof AppError ? e.details : null);
        if (left === 0) setLocked(true); else setError(t.delivery.wrongCode(left));
      } else setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t.delivery.otpTitle}
      footer={<Button title={t.delivery.complete} icon="check-circle" disabled={!isComplete(value) || locked} loading={busy}
        onPress={() => void complete()} />}>
      <StatusBar style="dark" />
      <StepProgress current={2} />
      <Txt v="bodyLarge" c={color.text.secondary}>{t.delivery.otpHint}</Txt>

      <View accessible accessibilityLabel={`${t.delivery.otpTitle}: ${value.split('').join(' ')}`} style={styles.boxes}>
        {Array.from({ length: OTP_LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, i < value.length && styles.filled, i === value.length && !locked && styles.active]}>
            <Txt v="numericOtp" style={styles.digit}>{value[i] ?? ''}</Txt>
          </View>
        ))}
      </View>

      {locked ? (
        <Note tone="error" action={<Button title={t.delivery.callBranch} icon="phone" size="M" onPress={() => void callPhone(job.outlet.phone)} />}>
          {t.delivery.locked}
        </Note>
      ) : error && <Note tone="error">{error}</Note>}

      <Keypad disabled={locked || busy} onKey={(k) => { setError(null); setValue((v) => pressKey(v, k)); }} />

      <Txt v="bodyMedium" c={color.text.secondary}>{t.delivery.otpCallHint}</Txt>
      <Button title={t.delivery.callCustomer} icon="phone" variant="secondary" size="L"
        disabled={!job.customer} onPress={() => void callPhone(job.customer?.phone)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm },
  box: { width: layout.riderMinTouchTarget + spacing.xs, height: layout.riderMinTouchTarget + spacing.md, borderRadius: radius.lg, borderWidth: 1,
    borderColor: color.border.strong, backgroundColor: color.surface.white, alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: color.brand.gold100, borderColor: color.brand.gold500 },
  active: { borderColor: color.border.focus, borderWidth: 2 },
  digit: { letterSpacing: 0 },
  done: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, backgroundColor: color.surface.canvas },
});
