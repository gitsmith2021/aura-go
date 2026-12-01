import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.118.0';

const url = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

/** Service-role client. Server-side only — never returned to or used by apps. */
export const admin: SupabaseClient = createClient(url, serviceKey, { auth: { persistSession: false } });

/** The signed-in user behind the request's Authorization header, or null. */
export async function requireUser(req: Request): Promise<User | null> {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  const client = createClient(url, anonKey, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser();
  return error ? null : data.user;
}
