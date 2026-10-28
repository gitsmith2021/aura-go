import { parsePublicEnv } from '@aurago/shared';

// EXPO_PUBLIC_* must be read with static property access so Metro can inline them.
export const env = parsePublicEnv({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});
