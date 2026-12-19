import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

let cached: SupabaseClient | null = null;

/**
 * Returns the shared Supabase browser client, or null when the backend has not
 * been configured. The anon key is public and protected by Row Level Security.
 */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cached) {
    cached = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Use the implicit flow so invite and recovery links generated outside
        // this browser (Supabase dashboard / Admin API) work on any device.
        // PKCE requires a per-browser verifier and rejects those callback links.
        flowType: 'implicit',
      },
    });
  }
  return cached;
}
