import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { color, layout, spacing } from '@aurago/shared';
import { SessionProvider, useSession } from '@/lib/session';
import { AddressProvider } from '@/lib/address';
import { CartProvider } from '@/lib/cart';
import { Button, Txt } from '@/components/ui';
import { t } from '@/i18n/en';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Sends people to login / name step / app, and blocks staff & rider numbers. */
function Gate() {
  const { loading, session, profile, signOut } = useSession();
  const segments = useSegments();
  const inAuth = segments[0] === '(auth)';
  const onName = inAuth && (segments as string[])[1] === 'name';

  useEffect(() => {
    if (loading) return;
    void SplashScreen.hideAsync().catch(() => undefined);
    if (!session) { if (!inAuth) router.replace('/(auth)/login'); return; }
    if (!profile || profile.role !== 'customer') return;            // wrong-app screen below
    if (!profile.full_name) { if (!onName) router.replace('/(auth)/name'); return; }
    if (inAuth) router.replace('/');
  }, [loading, session, profile, inAuth, onName]);

  if (!loading && session && profile && profile.role !== 'customer') {
    return (
      <View style={{ flex: 1, backgroundColor: color.surface.canvas, padding: layout.screenPaddingX, justifyContent: 'center', gap: spacing.lg }}>
        <Txt v="h2" center>{t.auth.wrongApp}</Txt>
        <Button title={t.account.signOut} variant="secondary" onPress={() => void signOut()} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.surface.canvas } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="pay" options={{ gestureEnabled: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SessionProvider>
        <AddressProvider>
          <CartProvider>
            <Gate />
          </CartProvider>
        </AddressProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
