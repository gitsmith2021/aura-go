/** The rider's outside actions (maps, phone) and leaving the delivery flow. */
import { router } from 'expo-router';
import { Alert, Linking } from 'react-native';
import { googleNavUrl, mapsWebUrl, telUrl } from './links';
import { t } from '@/i18n/en';

/** Google Maps two-wheeler navigation; falls back to the web link when the app is missing. */
export async function navigateTo(p: { lat: number; lng: number }): Promise<void> {
  try {
    await Linking.openURL(googleNavUrl(p));
  } catch {
    await Linking.openURL(mapsWebUrl(p)).catch(() => Alert.alert(t.delivery.noMapsApp));
  }
}

export async function callPhone(phone: string | null | undefined): Promise<void> {
  const url = telUrl(phone);
  if (!url) { Alert.alert(t.delivery.noPhone); return; }
  await Linking.openURL(url).catch(() => Alert.alert(t.delivery.noPhone));
}

/** Back to Home, dropping the delivery screens from the stack. */
export function goHome(): void {
  if (router.canDismiss()) router.dismissAll();
  else router.replace('/');
}
