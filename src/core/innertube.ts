import { CONFIG } from './config';
import { youtubeFetch } from './http';
import { log } from './log';
import { errMsg } from './format';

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
    thumbnail?: { thumbnails?: Array<{ url: string; width: number; height: number }> };
  };
  streamingData?: {
    expiresInSeconds?: string;
    formats?: InnertubeFormat[];
    adaptiveFormats?: InnertubeFormat[];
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

async function callPlayer(body: unknown, userAgent?: string): Promise<PlayerResponse> {
  const res = await youtubeFetch(`https://www.youtube.com/youtubei/v1/player?key=${CONFIG.innertubeKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(userAgent ? { 'User-Agent': userAgent } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`InnerTube /player returned HTTP ${res.status}`);
  return (await res.json()) as PlayerResponse;
}

/** Tier 1: impersonate the Oculus Quest YouTube VR app. No PO token, no cipher. */
export async function fetchAndroidVrPlayer(videoId: string): Promise<PlayerResponse> {
  const visitorData = await resolveVisitorData();
  const c = CONFIG.androidVr;
  return callPlayer(
    {
      videoId,
      contentCheckOk: true,
      context: {
        client: {
          clientName: 'ANDROID_VR',
          clientVersion: c.clientVersion,
          deviceMake: c.deviceMake,
          deviceModel: c.deviceModel,
          osName: c.osName,
          osVersion: c.osVersion,
          platform: 'MOBILE',
          ...(visitorData ? { visitorData } : {}),
          hl: CONFIG.hl,
          gl: CONFIG.gl,
          utcOffsetMinutes: 0,
        },
      },
    },
    c.userAgent,
  );
}

/** Tier 2: embedded TV client (age-restricted content). Formats may be ciphered. */
export async function fetchEmbeddedPlayer(videoId: string, signatureTimestamp?: string): Promise<PlayerResponse> {
  const visitorData = await resolveVisitorData();
  return callPlayer({
    videoId,
    context: {
      client: {
        clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
        clientVersion: CONFIG.tvEmbedded.clientVersion,
        ...(visitorData ? { visitorData } : {}),
        hl: CONFIG.hl,
        gl: CONFIG.gl,
        utcOffsetMinutes: 0,
      },
      thirdParty: { embedUrl: 'https://www.youtube.com' },
    },
    ...(signatureTimestamp
      ? { playbackContext: { contentPlaybackContext: { signatureTimestamp } } }
      : {}),
  });
}
