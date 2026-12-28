import { CONFIG } from './config';
import { decipherSignature, extractCipherManifest, getPlayerJs, type CipherManifest } from './cipher';
import { errMsg } from './format';
import {
  fetchAndroidVrPlayer,
  fetchEmbeddedPlayer,
  type InnertubeFormat,
  type PlayerResponse,
} from './innertube';
import { log } from './log';
import { parseQuery, setQueryParam, urlParams } from './query';

export type Tier = 'ANDROID_VR' | 'TV_EMBEDDED';
export type AudioPreference = 'm4a' | 'webm';

export interface Attempt {
  tier: Tier;
  ok: boolean;
  playability?: string;
  reason?: string;
  note?: string;
  ms: number;
}

export interface StreamInfo {
  url: string;
  mimeType: string;
  itag: number;
  bitrate: number;
  contentLength?: number;
  audioQuality?: string;
  muxed: boolean; // true = fell back to an audio+video file because no audio-only format was usable
  tier: Tier;
  expiresAt?: number; // epoch ms
}

/** What YouTube itself recorded about this request, read back from the URL. */
export interface UrlDebugParams {
  ip?: string; // the address YouTube saw — should be THIS device's IP
  expire?: string;
  client?: string; // "c" param
  mime?: string;
  clen?: string;
  hasN: boolean; // "n" present => throttling challenge may apply
  ratebypass?: string;
}

export interface ResolvedTrack {
  videoId: string;
  title: string;
  author: string;
  durationSeconds?: number;
  thumbnail: string;
  stream: StreamInfo;
  urlParams: UrlDebugParams;
  attempts: Attempt[];
  totalMs: number;
  resolvedAt: number;
}

export interface ResolveOptions {
  prefer: AudioPreference;
  clientHeaders?: boolean; // add yt-dlp-style X-YouTube-Client-* / Origin / visitor headers
}

export type ResolveFailure = Error & { attempts: Attempt[] };

export function isResolveFailure(e: unknown): e is ResolveFailure {
  return e instanceof Error && Array.isArray((e as Partial<ResolveFailure>).attempts);
}

function makeFailure(message: string, attempts: Attempt[]): ResolveFailure {
  const err = new Error(message) as ResolveFailure;
  err.attempts = attempts;
  return err;
}

// ---------------------------------------------------------------- formats ---

function withDirectUrl(format: InnertubeFormat, manifest: CipherManifest | null): InnertubeFormat {
  if (format.url) return format;
  const cipher = format.signatureCipher ?? format.cipher;
  if (!cipher || !manifest) return format;
  const params = parseQuery(cipher);
  if (!params.url || !params.s) return format;
  const deciphered = decipherSignature(manifest, params.s);
  return { ...format, url: setQueryParam(params.url, params.sp || 'sig', deciphered) };
}

function pickAudio(formats: InnertubeFormat[], prefer: AudioPreference): InnertubeFormat | undefined {
  let audio = formats.filter((f) => f.mimeType?.startsWith('audio/') && f.url);
  if (!audio.length) return undefined;

  // Videos with dubbed tracks list several audio tracks; stay on the original.
  const defaults = audio.filter((f) => f.audioTrack === undefined || f.audioTrack.audioIsDefault !== false);
  if (defaults.length) audio = defaults;

  const preferredMime = prefer === 'm4a' ? 'audio/mp4' : 'audio/webm';
  const preferred = audio.filter((f) => f.mimeType.startsWith(preferredMime));
  const pool = preferred.length ? preferred : audio;
  return [...pool].sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];
}

function pickMuxed(formats: InnertubeFormat[]): InnertubeFormat | undefined {
  const muxed = formats.filter((f) => f.url && f.mimeType?.startsWith('video/mp4') && f.audioQuality);
  // Smallest file first: we only want the sound.
  return [...muxed].sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0))[0];
}

function toUrlDebug(url: string): UrlDebugParams {
  const p = urlParams(url);
  return {
    ip: p.ip,
    expire: p.expire,
    client: p.c,
    mime: p.mime,
    clen: p.clen,
    hasN: p.n !== undefined,
    ratebypass: p.ratebypass,
  };
}

function buildStream(
  response: PlayerResponse,
  tier: Tier,
  prefer: AudioPreference,
  manifest: CipherManifest | null,
): StreamInfo | undefined {
  const sd = response.streamingData;
  if (!sd) return undefined;

  const adaptive = (sd.adaptiveFormats ?? []).map((f) => withDirectUrl(f, manifest));
  const muxedList = (sd.formats ?? []).map((f) => withDirectUrl(f, manifest));

  let chosen = pickAudio(adaptive, prefer);
  let muxed = false;
  if (!chosen) {
    chosen = pickAudio(muxedList, prefer) ?? pickMuxed(muxedList);
    muxed = chosen !== undefined;
  }
  if (!chosen?.url) return undefined;

  const expireParam = Number(urlParams(chosen.url).expire);
  const expiresAt = Number.isFinite(expireParam) && expireParam > 0
    ? expireParam * 1000
    : sd.expiresInSeconds
      ? Date.now() + Number(sd.expiresInSeconds) * 1000
      : undefined;

  return {
    url: chosen.url,
    mimeType: chosen.mimeType,
    itag: chosen.itag,
    bitrate: chosen.bitrate,
    contentLength: chosen.contentLength ? Number(chosen.contentLength) : undefined,
    audioQuality: chosen.audioQuality,
    muxed,
    tier,
    expiresAt,
  };
}

