import type { ClientVariant } from './clients';
import { ANDROID_VR_SPIKE, TV_EMBEDDED } from './clients';
import { CONFIG } from './config';
import { errMsg } from './format';
import { youtubeFetch } from './http';
import { log } from './log';

export interface InnertubeFormat {
  itag: number;
  url?: string;
  signatureCipher?: string;
  cipher?: string;
  mimeType: string;
  bitrate: number;
  averageBitrate?: number;
  contentLength?: string;
  audioQuality?: string;
  audioSampleRate?: string;
  quality?: string;
  qualityLabel?: string;
  approxDurationMs?: string;
  audioTrack?: { id?: string; displayName?: string; audioIsDefault?: boolean };
}

export interface PlayerResponse {
  playabilityStatus?: { status?: string; reason?: string };
  videoDetails?: {
    videoId?: string;
    title?: string;
    author?: string;
    lengthSeconds?: string;
  };
  streamingData?: {
    expiresInSeconds?: string;
    formats?: InnertubeFormat[];
    adaptiveFormats?: InnertubeFormat[];
    serverAbrStreamingUrl?: string; // present when YouTube only offers SABR streaming
  };
}

let visitorDataCache: string | undefined;

export async function resolveVisitorData(): Promise<string | undefined> {
  if (visitorDataCache) return visitorDataCache;
  try {
    const res = await youtubeFetch('https://www.youtube.com/sw.js_data', {
      headers: { 'User-Agent': CONFIG.visitorDataUserAgent, Accept: 'application/json' },
    });
    let text = await res.text();
    if (text.startsWith(")]}'")) text = text.slice(4); // strip XSSI protection prefix
    const value = JSON.parse(text)?.[0]?.[2]?.[0]?.[0]?.[13];
    if (typeof value === 'string' && value) {
      visitorDataCache = value;
      return value;
    }
    log('visitorData: unexpected sw.js_data shape, continuing without it');
  } catch (e) {
    log(`visitorData failed (${errMsg(e)}), continuing without it`);
  }
  return undefined;
}

export function buildPlayerBody(
  variant: ClientVariant,
  videoId: string,
  visitorData?: string,
  signatureTimestamp?: string,
): Record<string, unknown> {
  return {
    videoId,
    ...variant.bodyExtras,
    context: {
      client: {
        clientName: variant.clientName,
        clientVersion: variant.clientVersion,
        ...variant.context,
        ...(visitorData ? { visitorData } : {}),
        hl: CONFIG.hl,
        gl: CONFIG.gl,
        utcOffsetMinutes: 0,
      },
      ...(variant.thirdPartyEmbed ? { thirdParty: { embedUrl: 'https://www.youtube.com' } } : {}),
    },
    ...(signatureTimestamp ? { playbackContext: { contentPlaybackContext: { signatureTimestamp } } } : {}),
  };
}

/**
 * clientHeaders=true adds the four headers yt-dlp sends on every InnerTube
 * call (client name/version, Origin, visitor id). The spike's original
 * requests omitted them; whether that matters is one of the experiments.
 */
export function buildHeaders(
  variant: ClientVariant,
  visitorData: string | undefined,
  clientHeaders: boolean,
): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (variant.userAgent) headers['User-Agent'] = variant.userAgent;
  if (clientHeaders) {
    headers['X-YouTube-Client-Name'] = String(variant.clientNameId);
    headers['X-YouTube-Client-Version'] = variant.clientVersion;
    headers.Origin = 'https://www.youtube.com';
    if (visitorData) headers['X-Goog-Visitor-Id'] = visitorData;
  }
  return headers;
}

export interface PlayerRequestOptions {
  visitorData?: string;
  signatureTimestamp?: string;
  clientHeaders?: boolean;
}

export async function requestPlayer(
  variant: ClientVariant,
  videoId: string,
  opts: PlayerRequestOptions = {},
): Promise<PlayerResponse> {
  const res = await youtubeFetch(`https://www.youtube.com/youtubei/v1/player?key=${CONFIG.innertubeKey}`, {
    method: 'POST',
    headers: buildHeaders(variant, opts.visitorData, opts.clientHeaders ?? false),
    body: JSON.stringify(buildPlayerBody(variant, videoId, opts.visitorData, opts.signatureTimestamp)),
  });
  if (!res.ok) throw new Error(`InnerTube /player returned HTTP ${res.status}`);
  return (await res.json()) as PlayerResponse;
}

/** Tier 1: impersonate the Oculus Quest YouTube VR app. No PO token, no cipher. */
export async function fetchAndroidVrPlayer(videoId: string, clientHeaders = false): Promise<PlayerResponse> {
  const visitorData = await resolveVisitorData();
  return requestPlayer(ANDROID_VR_SPIKE, videoId, { visitorData, clientHeaders });
}

/** Tier 2: embedded TV client (age-restricted content). Formats may be ciphered. */
export async function fetchEmbeddedPlayer(
  videoId: string,
  signatureTimestamp?: string,
  clientHeaders = false,
): Promise<PlayerResponse> {
  const visitorData = await resolveVisitorData();
  return requestPlayer(TV_EMBEDDED, videoId, { visitorData, signatureTimestamp, clientHeaders });
}
