import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** Public browser configuration only. Never pass a service-role or secret key. */
export interface SupabaseBrowserConfig {
  url: string;
  publishableKey: string;
}

/** Returns null when not configured. Does not create projects or modify the database. */
export function readSupabaseBrowserConfig(
  env: Record<string, string | undefined> = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {},
): SupabaseBrowserConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url && !publishableKey) return null;
  if (!url || !publishableKey) throw new Error('Both Supabase URL and publishable key are required.');
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error('Invalid Supabase URL.'); }
  const localHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if ((parsed.protocol !== 'https:' && !localHttp) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Supabase URL must be an HTTPS project URL without credentials, query or fragment.');
  }
  if (publishableKey.startsWith('sb_secret_')) throw new Error('A Supabase secret key must never be used in the browser.');
  // Legacy JWT service-role keys are also privileged. This is a guard, not JWT verification.
  if (publishableKey.split('.').length === 3) {
    try {
      const payload = JSON.parse(atob(publishableKey.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role === 'service_role' || payload.role === 'supabase_admin') {
        throw new Error('A privileged Supabase key must never be used in the browser.');
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('A privileged')) throw error;
    }
  }
  return { url, publishableKey };
}

let client: SupabaseClient | null = null;

/** Lazily create a single browser client. Not connected to the active account provider yet. */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (client) return client;
  const config = readSupabaseBrowserConfig();
  if (!config) return null;
  client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}
