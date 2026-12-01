import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, radius, spacing, typography } from '@aurago/shared';
import { Button, Txt } from '@/components/ui';
import { sb } from '@/lib/supabase';
import { toE164 } from '@/lib/format';
import { errorText, t } from '@/i18n/en';

/** C01 — Phone login: purple-900 header + white sheet. */
export default function LoginScreen() {
  const [mobile, setMobile] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = /^[6-9]\d{9}$/.test(mobile);

  async function getOtp() {
    if (!valid) return setError(t.auth.invalidPhone);
    setBusy(true); setError(null);
    const { error: err } = await sb().auth.signInWithOtp({ phone: toE164(mobile) });
    setBusy(false);
    if (err) return setError(errorText(undefined, err.message));
    router.push({ pathname: '/(auth)/otp', params: { mobile } });
  }

  return (
    <View style={styles.root}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Txt v="display" c={color.text.onBrand}>Aura <Txt v="display" c={color.brand.gold500}>Go</Txt></Txt>
        <Txt v="bodyLarge" c={color.brand.silver300} style={{ marginTop: spacing.xs }}>{t.auth.tagline}</Txt>
      </SafeAreaView>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheet}>
        <Txt v="h1">{t.auth.welcome}</Txt>
        <Txt v="bodyMedium" c={color.text.secondary}>{t.auth.subtitle}</Txt>
        <View style={{ gap: spacing['2xs'], marginTop: spacing.md }}>
          <Txt v="labelSmall" c={color.text.secondary}>{t.auth.mobileLabel}</Txt>
          <View style={[styles.phone, !!error && { borderColor: color.status.errorFg }]}>
            <Txt v="bodyLarge" c={color.text.secondary}>+91</Txt>
            <View style={styles.sep} />
            <TextInput accessibilityLabel={t.auth.mobileLabel} value={mobile} maxLength={10} keyboardType="number-pad"
              autoComplete="tel" textContentType="telephoneNumber" placeholder="98765 43210" placeholderTextColor={color.text.disabled}
              onChangeText={(v) => { setMobile(v.replace(/\D/g, '')); setError(null); }} onSubmitEditing={getOtp}
              style={[typography.bodyLarge, styles.phoneInput]} />
          </View>
          {error && <Txt v="caption" c={color.status.errorFg}>{error}</Txt>}
        </View>
        <Button title={t.auth.getOtp} onPress={getOtp} disabled={!valid} loading={busy} style={{ marginTop: spacing.lg }} />
        <Txt v="caption" c={color.text.secondary} center style={{ marginTop: spacing.md }}>{t.auth.terms}</Txt>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.brand.purple900 },
  header: { paddingHorizontal: layout.screenPaddingX, paddingTop: spacing['2xl'], paddingBottom: spacing['3xl'] },
  sheet: { flex: 1, backgroundColor: color.surface.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: layout.screenPaddingX, paddingTop: spacing.xl, gap: spacing['2xs'] },
  phone: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderWidth: 1, borderColor: color.border.strong, borderRadius: radius.md, paddingHorizontal: spacing.md, gap: spacing.sm },
  sep: { width: 1, height: 24, backgroundColor: color.border.default },
  phoneInput: { flex: 1, color: color.text.primary, height: 52 },
});
