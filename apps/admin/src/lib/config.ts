/**
 * Build-time public configuration for the admin console.
 * Only `NEXT_PUBLIC_*` values are available in the browser bundle. No secret
 * (service-role key, Stripe secret) is ever referenced here.
 */

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const SUPABASE_URL = supabaseUrl;
export const SUPABASE_ANON_KEY = supabaseAnonKey;
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://tarekledgerx-sketch.github.io/qr-master';
export const SITE_URL = rawSiteUrl.replace(/\/+$/, '');

/** Public web app entry point (used for "back to app" and sign-up links). */
export const WEB_APP_URL = `${SITE_URL}/`;
export const WEB_APP_LOGIN_URL = `${SITE_URL}/login/`;
