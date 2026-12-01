/**
 * Placeholder until generated: `pnpm db:types` (needs SUPABASE_PROJECT_ID and `npx supabase login`).
 * While this is `any`, Supabase queries are untyped; apps keep their own row types in lib/types.ts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Database = any;
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
