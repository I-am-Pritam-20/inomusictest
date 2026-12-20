import { CONFIG } from './config';

export interface HttpInit {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}

async function timedFetch(url: string, init: HttpInit, headers: Record<string, string>): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? CONFIG.requestTimeoutMs);
  try {
    return await fetch(url, {
      method: init.method,
      headers,
      body: init.body,
      // 'omit' keeps RN's native cookie jar out of the picture. Without it,
      // OkHttp can silently replace our manual Cookie header with whatever
      // YouTube set on an earlier response — an on-device-only gotcha worth
      // keeping deterministic. (Android behaviour; verify on iOS if you ever ship it.)
      credentials: 'omit',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** For youtube.com / music.youtube.com calls: always carries the consent cookie. */
export function youtubeFetch(url: string, init: HttpInit = {}): Promise<Response> {
  return timedFetch(url, init, { Cookie: CONFIG.consentCookie, ...(init.headers ?? {}) });
}

/** For googlevideo.com stream URLs and anything else: no YouTube cookie. */
export function plainFetch(url: string, init: HttpInit = {}): Promise<Response> {
  return timedFetch(url, init, { ...(init.headers ?? {}) });
}
