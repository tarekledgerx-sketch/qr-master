export interface UserAgentInfo {
  device: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  browser: string;
  os: string;
}

/**
 * Lightweight, privacy-preserving UA classification. We only keep coarse
 * categories (no raw user agent stored in the database).
 */
export function classifyUserAgent(ua: string | null): UserAgentInfo {
  if (!ua) return { device: 'unknown', browser: 'unknown', os: 'unknown' };

  let device: UserAgentInfo['device'] = 'desktop';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    device = 'tablet';
  } else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)) {
    device = 'mobile';
  } else if (/bot|crawler|spider|curl|wget|python|headless/i.test(ua)) {
    device = 'unknown';
  }

  let browser = 'unknown';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/Chrome\/|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\/|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/bot|crawler|spider/i.test(ua)) browser = 'Bot';

  let os = 'unknown';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return { device, browser, os };
}

/** Keeps referrer hostnames only (never full URLs with query strings). */
export function referrerHost(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.hostname.slice(0, 120);
  } catch {
    return null;
  }
}
