import { describe, expect, it } from 'vitest';
import { parsePublicEnv } from './env';

describe('parsePublicEnv', () => {
  it('accepts valid config', () => {
    const env = parsePublicEnv({ supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'a'.repeat(40) });
    expect(env.appEnv).toBe('staging');
  });
  it('throws a readable error when missing', () => {
    expect(() => parsePublicEnv({})).toThrow(/supabaseUrl/);
  });
});
