import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAuraClient, type AuraSupabaseClient } from '@aurago/shared';
import { env } from './env';

let client: AuraSupabaseClient | null = null;

/**
 * Supabase client for the rider app (anon key + the rider's session, kept in AsyncStorage).
 * Unlike the customer app, token refresh is NOT paused in the background: the location service keeps
 * working with the screen off for longer than a token lives (1 hour).
 */
export function sb(): AuraSupabaseClient {
  if (!client) client = createAuraClient(env, { storage: AsyncStorage });
  return client;
}

/** A valid access token (refreshed when it is about to expire), or null when signed out. */
export async function freshAccessToken(): Promise<string | null> {
  const { data } = await sb().auth.getSession();
  return data.session?.access_token ?? null;
}
