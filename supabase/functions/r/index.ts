import { evaluateRedirect, isValidLinkSlug, isValidShortCode, sanitizeRedirectTarget, type RedirectRecord, type RedirectStatus } from '../_shared/redirect.ts';
import { escapeHtml, htmlResponse, jsonResponse, clientIp, sha256Hex, corsHeaders } from '../_shared/http.ts';
import { env, serviceClient } from '../_shared/supabase.ts';
import { classifyUserAgent, referrerHost } from '../_shared/user-agent.ts';

type PageStatus = Exclude<RedirectStatus, 'ok'> | 'maintenance';

const STATUS_COPY: Record<PageStatus, { title: string; body: string; tone: string }> = {
  maintenance: {
    title: 'QR Master is under maintenance',
    body: 'Dynamic QR redirects are temporarily paused while we perform maintenance. Please try again shortly.',
    tone: '#2563eb',
  },
  not_found: {
    title: 'Link not found',
    body: 'This short link does not exist or is no longer available.',
    tone: '#64748b',
  },
  paused: {
    title: 'This QR code is paused',
    body: 'The owner has temporarily paused this dynamic QR code. Please try again later.',
    tone: '#d97706',
  },
  scheduled: {
    title: 'This QR code is not active yet',
    body: 'The owner scheduled this QR code to start later.',
    tone: '#2563eb',
  },
  expired: {
    title: 'This QR code has expired',
    body: 'The owner set an end date for this dynamic QR code.',
    tone: '#d97706',
  },
  disabled: {
    title: 'This QR code was disabled',
    body: 'It was disabled for violating our policies or because of repeated abuse reports.',
    tone: '#dc2626',
  },
  blocked: {
    title: 'This destination was blocked',
    body: 'For your safety, QR Master refused to redirect to an unsafe or invalid destination.',
    tone: '#dc2626',
  },
};

