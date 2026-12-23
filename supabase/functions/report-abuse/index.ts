import { corsHeaders, jsonResponse, clientIp, sha256Hex } from '../_shared/http.ts';
import { env, getAuthUser, serviceClient } from '../_shared/supabase.ts';
import { isValidLinkSlug, isValidShortCode } from '../_shared/redirect.ts';

const REASONS = new Set(['phishing', 'malware', 'spam', 'illegal', 'copyright', 'other']);
const MAX_DETAILS = 2000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);

  let payload: { shortCode?: unknown; reason?: unknown; details?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const rawToken = typeof payload.shortCode === 'string' ? payload.shortCode.trim() : '';
  const qrCode = isValidShortCode(rawToken) ? rawToken : '';
  const linkSlug = isValidLinkSlug(rawToken.toLowerCase()) ? rawToken.toLowerCase() : '';
  const reason = typeof payload.reason === 'string' ? payload.reason.trim().toLowerCase() : '';
  const details = typeof payload.details === 'string' ? payload.details.trim().slice(0, MAX_DETAILS) : '';

  if (!qrCode && !linkSlug) return jsonResponse({ error: 'invalid_code' }, 400);
  if (!REASONS.has(reason)) return jsonResponse({ error: 'invalid_reason' }, 400);

  try {
    const supabase = serviceClient();

    // Best-effort rate limiting per hashed IP (20 reports per hour).
    const ip = clientIp(req);
    const salt = env('RATE_LIMIT_SALT', 'qr-master-rate-limit');
    const day = new Date().toISOString().slice(0, 10);
    const bucket = `report:${await sha256Hex(`${ip}:${salt}:${day}`)}`;
    const { data: allowed } = await supabase.rpc('check_rate_limit', {
      p_bucket: bucket,
      p_limit: 20,
      p_window_seconds: 3600,
    });
    if (allowed === false) return jsonResponse({ error: 'rate_limited' }, 429);

    const authUser = await getAuthUser(req).catch(() => null);

    let qrId: string | null = null;
    if (qrCode) {
      const { data: qr } = await supabase
        .from('qr_codes')
        .select('id, status, short_code')
        .eq('short_code', qrCode)
        .eq('mode', 'dynamic')
        .maybeSingle();
      qrId = (qr as { id?: string } | null)?.id ?? null;
    }

    let linkId: string | null = null;
    if (!qrId && linkSlug) {
      const { data: link } = await supabase
        .from('short_links')
        .select('id, slug')
        .eq('slug', linkSlug)
        .maybeSingle();
      linkId = (link as { id?: string } | null)?.id ?? null;
    }

    const reportToken = qrCode || linkSlug;

    const { error: insertError } = await supabase.from('abuse_reports').insert({
      qr_id: qrId,
      short_code: reportToken,
      reporter_id: authUser?.id ?? null,
      reporter_email: authUser?.email ?? null,
      reason,
      details,
      status: 'open',
    });
    if (insertError) {
      console.error('abuse report insert error', insertError.message);
      return jsonResponse({ error: 'report_failed' }, 500);
    }

    // Auto-disable a code or short link once open reports reach the configured threshold.
    if (qrId || linkId) {
      const { data: settings } = await supabase
        .from('platform_settings')
        .select('abuse_auto_block_threshold')
        .eq('id', 1)
        .maybeSingle();
      const threshold = Math.max(1, Number(settings?.abuse_auto_block_threshold ?? 3) || 3);

      if (qrId) {
        const { count } = await supabase
          .from('abuse_reports')
          .select('id', { count: 'exact', head: true })
          .eq('qr_id', qrId)
          .eq('status', 'open');

        if ((count ?? 0) >= threshold) {
          const { error: disableError } = await supabase
            .from('qr_codes')
            .update({ status: 'disabled' })
            .eq('id', qrId)
            .neq('status', 'disabled');
          if (disableError) console.error('auto-disable error', disableError.message);
        }
      } else if (linkId) {
        const { count } = await supabase
          .from('abuse_reports')
          .select('id', { count: 'exact', head: true })
          .eq('short_code', linkSlug)
          .is('qr_id', null)
          .eq('status', 'open');

        if ((count ?? 0) >= threshold) {
          const { error: disableError } = await supabase
            .from('short_links')
            .update({ status: 'disabled' })
            .eq('id', linkId)
            .neq('status', 'disabled');
          if (disableError) console.error('auto-disable short link error', disableError.message);
        }
      }
    }

    // Do not reveal whether the short code exists (prevents enumeration).
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    console.error('report-abuse failure', error instanceof Error ? error.message : String(error));
    return jsonResponse({ error: 'server_error' }, 500);
  }
});
