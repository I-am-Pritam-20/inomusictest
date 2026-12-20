import { extractCipherManifest, getPlayerJs } from './cipher';
import { CONFIG } from './config';
import { errMsg } from './format';
import { plainFetch } from './http';

export interface StreamProbe {
  status: number;
  ok: boolean; // 200/206 means the CDN will actually serve this URL to this device
  contentType?: string;
  contentRange?: string;
  ms: number;
}

export interface SpeedResult {
  bytes: number;
  ms: number;
  kbps: number;
}

export interface CheckLine {
  name: string;
  ok: boolean;
  detail: string;
}

function uaHeader(userAgent?: string): Record<string, string> {
  return userAgent ? { 'User-Agent': userAgent } : {};
}

/** Cheapest possible "will this URL play?" check: ask for 2 bytes. */
export async function probeStreamUrl(url: string, userAgent?: string): Promise<StreamProbe> {
  const t = Date.now();
  const res = await plainFetch(url, { headers: { Range: 'bytes=0-1', ...uaHeader(userAgent) }, timeoutMs: 15000 });
  await res.arrayBuffer(); // always consume the body so the connection is released
  return {
    status: res.status,
    ok: res.status === 200 || res.status === 206,
    contentType: res.headers.get('content-type') ?? undefined,
    contentRange: res.headers.get('content-range') ?? undefined,
    ms: Date.now() - t,
  };
}

/** Pulls 256 KB to see whether the CDN is throttling this URL. */
export async function speedTest(url: string, userAgent?: string, bytes = 262144): Promise<SpeedResult> {
  const t = Date.now();
  const res = await plainFetch(url, {
    headers: { Range: `bytes=0-${bytes - 1}`, ...uaHeader(userAgent) },
    timeoutMs: 30000,
  });
  if (res.status !== 200 && res.status !== 206) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const ms = Math.max(1, Date.now() - t);
  return { bytes: buf.byteLength, ms, kbps: Math.round((buf.byteLength * 8) / ms) };
}

/**
 * Answers the "does this JS engine support what the heavier paths need?"
 * questions that couldn't be settled without a real device.
 */
export function runRuntimeChecks(): CheckLine[] {
  const g = globalThis as Record<string, unknown>;
  const lines: CheckLine[] = [];

  const hermes = g.HermesInternal as { getRuntimeProperties?: () => Record<string, string> } | undefined;
  let hermesDetail = 'not Hermes (JSC or other engine)';
  if (hermes) {
    try {
      const props = hermes.getRuntimeProperties?.() ?? {};
      hermesDetail = `Hermes ${props['OSS Release Version'] ?? ''} bytecode ${props['Bytecode Version'] ?? '?'}`.trim();
    } catch {
      hermesDetail = 'Hermes';
    }
  }
  lines.push({ name: 'Engine', ok: true, detail: hermesDetail });

  try {
    const add = new Function('a', 'b', 'return a + b') as (a: number, b: number) => number;
    lines.push({ name: 'new Function()', ok: add(2, 3) === 5, detail: 'dynamic code runs (needed by BotGuard / player-JS execution)' });
  } catch (e) {
    lines.push({ name: 'new Function()', ok: false, detail: errMsg(e) });
  }

  try {
    const indirectEval = eval;
    lines.push({ name: 'eval()', ok: indirectEval('1 + 1') === 2, detail: 'indirect eval works' });
  } catch (e) {
    lines.push({ name: 'eval()', ok: false, detail: errMsg(e) });
  }

  lines.push({ name: 'AbortController', ok: typeof AbortController !== 'undefined', detail: 'request timeouts' });
  lines.push({ name: 'TextDecoder', ok: typeof g.TextDecoder !== 'undefined', detail: 'needed if protobuf bodies are ever decoded' });
  lines.push({ name: 'WebAssembly', ok: typeof g.WebAssembly !== 'undefined', detail: 'informational' });
  lines.push({ name: 'document / DOM', ok: typeof g.document !== 'undefined', detail: 'informational: BotGuard expects a browser-like global' });
  lines.push({ name: 'Array.prototype.at', ok: typeof Array.prototype.at === 'function', detail: 'core avoids it either way' });
  return lines;
}

/** The step that has been failing on servers: can THIS device fetch the player and parse its cipher? */
export async function probeIframeApi(): Promise<string> {
  const t = Date.now();
  try {
    const { js, version } = await getPlayerJs();
    const extracted = extractCipherManifest(js, CONFIG.cipherPatterns);
    const fetchMs = Date.now() - t;
    if (extracted.manifest) {
      return `OK in ${fetchMs}ms: player ${version}, base.js ${Math.round(js.length / 1024)} KB, cipher ${extracted.manifest.operations.length} ops`;
    }
    return `iframe_api OK in ${fetchMs}ms (player ${version}, ${Math.round(js.length / 1024)} KB) but cipher extraction failed at "${extracted.failedAt}". ${(extracted.hint ?? '').slice(0, 160)}`;
  } catch (e) {
    return `FAILED after ${Date.now() - t}ms: ${errMsg(e)}`;
  }
}
