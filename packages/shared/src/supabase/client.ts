import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import type { PublicEnv } from '../env';
import type { Database } from '../db/database.types';

export type AuraSupabaseClient = SupabaseClient<Database>;

type Options = {
  /** Mobile: pass expo-secure-store / AsyncStorage adapter. Web: omit (uses cookies via @supabase/ssr in the web app). */
  storage?: SupportedStorage;
  detectSessionInUrl?: boolean;
};

/** Single factory so every app creates the client the same way. Uses the anon key only. */
export function createAuraClient(env: PublicEnv, opts: Options = {}): AuraSupabaseClient {
  return createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: opts.storage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: opts.detectSessionInUrl ?? false,
    },
  });
}
