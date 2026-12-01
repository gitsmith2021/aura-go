/**
 * Location service (Android foreground service with a persistent notification).
 * Runs while the rider is online, so the phone keeps the app alive in a pocket:
 *   - online and idle   → heartbeat every 60 s (keeps the rider in the round-robin); GPS polled slowly
 *   - on a delivery     → {lat, lng} broadcast about every 5 s on the private channel order:{id},
 *                         update_rider_location at most every 30 s
 * What to send is decided by ./tracker (pure, unit tested). This file must be imported at app start:
 * the background task has to be defined before Android delivers a location to it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RealtimeChannel } from '@supabase/supabase-js';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { color } from '@aurago/shared';
import { freshAccessToken, sb } from './supabase';
import { applied, freshState, isValidFix, plan, type Fix } from './tracker';
import type { Heartbeat } from './types';
import { t } from '@/i18n/en';

const TASK = 'aurago-rider-location';
const ORDER_KEY = 'aurago.rider.trackedOrder';
/** The timer catches what GPS callbacks miss (standing still indoors, slow idle polling). */
const PUMP_EVERY_MS = 5_000;

export type TrackingMode = 'idle' | 'job';

let orderId: string | null = null;
let orderLoaded = false;
let fix: Fix | null = null;
let state = freshState();
let pumping = false;
let timer: ReturnType<typeof setInterval> | null = null;
let mode: TrackingMode | null = null;
let channel: RealtimeChannel | null = null;
let channelOrder: string | null = null;
let forcedOffline: (() => void) | null = null;

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const last = data?.locations?.[data.locations.length - 1];
  if (error || !last) return;
  const { latitude, longitude } = last.coords;
  if (isValidFix(latitude, longitude)) fix = { lat: latitude, lng: longitude, at: Date.now() };
  await pump();
});

async function broadcast(id: string, f: Fix): Promise<void> {
  const client = sb();
  if (channelOrder !== id || !channel) {
    if (channel) void client.removeChannel(channel);
    channel = client.channel(`order:${id}`, { config: { private: true } });
    channelOrder = id;
  }
  await client.realtime.setAuth();                      // HTTP broadcast is authorised with the rider's token
  await channel.httpSend('location', { lat: f.lat, lng: f.lng });
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  const before = state;
  try {
    if (!orderLoaded) { orderId = await AsyncStorage.getItem(ORDER_KEY); orderLoaded = true; }
    const now = Date.now();
    const p = plan(now, state, !!orderId, fix);
    if (!p.broadcast && !p.db) return;
    state = applied(now, state, p);                     // claim the slot first: slow networks must not pile up calls
    if (!(await freshAccessToken())) return;            // signed out

    if (p.broadcast && orderId && fix) await broadcast(orderId, fix).catch(() => undefined);
    if (p.db === 'location' && fix) {
      const { error } = await sb().rpc('update_rider_location', { p_lat: fix.lat, p_lng: fix.lng });
      if (error) throw error;
    } else if (p.db === 'heartbeat') {
      const { data, error } = await sb().rpc('rider_heartbeat');
      if (error) throw error;
      // The server set this rider offline (missed an order, suspended): stop the service and tell the UI.
      if (!orderId && (data as Heartbeat | null)?.online === false) { await stopTracking(); forcedOffline?.(); }
    }
  } catch {
    state = { ...state, lastDbAt: before.lastDbAt };    // no network: try the database call again on the next tick
  } finally {
    pumping = false;
  }
}

function options(m: TrackingMode): Location.LocationTaskOptions {
  return {
    accuracy: m === 'job' ? Location.Accuracy.High : Location.Accuracy.Balanced,
    timeInterval: m === 'job' ? 5_000 : 60_000,
    distanceInterval: 0,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: m === 'job' ? t.service.jobTitle : t.service.idleTitle,
      notificationBody: m === 'job' ? t.service.jobBody : t.service.idleBody,
      notificationColor: color.brand.purple900,
    },
  };
}

/** Start (or re-tune) the service. Throws when location permission is missing. */
export async function startTracking(next: TrackingMode): Promise<void> {
  const running = await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false);
  if (!running || mode !== next) await Location.startLocationUpdatesAsync(TASK, options(next));
  mode = next;
  timer ??= setInterval(() => { void pump(); }, PUMP_EVERY_MS);
  void pump();
}

export async function stopTracking(): Promise<void> {
  if (timer) { clearInterval(timer); timer = null; }
  mode = null;
  await setTrackedOrder(null);
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) {
    await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
  }
}

/** The acknowledged order whose customer should see this rider, or null when idle. */
export async function setTrackedOrder(id: string | null): Promise<void> {
  orderLoaded = true;
  if (orderId === id) return;
  orderId = id;
  state = freshState();
  if (!id && channel) { void sb().removeChannel(channel); channel = null; channelOrder = null; }
  if (id) await AsyncStorage.setItem(ORDER_KEY, id); else await AsyncStorage.removeItem(ORDER_KEY);
}

/** Called when a heartbeat learns the server has set the rider offline. */
export function onForcedOffline(cb: (() => void) | null): void { forcedOffline = cb; }

export const isTracking = () => Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false);

// ---------------------------------------------------------------- permissions
export async function locationAllowed(): Promise<{ foreground: boolean; background: boolean }> {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = fg.granted ? await Location.getBackgroundPermissionsAsync() : null;
  return { foreground: fg.granted, background: !!bg?.granted };
}
export const requestForegroundLocation = async () => (await Location.requestForegroundPermissionsAsync()).granted;
/** Android 11+: opens the system screen where the rider picks "Allow all the time". */
export const requestBackgroundLocation = async () => (await Location.requestBackgroundPermissionsAsync()).granted;
