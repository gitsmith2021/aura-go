// Defines the background location task; it must exist before Android delivers a location to it.
import '@/lib/tracking';
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts, PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { color } from '@aurago/shared';
import { AssignmentAlert } from '@/components/AssignmentAlert';
import { Blocked } from '@/components/StateScreens';
import { Button, Loading } from '@/components/ui';
import { messageOf } from '@/lib/api';
import { RiderProvider, useRider } from '@/lib/rider';
import { SessionProvider, useSession } from '@/lib/session';
import { sb } from '@/lib/supabase';
import { t } from '@/i18n/en';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Login → rider checks → app. Non-rider numbers and inactive riders get a message instead of the app. */
function Gate() {
  const { loading, session, profile } = useSession();
  const rider = useRider();
  const segments = useSegments();
  const inAuth = segments[0] === '(auth)';
  const isRider = profile?.role === 'rider';

  useEffect(() => {
    if (loading) return;
    void SplashScreen.hideAsync().catch(() => undefined);
    if (!session) { if (!inAuth) router.replace('/(auth)/login'); return; }
    if (isRider && inAuth) router.replace('/');
  }, [loading, session, isRider, inAuth]);

  if (loading) return null;                                   // splash screen still showing

  if (session && !profile) {
    return (
      <Blocked icon="wifi-off" title={t.auth.profileFailed}>
        <Button title={t.auth.signOut} variant="secondary" onPress={() => void sb().auth.signOut()} />
      </Blocked>
    );
  }
  if (session && !isRider) {
    return (
      <Blocked icon="slash" title={t.auth.wrongApp}>
        <Button title={t.auth.signOut} variant="secondary" onPress={() => void sb().auth.signOut()} />
      </Blocked>
    );
  }

  if (session && isRider) {
    if (rider.loading && !rider.home) return <Loading />;
    const home = rider.home;
    const signOut = () => rider.signOut().catch((e) => Alert.alert(messageOf(e)));
    if (home && (home.status === 'suspended' || !home.isActive)) {
      return (
        <Blocked icon="lock" title={t.auth.suspendedTitle} body={t.auth.suspended}>
          <Button title={t.auth.signOut} variant="secondary" onPress={() => void signOut()} />
        </Blocked>
      );
    }
    if (home && home.status !== 'active') {
      return (
        <Blocked icon="clock" title={t.auth.notActiveTitle} body={t.auth.notActive}>
          <Button title={t.auth.checkAgain} onPress={() => void rider.refresh()} />
          <Button title={t.auth.signOut} variant="ghost" onPress={() => void signOut()} />
        </Blocked>
      );
    }
  }

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.surface.canvas } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
      </Stack>
      {session && isRider && <AssignmentAlert />}
    </>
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
        <RiderProvider>
          <Gate />
        </RiderProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
