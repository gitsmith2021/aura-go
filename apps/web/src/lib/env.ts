import { parsePublicEnv } from '@aurago/shared';

export const env = parsePublicEnv({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  appEnv: process.env.NEXT_PUBLIC_APP_ENV,
});