function renderPage(status: PageStatus, code: string, appUrl: string): string {
  const copy = STATUS_COPY[status];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${escapeHtml(copy.title)} · QR Master</title>
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
    background: radial-gradient(1000px 500px at 50% -10%, rgba(99,102,241,.18), transparent), #f8fafc; color: #0f172a; }
  @media (prefers-color-scheme: dark) { body { background: radial-gradient(1000px 500px at 50% -10%, rgba(99,102,241,.22), transparent), #0b1020; color: #e2e8f0; } }
  main { width: 100%; max-width: 440px; background: color-mix(in srgb, Canvas 92%, transparent);
    border: 1px solid rgba(148,163,184,.28); border-radius: 24px; padding: 36px 28px; text-align: center;
    box-shadow: 0 24px 70px -30px rgba(15,23,42,.45); }
  .dot { width: 56px; height: 56px; border-radius: 18px; margin: 0 auto 18px; display: grid; place-items: center;
    background: color-mix(in srgb, ${copy.tone} 16%, transparent); }
  .dot::before { content: ""; width: 14px; height: 14px; border-radius: 50%; background: ${copy.tone}; }
  h1 { font-size: 22px; margin: 0 0 8px; letter-spacing: -0.02em; }
  p { margin: 0; line-height: 1.6; opacity: .78; font-size: 14px; }
  .code { margin-top: 22px; display: inline-block; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px; padding: 6px 10px; border-radius: 999px; border: 1px solid rgba(148,163,184,.35); opacity: .8; }
  a { display: inline-block; margin-top: 22px; color: #6366f1; font-weight: 600; text-decoration: none; font-size: 14px; }
</style>
</head>
<body>
  <main>
    <div class="dot" aria-hidden="true"></div>
    <h1>${escapeHtml(copy.title)}</h1>
    <p>${escapeHtml(copy.body)}</p>
    ${code ? `<div class="code">${escapeHtml(code)}</div>` : ''}
    <div><a href="${escapeHtml(appUrl)}">Go to QR Master</a></div>
  </main>
</body>
</html>`;
}

function wantsJson(req: Request): boolean {
  const url = new URL(req.url);
  if (url.searchParams.get('format') === 'json') return true;
  const accept = req.headers.get('Accept') ?? '';
  return accept.includes('application/json') && !accept.includes('text/html');
}

function extractCode(req: Request): string {
  const url = new URL(req.url);
  const segments = url.pathname.split('/').filter(Boolean);
  const idx = segments.lastIndexOf('r');
  const fromPath = idx >= 0 && segments[idx + 1] ? segments[idx + 1]! : '';
  return decodeURIComponent(fromPath || url.searchParams.get('code') || url.searchParams.get('c') || '').trim();
}

function countryFromHeaders(req: Request): { country: string | null; region: string | null } {
  const rawCountry =
    req.headers.get('x-vercel-ip-country') ??
    req.headers.get('cf-ipcountry') ??
    req.headers.get('x-country-code') ??
    req.headers.get('x-appengine-country') ??
    '';
  const country = /^[A-Za-z]{2}$/.test(rawCountry) ? rawCountry.toUpperCase() : null;
  const rawRegion = req.headers.get('x-vercel-ip-country-region') ?? req.headers.get('x-region') ?? '';
  const region = rawRegion ? rawRegion.replace(/[^A-Za-z0-9 -]/g, '').slice(0, 64) || null : null;
  return { country, region };
}

async function loadPlatformSettings(): Promise<{ maintenance: boolean; rateLimit: number }> {
  try {
    const supabase = serviceClient();
    const { data: settings } = await supabase
      .from('platform_settings')
      .select('maintenance_mode, scan_rate_limit_per_minute')
      .eq('id', 1)
      .maybeSingle();
    return {
      maintenance: Boolean(settings?.maintenance_mode),
      rateLimit: Number(settings?.scan_rate_limit_per_minute ?? 120) || 120,
    };
  } catch {
    return { maintenance: false, rateLimit: 120 };
  }
}

async function checkRateLimit(req: Request, limit: number): Promise<boolean> {
  const ip = clientIp(req);
  const salt = env('RATE_LIMIT_SALT', 'qr-master-rate-limit');
  const day = new Date().toISOString().slice(0, 10);
  const bucket = `r:${await sha256Hex(`${ip}:${salt}:${day}`)}`;
  try {
    const supabase = serviceClient();
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_bucket: bucket,
      p_limit: limit,
      p_window_seconds: 60,
    });
    if (error) return true; // fail open for redirect availability
    return data !== false;
  } catch {
    return true;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return jsonResponse({ status: 'method_not_allowed' }, 405);
  }

  const json = wantsJson(req);
  const appUrl = env('APP_URL', 'https://tarekledgerx-sketch.github.io/qr-master').replace(/\/+$/, '');

  const platform = await loadPlatformSettings();
  if (platform.maintenance) {
    if (json) return jsonResponse({ status: 'maintenance' }, 503);
    return htmlResponse(renderPage('maintenance', '', appUrl), 503, { 'Retry-After': '120' });
  }

  const requested = extractCode(req);
  const qrCode = isValidShortCode(requested) ? requested : '';
  const linkSlug = isValidLinkSlug(requested.toLowerCase()) ? requested.toLowerCase() : '';

  if (!(await checkRateLimit(req, platform.rateLimit))) {
    if (json) return jsonResponse({ status: 'rate_limited' }, 429);
    return htmlResponse(renderPage('blocked', '', appUrl).replace('This destination was blocked', 'Too many requests'), 429, {
      'Retry-After': '60',
    });
  }

  if (!qrCode && !linkSlug) {
    if (json) return jsonResponse({ status: 'not_found' }, 404);
    return htmlResponse(renderPage('not_found', '', appUrl), 404);
  }

  try {
    const supabase = serviceClient();
    type QrRow = {
      id: string;
      payload: string;
      mode: string;
      status: string;
      archived: boolean;
      starts_at: string | null;
      expires_at: string | null;
      short_code: string | null;
    };
    type LinkRow = {
      slug: string;
      destination: string;
      status: string;
    };

    let qrRow: QrRow | null = null;
    let linkRow: LinkRow | null = null;

    if (qrCode) {
      const { data, error } = await supabase
        .from('qr_codes')
        .select('id, payload, mode, status, archived, starts_at, expires_at, short_code')
        .eq('short_code', qrCode)
        .eq('mode', 'dynamic')
        .maybeSingle();

      if (error) {
        console.error('redirect lookup error', error.message);
        if (json) return jsonResponse({ status: 'error' }, 500);
        return htmlResponse(renderPage('blocked', requested, appUrl), 500);
      }
      qrRow = data as QrRow | null;
    }

    // Custom short links share the /r/<token> namespace with dynamic QR codes.
    // QR codes are matched case-sensitively first; aliases are lower-case.
    if (!qrRow && linkSlug) {
      const { data, error } = await supabase
        .from('short_links')
        .select('slug, destination, status')
        .eq('slug', linkSlug)
        .maybeSingle();

      if (error) {
        console.error('short link lookup error', error.message);
        if (json) return jsonResponse({ status: 'error' }, 500);
        return htmlResponse(renderPage('blocked', linkSlug, appUrl), 500);
      }
      linkRow = data as LinkRow | null;
    }

    const record: RedirectRecord | null = qrRow
      ? {
          payload: qrRow.payload,
          mode: qrRow.mode,
          status: qrRow.status,
          archived: Boolean(qrRow.archived),
          startsAt: qrRow.starts_at,
          expiresAt: qrRow.expires_at,
          shortCode: qrRow.short_code,
        }
      : linkRow
        ? {
            payload: linkRow.destination,
            mode: 'dynamic',
            status: linkRow.status,
            archived: false,
            startsAt: null,
            expiresAt: null,
            shortCode: linkRow.slug,
          }
        : null;

    const shownCode = qrRow?.short_code ?? linkRow?.slug ?? requested;
    const evaluation = evaluateRedirect(record, new Date());

    if (evaluation.status === 'ok' && evaluation.destination) {
      // Record a privacy-preserving scan event for dynamic QR codes only
      // (coarse categories only). Custom short links do not track clicks.
      if (qrRow) {
        const ua = classifyUserAgent(req.headers.get('user-agent'));
        const { country, region } = countryFromHeaders(req);
        const referrer = referrerHost(req.headers.get('referer'));
        const { error: scanError } = await supabase.from('qr_scans').insert({
          qr_id: qrRow.id,
          device: ua.device,
          browser: ua.browser,
          os: ua.os,
          country,
          region,
          referrer,
        });
        if (scanError) console.error('scan insert error', scanError.message);
      }

      if (json) {
        return jsonResponse({ status: 'ok', destination: evaluation.destination }, 200);
      }

      // Re-validate right before issuing the redirect (defence in depth).
      const safe = sanitizeRedirectTarget(evaluation.destination);
      if (!safe) {
        return htmlResponse(renderPage('blocked', shownCode, appUrl), 410);
      }
      return new Response(null, {
        status: 302,
        headers: {
          Location: safe,
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const failureStatus = evaluation.status === 'ok' ? 'blocked' : evaluation.status;
    if (json) {
      return jsonResponse({ status: failureStatus }, evaluation.status === 'ok' ? 410 : evaluation.httpStatus);
    }
    return htmlResponse(renderPage(failureStatus, shownCode, appUrl), evaluation.status === 'ok' ? 410 : evaluation.httpStatus);
  } catch (error) {
    console.error('redirect function failure', error instanceof Error ? error.message : String(error));
    if (json) return jsonResponse({ status: 'error' }, 500);
    return htmlResponse(renderPage('blocked', linkSlug || qrCode, appUrl), 500);
  }
});
