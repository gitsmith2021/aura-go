/**
 * Notifications for the rider app.
 * Design (works without Android's USE_FULL_SCREEN_INTENT, which Google Play grants only to calling/alarm apps):
 *   - app closed or in the background → the server push arrives on the `assignments` channel: heads-up banner,
 *     our alert sound, vibration, visible on the lock screen. Tapping it opens the full-screen alert.
 *   - app open → the push is silenced and the in-app full-screen alert (R02) rings instead.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidAudioContentType, AndroidAudioUsage, AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { color } from '@aurago/shared';
import { rpc } from './api';
import { t } from '@/i18n/en';

/** Keep in sync with supabase/functions/_shared/push.ts. */
export const CHANNEL_ASSIGNMENTS = 'assignments';
export const CHANNEL_STATUS = 'status';
/** Bundled by the expo-notifications config plugin (app.json → sounds). */
const ALERT_SOUND = 'assignment_alert.wav';
export const ALERT_VIBRATION = [0, 600, 300, 600, 300, 600];
const TOKEN_KEY = 'aurago.rider.pushToken';

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // Called only while the app is in the foreground.
    const inAppAlert = n.request.content.data?.kind === 'assignment';
    return { shouldShowBanner: !inAppAlert, shouldShowList: !inAppAlert, shouldPlaySound: !inAppAlert, shouldSetBadge: false };
  },
});

/** Android notification channels. Safe to call often; a channel's sound cannot change after it is created. */
export async function ensureChannels(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL_ASSIGNMENTS, {
    name: t.service.channelAssignments,
    description: t.service.channelAssignmentsHelp,
    importance: AndroidImportance.MAX,
    sound: ALERT_SOUND,
    enableVibrate: true,
    vibrationPattern: ALERT_VIBRATION,
    lightColor: color.brand.gold500,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    // Alarm stream: still loud when the rider has turned notification volume down.
    audioAttributes: { usage: AndroidAudioUsage.ALARM, contentType: AndroidAudioContentType.SONIFICATION },
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_STATUS, {
    name: t.service.channelStatus,
    importance: AndroidImportance.HIGH,
  });
}

export async function notificationsAllowed(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function requestNotifications(): Promise<boolean> {
  await ensureChannels();        // Android 13+ only shows the permission prompt once a channel exists
  const res = await Notifications.requestPermissionsAsync();
  return res.granted;
}

export type PushResult = 'ok' | 'no-device' | 'no-permission' | 'no-project' | 'failed';

/** Saves this phone's push token for the signed-in rider. Quietly does nothing when push is not configured yet. */
export async function registerPush(): Promise<PushResult> {
  if (!Device.isDevice) return 'no-device';
  if (!(await notificationsAllowed())) return 'no-permission';
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId
    ?? Constants.easConfig?.projectId;
  if (!projectId) return 'no-project';
  try {
    await ensureChannels();
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await rpc('register_push_token', { p_token: token, p_platform: 'android' });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return 'ok';
  } catch {
    return 'failed';
  }
}

/** Call before signing out, so the next person using this phone does not get this rider's alerts. */
export async function unregisterPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await rpc('unregister_push_token', { p_token: token }).catch(() => undefined);
  await AsyncStorage.removeItem(TOKEN_KEY);
}

/** Remove delivered alerts from the tray once the rider has dealt with them in the app. */
export const clearTray = () => { void Notifications.dismissAllNotificationsAsync().catch(() => undefined); };

/** Run `onEvent` when a push arrives or is tapped. Returns an unsubscribe function. */
export function onPush(onEvent: () => void): () => void {
  const a = Notifications.addNotificationReceivedListener(onEvent);
  const b = Notifications.addNotificationResponseReceivedListener(onEvent);
  return () => { a.remove(); b.remove(); };
}
