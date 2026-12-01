import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { color, radius, spacing, typography } from '@aurago/shared';
import { Button, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { sb } from '@/lib/supabase';
import { phone, toE164 } from '@/lib/format';
import { t } from '@/i18n/en';

const RESEND_S = 30;

/** C02 — OTP verification. Android offers the SMS code automatically (one-time-code autofill). */
export default function OtpScreen() {
  const { mobile = '' } = useLocalSearchParams<{ mobile: string }>();
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(RESEND_S);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const id = setInterval(() => setWait((w) => (w > 0 ? w - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, []);

  async function verify(code = otp) {
    if (!/^\d{6}$/.test(code)) return setError(t.auth.invalidOtp);
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.verifyOtp({ phone: toE164(mobile), token: code, type: 'sms' });
    setBusy(false);
    if (err) setError(t.auth.invalidOtp);           // success → the root gate navigates
  }
  async function resend() {
    setWait(RESEND_S); setError(null); setOtp('');
    await sb().auth.signInWithOtp({ phone: toE164(mobile) });
  }

  return (
    <Screen title={t.auth.verifyTitle}>
      <Txt v="bodyLarge" c={color.text.secondary}>{t.auth.sentTo(phone(`91${mobile}`))}</Txt>
      <Pressable accessibilityLabel={t.auth.verifyTitle} onPress={() => input.current?.focus()} style={styles.boxes}>
        {Array.from({ length: 6 }, (_, i) => {
          const filled = i < otp.length, active = i === otp.length;
          return (
            <View key={i} style={[styles.box, filled && { backgroundColor: color.brand.purple100 }, active && { borderColor: color.border.focus, borderWidth: 2 }]}>
              <Txt v="h2">{otp[i] ?? ''}</Txt>
            </View>
          );
        })}
      </Pressable>
      <TextInput ref={input} value={otp} autoFocus maxLength={6} keyboardType="number-pad"
        autoComplete="sms-otp" textContentType="oneTimeCode" importantForAutofill="yes"
        onChangeText={(v) => { const c = v.replace(/\D/g, ''); setOtp(c); setError(null); if (c.length === 6) void verify(c); }}
        style={[typography.bodyLarge, styles.hidden]} />
      {error && <Txt v="caption" c={color.status.errorFg}>{error}</Txt>}
      <Button title={t.auth.verify} onPress={() => void verify()} disabled={otp.length !== 6} loading={busy} />
      {wait > 0
        ? <Txt v="bodyMedium" c={color.text.secondary} center>{t.auth.resendIn(wait)}</Txt>
        : <Button title={t.auth.resend} variant="ghost" size="M" onPress={() => void resend()} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
  box: { flex: 1, aspectRatio: 0.9, maxWidth: 52, borderWidth: 1, borderColor: color.border.strong, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: color.surface.white },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
});