// ------------------------------------------------------------------ tiers ---

interface Candidate {
  response: PlayerResponse;
  stream: StreamInfo;
}

async function attemptAndroidVr(
  videoId: string,
  prefer: AudioPreference,
  attempts: Attempt[],
  clientHeaders: boolean,
): Promise<Candidate | undefined> {
  const t = Date.now();
  try {
    const response = await fetchAndroidVrPlayer(videoId, clientHeaders);
    const playability = response.playabilityStatus?.status;
    if (playability !== 'OK') {
      attempts.push({
        tier: 'ANDROID_VR',
        ok: false,
        playability,
        reason: response.playabilityStatus?.reason,
        note: `raw playabilityStatus: ${JSON.stringify(response.playabilityStatus).slice(0, 300)}`,
        ms: Date.now() - t,
      });
      return undefined;
    }
    const stream = buildStream(response, 'ANDROID_VR', prefer, null);
    if (!stream) {
      attempts.push({
        tier: 'ANDROID_VR',
        ok: false,
        playability,
        note: 'playable, but no usable audio URL in the response',
        ms: Date.now() - t,
      });
      return undefined;
    }
    attempts.push({ tier: 'ANDROID_VR', ok: true, playability, ms: Date.now() - t });
    return { response, stream };
  } catch (e) {
    attempts.push({ tier: 'ANDROID_VR', ok: false, note: errMsg(e), ms: Date.now() - t });
    return undefined;
  }
}

async function attemptEmbedded(
  videoId: string,
  prefer: AudioPreference,
  attempts: Attempt[],
  clientHeaders: boolean,
): Promise<Candidate | undefined> {
  const t = Date.now();
  const notes: string[] = [];
  let manifest: CipherManifest | null = null;

  try {
    const { js, version } = await getPlayerJs();
    const extracted = extractCipherManifest(js, CONFIG.cipherPatterns);
    if (extracted.manifest) {
      manifest = extracted.manifest;
      notes.push(`cipher ok (player ${version}, ${manifest.operations.length} ops)`);
    } else {
      notes.push(`cipher failed at ${extracted.failedAt} (player ${version})`);
    }
  } catch (e) {
    notes.push(`player.js: ${errMsg(e)}`);
  }

  try {
    const response = await fetchEmbeddedPlayer(videoId, manifest?.signatureTimestamp, clientHeaders);
    const playability = response.playabilityStatus?.status;
    if (playability !== 'OK') {
      attempts.push({
        tier: 'TV_EMBEDDED',
        ok: false,
        playability,
        reason: response.playabilityStatus?.reason,
        note: notes.join('; '),
        ms: Date.now() - t,
      });
      return undefined;
    }
    const stream = buildStream(response, 'TV_EMBEDDED', prefer, manifest);
    if (!stream) {
      attempts.push({
        tier: 'TV_EMBEDDED',
        ok: false,
        playability,
        note: `${notes.join('; ')}; no usable audio URL (ciphered formats need a working cipher)`,
        ms: Date.now() - t,
      });
      return undefined;
    }
    attempts.push({ tier: 'TV_EMBEDDED', ok: true, playability, note: notes.join('; '), ms: Date.now() - t });
    return { response, stream };
  } catch (e) {
    attempts.push({ tier: 'TV_EMBEDDED', ok: false, note: [...notes, errMsg(e)].join('; '), ms: Date.now() - t });
    return undefined;
  }
}

function summarize(attempts: Attempt[]): string {
  return attempts
    .map((a) => `${a.tier}: ${[a.playability, a.reason, a.note].filter(Boolean).join(' - ') || 'failed'}`)
    .join(' | ');
}

// ------------------------------------------------------------------ public ---

export async function resolveTrack(videoId: string, options: ResolveOptions): Promise<ResolvedTrack> {
  const t0 = Date.now();
  const attempts: Attempt[] = [];

  const clientHeaders = options.clientHeaders ?? false;
  let candidate = await attemptAndroidVr(videoId, options.prefer, attempts, clientHeaders);
  if (!candidate) {
    log(`resolve ${videoId}: ANDROID_VR failed, trying TV_EMBEDDED`);
    candidate = await attemptEmbedded(videoId, options.prefer, attempts, clientHeaders);
  }
  if (!candidate) {
    const failure = makeFailure(`Could not resolve ${videoId}. ${summarize(attempts)}`, attempts);
    log(failure.message);
    throw failure;
  }

  const { response, stream } = candidate;
  const details = response.videoDetails;
  const lengthSeconds = details?.lengthSeconds ? Number(details.lengthSeconds) : undefined;

  const resolved: ResolvedTrack = {
    videoId,
    title: details?.title ?? videoId,
    author: details?.author ?? 'Unknown artist',
    durationSeconds: lengthSeconds !== undefined && Number.isFinite(lengthSeconds) ? lengthSeconds : undefined,
    // hqdefault exists for effectively every video (maxresdefault often doesn't).
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    stream,
    urlParams: toUrlDebug(stream.url),
    attempts,
    totalMs: Date.now() - t0,
    resolvedAt: Date.now(),
  };
  log(
    `resolve ${videoId}: ${stream.tier} itag ${stream.itag} ${stream.mimeType.split(';')[0]} in ${resolved.totalMs}ms`,
  );
  return resolved;
}

export function isFresh(resolved: ResolvedTrack, marginMs = 120_000): boolean {
  return resolved.stream.expiresAt === undefined || resolved.stream.expiresAt - Date.now() > marginMs;
}
