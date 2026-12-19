import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export function env(name: string, fallback = ''): string {
  return Deno.env.get(name) ?? fallback;
}

export function serviceClient(): SupabaseClient {
  const url = env('SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('missing_supabase_service_env');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Resolves the authenticated user from an Authorization bearer token. */
export async function getAuthUser(
  req: Request,
): Promise<{ id: string; email?: string } | null> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const url = env('SUPABASE_URL');
  const anon = env('SUPABASE_ANON_KEY');
  if (!url || !anon) return null;
  const client = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? undefined };
}

export interface ProfileRow {
  id: string;
  email: string;
  role: string;
  status: string;
}

export async function getProfile(client: SupabaseClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await client
    .from('profiles')
    .select('id, email, role, status')
    .eq('id', userId)
    .maybeSingle();
  if (error) return null;
  return (data as ProfileRow | null) ?? null;
}
