/**
 * Static mobile configuration.
 *
 * The mobile app is an offline-first companion: QR generation, scanning and
 * history work without an account. Dynamic QR management, analytics and billing
 * live in the web app (which needs the Supabase backend), so we only link to it.
 */
export const APP_VERSION = '0.1.0';

export const WEB_APP_URL = (
  process.env.EXPO_PUBLIC_WEB_URL ?? 'https://tarekledgerx-sketch.github.io/qr-master/'
).replace(/\/+$/, '');

export const HISTORY_LIMIT = 100;
