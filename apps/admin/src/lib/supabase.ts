import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from './config';

let cached: SupabaseClient | null = null;

/**
 * Returns the browser Supabase client (anon key + RLS) or null when the
 * backend is not configured. The admin console never uses a service-role key:
 * every read and write is enforced by row-level security in PostgreSQL.
 */
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cached) {
    cached = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Separate storage key so admin sessions do not collide with the web app.
        storageKey: 'qrm-admin-auth',
      },
    });
  }
  return cached;
}
