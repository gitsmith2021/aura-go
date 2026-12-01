'use client';
import { createAuraClient, type AuraSupabaseClient } from '@aurago/shared';
import { env } from './env';

let client: AuraSupabaseClient | null = null;

/** Browser Supabase client (anon key + the signed-in user's session). Data access is enforced by RLS. */
export function sb(): AuraSupabaseClient {
  client ??= createAuraClient(env, { detectSessionInUrl: false });
  return client;
}
