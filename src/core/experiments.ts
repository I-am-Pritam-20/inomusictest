import { ANDROID_VR_SPIKE, MATRIX_VARIANTS, type ClientVariant } from './clients';
import { getSignatureTimestamp } from './cipher';
import { CONFIG } from './config';
import { errMsg } from './format';
import { youtubeFetch } from './http';
import { buildHeaders, requestPlayer, resolveVisitorData } from './innertube';
import { log } from './log';
import { probeStreamUrl } from './probes';
import { urlParams } from './query';

// ------------------------------------------------------------ client matrix ---

export interface MatrixRow {
  id: string;
  label: string;
  playability?: string;
  reason?: string;
  audioFormats: number;
  directUrls: number; // audio formats that already carry a usable URL
  cipheredUrls: number; // audio formats that need the cipher solved first
  sabr: boolean; // response only offers SABR streaming
  hasN?: boolean; // "n" throttling parameter on the first direct URL
  cdnStatus?: number; // Range 0-1 against the first direct URL
  ms: number;
  error?: string;
}

interface PlanItem {
  variant: ClientVariant;
  clientHeaders: boolean;
  suffix?: string;
}

// Row 1 is exactly what the resolver sends today. Row 2 is the same identity
// plus yt-dlp's four extra headers, so the pair isolates "do headers matter".
// Everything after that uses yt-dlp-style headers, as yt-dlp does.
const PLAN: PlanItem[] = [
  { variant: ANDROID_VR_SPIKE, clientHeaders: false, suffix: 'bare headers' },
  { variant: ANDROID_VR_SPIKE, clientHeaders: true, suffix: '+ client headers' },
  ...MATRIX_VARIANTS.slice(1).map((variant) => ({ variant, clientHeaders: true })),
];

async function runPlanItem(
  item: PlanItem,
  videoId: string,
  visitorData: string | undefined,
  sts: string | undefined,
): Promise<MatrixRow> {
  const { variant } = item;
  const label = item.suffix ? `${variant.label} · ${item.suffix}` : variant.label;
  const t = Date.now();
  try {
    const response = await requestPlayer(variant, videoId, {
      visitorData,
      signatureTimestamp: variant.needsSts ? sts : undefined,
      clientHeaders: item.clientHeaders,
    });
    const sd = response.streamingData;
    const audio = (sd?.adaptiveFormats ?? []).filter((f) => f.mimeType?.startsWith('audio/'));
    const direct = audio.filter((f) => f.url);
    const ciphered = audio.filter((f) => !f.url && (f.signatureCipher || f.cipher));

    let hasN: boolean | undefined;
    let cdnStatus: number | undefined;
    const first = direct[0];
    if (first?.url) {
      hasN = urlParams(first.url).n !== undefined;
      try {
        cdnStatus = (await probeStreamUrl(first.url, variant.userAgent)).status;
      } catch {
        cdnStatus = undefined;
      }
    }

    return {
      id: variant.id,
      label,
      playability: response.playabilityStatus?.status,
      reason: response.playabilityStatus?.reason,
      audioFormats: audio.length,
      directUrls: direct.length,
      cipheredUrls: ciphered.length,
      sabr: Boolean(sd?.serverAbrStreamingUrl),
      hasN,
      cdnStatus,
      ms: Date.now() - t,
    };
  } catch (e) {
    return {
      id: variant.id,
      label,
      audioFormats: 0,
      directUrls: 0,
      cipheredUrls: 0,
      sabr: false,
      ms: Date.now() - t,
      error: errMsg(e),
    };
  }
}

export async function runClientMatrix(videoId: string, onRow?: (row: MatrixRow) => void): Promise<MatrixRow[]> {
  const visitorData = await resolveVisitorData();
  const sts = await getSignatureTimestamp();
  log(`matrix ${videoId}: visitorData ${visitorData ? 'yes' : 'no'}, signatureTimestamp ${sts ?? 'none'}`);
  const rows: MatrixRow[] = [];
  for (const item of PLAN) {
    const row = await runPlanItem(item, videoId, visitorData, sts);
    rows.push(row);
    log(
      `matrix ${row.label}: ${row.playability ?? 'ERR'} audio ${row.audioFormats} direct ${row.directUrls} cipher ${row.cipheredUrls}` +
        `${row.cdnStatus ? ` cdn ${row.cdnStatus}` : ''}${row.error ? ` error ${row.error}` : ''}`,
    );
    onRow?.(row);
  }
  return rows;
}

// -------------------------------------------------------------- header echo ---

export interface EchoLine {
  header: string;
  sent: string;
  received?: string;
  ok: boolean;
}

/**
 * Sends the same headers the InnerTube calls use to an echo service and shows
 * what actually arrived. Settles whether RN's native stack delivers custom
 * User-Agent / Cookie / Origin headers unchanged.
 */
export async function probeHeaderEcho(): Promise<EchoLine[]> {
  const sent = buildHeaders(ANDROID_VR_SPIKE, 'ECHO_VISITOR_ID', true);
  delete sent['Content-Type'];
  sent.Cookie = CONFIG.consentCookie;

  const res = await youtubeFetch('https://httpbin.org/headers', { headers: sent, timeoutMs: 15000 });
  if (!res.ok) throw new Error(`echo service returned HTTP ${res.status}`);
  const body = (await res.json()) as { headers?: Record<string, string> };

  const received: Record<string, string> = {};
  for (const [k, v] of Object.entries(body.headers ?? {})) received[k.toLowerCase()] = v;

  return Object.entries(sent).map(([header, value]) => {
    const got = received[header.toLowerCase()];
    return { header, sent: value, received: got, ok: got === value };
  });
}
