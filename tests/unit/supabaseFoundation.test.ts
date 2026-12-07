import { describe, expect, it } from 'vitest';
import { readSupabaseBrowserConfig } from '@/services/ecosystem/supabaseClient';

describe('isolated Supabase client configuration', () => {
  it('is disabled without configuration and rejects partial configuration', () => {
    expect(readSupabaseBrowserConfig({})).toBeNull();
    expect(() => readSupabaseBrowserConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co' })).toThrow();
  });
  it('accepts a public key over https and rejects insecure URLs and privileged keys', () => {
    const env = { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' };
    expect(readSupabaseBrowserConfig(env)).toEqual({ url: env.VITE_SUPABASE_URL, publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY });
    expect(() => readSupabaseBrowserConfig({ ...env, VITE_SUPABASE_URL: 'http://example.supabase.co' })).toThrow();
    expect(() => readSupabaseBrowserConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' })).toThrow();
    const token = `header.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`;
    expect(() => readSupabaseBrowserConfig({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: token })).toThrow();
  });
});
