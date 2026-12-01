import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import { createAuraClient, type AuraSupabaseClient } from '@aurago/shared';
import { env } from './env';

let client: AuraSupabaseClient | null = null;

/** Supabase client for the customer app (anon key + the user's session, kept in AsyncStorage). */
export function sb(): AuraSupabaseClient {
  if (!client) {
    client = createAuraClient(env, { storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage });
    // Refresh tokens only while the app is in the foreground (recommended for React Native).
    AppState.addEventListener('change', (state) => {
      if (state === 'active') client?.auth.startAutoRefresh();
      else client?.auth.stopAutoRefresh();
    });
  }
  return client;
}
