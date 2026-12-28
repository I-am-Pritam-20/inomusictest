import { CIPHER_PATTERNS, type CipherPatterns } from './config';
import { youtubeFetch } from './http';

// Same regex-based approach as the server's cipher.ts (no eval). It only
// matters for the TV-embedded fallback tier; the ANDROID_VR path never
// needs it. Patterns now come from config so a fix is a data change.

export type CipherOp = { kind: 'swap'; index: number } | { kind: 'splice'; index: number } | { kind: 'reverse' };

export interface CipherManifest {
  signatureTimestamp: string;
  operations: CipherOp[];
}

export interface CipherExtractionResult {
  manifest: CipherManifest | null;
  failedAt?: 'signatureTimestamp' | 'callsite' | 'containerName' | 'definition';
  hint?: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A hint for "why didn't the cipher callsite match": prefer a .split("")
 * that has a .join("") shortly after it (the shape of a cipher function)
 * over the first .split("") in the file, which is usually an unrelated helper.
 */
function splitJoinHint(playerJs: string): string {
  const splitter = /\.split\(""\)/g;
  let first: number | undefined;
  let match: RegExpExecArray | null;
  while ((match = splitter.exec(playerJs)) !== null) {
    if (first === undefined) first = match.index;
    if (playerJs.slice(match.index, match.index + 400).includes('.join("")')) {
      return playerJs.slice(Math.max(0, match.index - 120), match.index + 280);
    }
  }
  if (first !== undefined) return `no split/join pair; first split: ${playerJs.slice(Math.max(0, first - 80), first + 120)}`;
  return '.split("") not found anywhere in the file';
}

export function extractCipherManifest(
  playerJs: string,
  patterns: CipherPatterns = CIPHER_PATTERNS,
): CipherExtractionResult {
  const sts = playerJs.match(new RegExp(patterns.signatureTimestamp))?.[1];
  if (!sts) {
    const idx = playerJs.indexOf('signatureTimestamp');
    const hint = idx >= 0 ? playerJs.slice(idx, idx + 150) : "'signatureTimestamp' not found anywhere in the file";
    return { manifest: null, failedAt: 'signatureTimestamp', hint };
  }

  const callsite = playerJs.match(new RegExp(patterns.callsite.pattern, patterns.callsite.flags))?.[0];
  if (!callsite) {
    return { manifest: null, failedAt: 'callsite', hint: splitJoinHint(playerJs) };
  }

  const containerName = callsite.match(new RegExp(patterns.containerName))?.[1];
  if (!containerName) {
    return { manifest: null, failedAt: 'containerName', hint: callsite.slice(0, 300) };
  }

  const definitionPattern = patterns.definitionTemplate.replace('{name}', () => escapeRegex(containerName));
  const definition = playerJs.match(new RegExp(definitionPattern, 's'))?.[0];
  if (!definition) {
    const idx = playerJs.indexOf(`${containerName}={`);
    const hint = idx >= 0 ? playerJs.slice(idx, idx + 300) : `pattern "${containerName}={" not found`;
    return { manifest: null, failedAt: 'definition', hint };
  }

  // Operations are identified by the *shape* of their body, not their
  // (obfuscated, per-version) names.
  const swapName = definition.match(new RegExp(patterns.swapShape.pattern, patterns.swapShape.flags))?.[1];
  const spliceName = definition.match(new RegExp(patterns.spliceShape.pattern, patterns.spliceShape.flags))?.[1];
  const reverseName = definition.match(new RegExp(patterns.reverseShape.pattern, patterns.reverseShape.flags))?.[1];

  const operations: CipherOp[] = [];
  for (const statement of callsite.split(';')) {
    const called = statement.match(/[$_\w]+\.([$_\w]+)\([$_\w]+,\d+\)/)?.[1];
    if (!called) continue;
    if (called === swapName) {
      operations.push({ kind: 'swap', index: Number(statement.match(/\([$_\w]+,(\d+)\)/)?.[1]) });
    } else if (called === spliceName) {
      operations.push({ kind: 'splice', index: Number(statement.match(/\([$_\w]+,(\d+)\)/)?.[1]) });
    } else if (called === reverseName) {
      operations.push({ kind: 'reverse' });
    }
  }

  return { manifest: { signatureTimestamp: sts, operations } };
}

export function decipherSignature(manifest: CipherManifest, signature: string): string {
  let chars = signature.split('');
  for (const op of manifest.operations) {
    if (op.kind === 'reverse') {
      chars = chars.reverse();
    } else if (op.kind === 'splice') {
      chars = chars.slice(op.index);
    } else {
      // Matches the player's own `a[0] <-> a[b % a.length]` swap exactly.
      const j = op.index % chars.length;
      const tmp = chars[0];
      chars[0] = chars[j];
      chars[j] = tmp;
    }
  }
  return chars.join('');
}

export interface PlayerJs {
  version: string;
  js: string;
}

let cachedPlayerJs: PlayerJs | null = null;

/** Resolves the current player version via /iframe_api, then fetches base.js. */
export async function getPlayerJs(): Promise<PlayerJs> {
  const res = await youtubeFetch('https://www.youtube.com/iframe_api');
  const iframeApi = await res.text();
  // iframe_api escapes slashes ("player\/abcd1234\/"), so the pattern allows an optional backslash.
  const version = iframeApi.match(/player\\?\/([0-9a-fA-F]{8})\\?\//)?.[1];
  if (!version) {
    const snippet = iframeApi.slice(0, 400).replace(/\s+/g, ' ').trim();
    throw new Error(
      `Could not resolve player version from /iframe_api. HTTP ${res.status}. Response began: ${snippet}`,
    );
  }
  if (cachedPlayerJs && cachedPlayerJs.version === version) return cachedPlayerJs;

  const baseRes = await youtubeFetch(`https://www.youtube.com/s/player/${version}/player_ias.vflset/en_US/base.js`);
  const js = await baseRes.text();
  cachedPlayerJs = { version, js };
  return cachedPlayerJs;
}

/** signatureTimestamp only (the JS-player clients need it even when the cipher can't be parsed). */
export async function getSignatureTimestamp(): Promise<string | undefined> {
  try {
    const { js } = await getPlayerJs();
    return js.match(new RegExp(CIPHER_PATTERNS.signatureTimestamp))?.[1];
  } catch {
    return undefined;
  }
}
