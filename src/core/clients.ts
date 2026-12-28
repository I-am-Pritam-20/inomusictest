import { CONFIG } from './config';

// Client identities for the experiments. The non-spike entries are copied from
// yt-dlp's current InnerTube client table (yt_dlp/extractor/youtube/_base.py,
// master as of this build) because that's the best maintained public record of
// what YouTube currently accepts. Versions go stale: when a row starts failing
// for no reason, re-copy them from there.

export interface ClientVariant {
  id: string;
  label: string;
  clientName: string;
  clientNameId: number; // sent as X-YouTube-Client-Name
  clientVersion: string;
  userAgent?: string;
  context: Record<string, unknown>; // extra fields inside context.client
  bodyExtras: Record<string, unknown>;
  needsSts: boolean; // wants signatureTimestamp (i.e. depends on the JS player)
  thirdPartyEmbed?: boolean;
}

const WEB_CHECKS = { contentCheckOk: true, racyCheckOk: true };

/** Exactly what the spike's resolver has always sent (and what the server build sent). */
export const ANDROID_VR_SPIKE: ClientVariant = {
  id: 'android_vr_spike',
  label: `ANDROID_VR ${CONFIG.androidVr.clientVersion} (spike default)`,
  clientName: 'ANDROID_VR',
  clientNameId: 28,
  clientVersion: CONFIG.androidVr.clientVersion,
  userAgent: CONFIG.androidVr.userAgent,
  context: {
    deviceMake: CONFIG.androidVr.deviceMake,
    deviceModel: CONFIG.androidVr.deviceModel,
    osName: CONFIG.androidVr.osName,
    osVersion: CONFIG.androidVr.osVersion,
    platform: 'MOBILE',
  },
  bodyExtras: { contentCheckOk: true },
  needsSts: false,
};

/** Tier-2 client used by the resolver's fallback. */
export const TV_EMBEDDED: ClientVariant = {
  id: 'tv_embedded',
  label: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER 2.0',
  clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
  clientNameId: 85,
  clientVersion: CONFIG.tvEmbedded.clientVersion,
  context: {},
  bodyExtras: {},
  needsSts: true,
  thirdPartyEmbed: true,
};

export const MATRIX_VARIANTS: ClientVariant[] = [
  ANDROID_VR_SPIKE,
  {
    id: 'android_vr_ytdlp',
    label: 'ANDROID_VR 1.65.10 (yt-dlp current)',
    clientName: 'ANDROID_VR',
    clientNameId: 28,
    clientVersion: '1.65.10',
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    context: { deviceMake: 'Oculus', deviceModel: 'Quest 3', androidSdkVersion: 32, osName: 'Android', osVersion: '12L' },
    bodyExtras: WEB_CHECKS,
    needsSts: false,
  },
  {
    id: 'tv',
    label: 'TVHTML5 7.20260707 (tv)',
    clientName: 'TVHTML5',
    clientNameId: 7,
    clientVersion: '7.20260707.07.00',
    userAgent:
      'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/25.lts.30.1034943-gold (unlike Gecko), Unknown_TV_Unknown_0/Unknown (Unknown, Unknown)',
    context: {},
    bodyExtras: WEB_CHECKS,
    needsSts: true,
  },
  {
    id: 'tv_downgraded',
    label: 'TVHTML5 5.20260707 (tv_downgraded)',
    clientName: 'TVHTML5',
    clientNameId: 7,
    clientVersion: '5.20260707',
    userAgent: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
    context: {},
    bodyExtras: WEB_CHECKS,
    needsSts: true,
  },
  {
    id: 'tv_simply',
    label: 'TVHTML5_SIMPLY 1.0 (tv_simply)',
    clientName: 'TVHTML5_SIMPLY',
    clientNameId: 75,
    clientVersion: '1.0',
    context: {},
    bodyExtras: WEB_CHECKS,
    needsSts: true,
  },
  {
    id: 'ios',
    label: 'IOS 21.26.4',
    clientName: 'IOS',
    clientNameId: 5,
    clientVersion: '21.26.4',
    userAgent: 'com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    context: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' },
    bodyExtras: WEB_CHECKS,
    needsSts: false,
  },
  {
    id: 'android',
    label: 'ANDROID 21.26.364',
    clientName: 'ANDROID',
    clientNameId: 3,
    clientVersion: '21.26.364',
    userAgent: 'com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip',
    context: { androidSdkVersion: 30, osName: 'Android', osVersion: '11' },
    bodyExtras: WEB_CHECKS,
    needsSts: false,
  },
  {
    id: 'web_embedded',
    label: 'WEB_EMBEDDED_PLAYER 2.20260708',
    clientName: 'WEB_EMBEDDED_PLAYER',
    clientNameId: 56,
    clientVersion: '2.20260708.00.00',
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.5 Safari/605.1.15,gzip(gfe)',
    context: {},
    bodyExtras: WEB_CHECKS,
    needsSts: true,
    thirdPartyEmbed: true,
  },
  {
    id: 'mweb',
    label: 'MWEB 2.20260708',
    clientName: 'MWEB',
    clientNameId: 2,
    clientVersion: '2.20260708.05.00',
    userAgent:
      'Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1,gzip(gfe)',
    context: {},
    bodyExtras: WEB_CHECKS,
    needsSts: true,
  },
];
