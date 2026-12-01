import { z } from 'zod';

/** Public (client-safe) config. The service-role key never belongs here — Edge Functions only. */
export const publicEnvSchema = z.object({
  supabaseUrl: z.string().url(),
  supabaseAnonKey: z.string().min(20),
  appEnv: z.enum(['staging', 'production']).default('staging'),
});
export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  const result = publicEnvSchema.safeParse({
    supabaseUrl: raw.supabaseUrl,
    supabaseAnonKey: raw.supabaseAnonKey,
    appEnv: raw.appEnv,
  });
  if (!result.success) {
    const fields = result.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Missing or invalid public env: ${fields}. Copy .env.example to .env and fill it in.`);
  }
  return result.data;
}
