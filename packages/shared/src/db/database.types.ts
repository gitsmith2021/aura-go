/**
 * Placeholder — regenerate after migrations change:
 *   pnpm db:types   (needs SUPABASE_PROJECT_ID and `supabase login`)
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type Database = {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
