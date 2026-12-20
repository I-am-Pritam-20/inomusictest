// Values lifted from the server build that was confirmed working for ANDROID_VR
// (Oculus Quest 3 impersonation, no PO token needed). Everything here is plain
// data on purpose: when YouTube moves one of these, this is the only file to
// touch (and the natural thing to serve as remote config later).

export interface PatternWithFlags {
  pattern: string;
  flags: string;
}

export interface CipherPatterns {
  signatureTimestamp: string;
  callsite: PatternWithFlags;
  containerName: string;
  definitionTemplate: string; // "{name}" is replaced with the extracted container name
  swapShape: PatternWithFlags;
  spliceShape: PatternWithFlags;
  reverseShape: PatternWithFlags;
}

export const CIPHER_PATTERNS: CipherPatterns = {
  signatureTimestamp: String.raw`(?:signatureTimestamp|sts):(\d{5})`,
  callsite: {
    pattern: String.raw`[$_\w]+=function\([$_\w]+\)\{([$_\w]+)=\1\.split\(['"]{2}\);.*?return \1\.join\(['"]{2}\)\}`,
    flags: 's',
  },
  containerName: String.raw`([$_\w]+)\.[$_\w]+\([$_\w]+,\d+\);`,
  definitionTemplate: String.raw`var {name}=\{.*?\};`,
  swapShape: { pattern: String.raw`([$_\w]+):function\([$_\w]+,[$_\w]+\)\{+[^}]*?%[^}]*?\}`, flags: 's' },
  spliceShape: { pattern: String.raw`([$_\w]+):function\([$_\w]+,[$_\w]+\)\{+[^}]*?splice[^}]*?\}`, flags: 's' },
  reverseShape: { pattern: String.raw`([$_\w]+):function\([$_\w]+\)\{+[^}]*?reverse[^}]*?\}`, flags: 's' },
};

export const CONFIG = {
  innertubeKey: 'AIzaSyA8eiZmM1FaDVjRy-df2KTyQ_vz_yYM39w', // public key embedded in every youtube.com page
  consentCookie: 'SOCS=CAISEwgDEgk4MTM4MzYzNTIaAmVuIAEaBgiApPzGBg; CONSENT=YES+cb',
  gl: 'IN',
  hl: 'en',
  requestTimeoutMs: 30000,
  androidVr: {
    clientVersion: '1.60.19',
    deviceMake: 'Oculus',
    deviceModel: 'Quest 3',
    osName: 'Android',
    osVersion: '12L',
    userAgent:
      'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; Quest 3 Build/SQ3A.220605.009.A1) gzip',
  },
  tvEmbedded: { clientVersion: '2.0' },
  visitorDataUserAgent: 'com.google.android.youtube/20.10.38 (Linux; U; ANDROID 11) gzip',
  cipherPatterns: CIPHER_PATTERNS,
};
