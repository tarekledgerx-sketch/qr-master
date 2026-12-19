'use client';

import * as React from 'react';

/** Query params from `window.location.search`, available after mount. */
export function useQueryParams(): URLSearchParams | null {
  const [params, setParams] = React.useState<URLSearchParams | null>(null);
  React.useEffect(() => {
    setParams(new URLSearchParams(window.location.search));
  }, []);
  return params;
}

export function useQueryParam(key: string): string | null {
  const params = useQueryParams();
  return params ? params.get(key) : null;
}

/**
 * Only allows same-site relative paths as post-login redirect targets,
 * preventing open-redirect abuse via `?next=https://evil.example`.
 */
export function safeNextPath(value: string | null | undefined, fallback = '/dashboard'): string {
  if (!value) return fallback;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!decoded.startsWith('/') || decoded.startsWith('//') || decoded.startsWith('/\\')) return fallback;
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(decoded)) return fallback;
  return decoded;
}
