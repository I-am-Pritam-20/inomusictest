/* Runs the RN-safe core in plain Node against a mocked fetch.
 *   npx tsx scripts/selftest.ts
 * It cannot prove anything about a real device or the real YouTube — it
 * proves the logic (format picking, cipher, tier fallback, probes) is correct. */
import { decipherSignature, extractCipherManifest } from '../src/core/cipher';
import { formatCountdown, formatDuration } from '../src/core/format';
import { runRuntimeChecks, probeStreamUrl, speedTest } from '../src/core/probes';
import { parseQuery, setQueryParam, urlParams } from '../src/core/query';
import { isFresh, isResolveFailure, resolveTrack } from '../src/core/resolver';

let passed = 0;
let failed = 0;
function check(name: string, condition: boolean, detail = ''): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? `  -> ${detail}` : ''}`);
  }
}

// ------------------------------------------------------------ fetch mock ---

type Call = { url: string; headers: Record<string, string>; body?: any };
const calls: Call[] = [];
type Mock = (c: Call) => Response | undefined;
let mocks: Mock[] = [];

(globalThis as any).fetch = async (input: unknown, init: any = {}) => {
  const call: Call = {
    url: String(input),
    headers: { ...(init.headers ?? {}) },
    body: init.body ? JSON.parse(init.body) : undefined,
  };
  calls.push(call);
  for (const m of mocks) {
    const r = m(call);
    if (r) return r;
  }
  return new Response(`no mock for ${call.url}`, { status: 599 });
};

const VISITOR = ')]}\'\n' + JSON.stringify([[null, null, [[[...Array(13).fill(null), 'VISITOR_X']]]]]);
const visitorMock: Mock = (c) => (c.url.includes('sw.js_data') ? new Response(VISITOR) : undefined);

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status });
const clientOf = (c: Call): string | undefined => c.body?.context?.client?.clientName;

// Synthetic player JS in the exact shape the extractor targets, plus ground
// truth: the SAME code executed by the JS engine itself.
const CIPHER_BODY =
  'var Xy={rv:function(a){a.reverse()},sp:function(a,b){a.splice(0,b)},' +
  'sw:function(a,b){var c=a[0];a[0]=a[b%a.length];a[b%a.length]=c}};' +
  'var dec=function(a){a=a.split("");Xy.rv(a,63);Xy.sp(a,3);Xy.sw(a,12);Xy.sw(a,70);return a.join("")};';
const PLAYER_JS = `${CIPHER_BODY}g.cfg={signatureTimestamp:20271};`;
const groundTruth = new Function('sig', `${CIPHER_BODY} return dec(sig);`) as (s: string) => string;

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const gv = (extra: string) => `https://rr1---sn-x.googlevideo.com/videoplayback?expire=1900000000&ip=203.0.113.7&id=o-abc&c=ANDROID_VR${extra}`;

function androidVrOk(overrides: Partial<any> = {}) {
  return {
    playabilityStatus: { status: 'OK' },
    videoDetails: { videoId: 'vid1', title: 'Song One', author: 'Artist One', lengthSeconds: '215' },
    streamingData: {
      expiresInSeconds: '21540',
      formats: [
        { itag: 18, url: gv('&mime=video%2Fmp4'), mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 500000, audioQuality: 'AUDIO_QUALITY_LOW' },
      ],
      adaptiveFormats: [
        { itag: 251, url: gv('&mime=audio%2Fwebm'), mimeType: 'audio/webm; codecs="opus"', bitrate: 140000, contentLength: '3400000', audioQuality: 'AUDIO_QUALITY_MEDIUM' },
        { itag: 140, url: gv('&mime=audio%2Fmp4&ratebypass=yes'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, contentLength: '3500000', audioQuality: 'AUDIO_QUALITY_MEDIUM' },
        { itag: 139, url: gv('&mime=audio%2Fmp4'), mimeType: 'audio/mp4; codecs="mp4a.40.5"', bitrate: 50000, audioQuality: 'AUDIO_QUALITY_LOW' },
        { itag: 137, url: gv('&mime=video%2Fmp4'), mimeType: 'video/mp4; codecs="avc1.640028"', bitrate: 4000000 },
      ],
      ...overrides,
    },
  };
}

async function main() {
  console.log('\nquery helpers');
  check('parseQuery decodes', JSON.stringify(parseQuery('a=1&b=x%20y&c=&d=p+q')) === JSON.stringify({ a: '1', b: 'x y', c: '', d: 'p q' }));
  check('urlParams reads ip/expire', urlParams(gv('')).ip === '203.0.113.7' && urlParams(gv('')).expire === '1900000000');
  check('setQueryParam appends', setQueryParam('https://h/p?a=1', 'sig', 'a/b') === 'https://h/p?a=1&sig=a%2Fb');
  check('setQueryParam replaces', setQueryParam('https://h/p?a=1&sig=old&z=9', 'sig', 'new') === 'https://h/p?a=1&sig=new&z=9');
  check('setQueryParam keeps hash', setQueryParam('https://h/p#frag', 'k', 'v') === 'https://h/p?k=v#frag');

  console.log('\nformatters');
  check('formatDuration 215 -> 3:35', formatDuration(215) === '3:35');
  check('formatDuration 3725 -> 1:02:05', formatDuration(3725) === '1:02:05');
  check('formatCountdown expired', formatCountdown(-5) === 'expired');
  check('formatCountdown 125s -> 2m 05s', formatCountdown(125_000) === '2m 05s');

  console.log('\ncipher vs the JS engine (ground truth)');
  const extracted = extractCipherManifest(PLAYER_JS);
  check('extracts manifest', extracted.manifest !== null, JSON.stringify(extracted));
  check('signatureTimestamp parsed', extracted.manifest?.signatureTimestamp === '20271');
  check('4 operations found', extracted.manifest?.operations.length === 4, JSON.stringify(extracted.manifest?.operations));
  for (const len of [20, 41, 64, 100]) {
    const sig = (ALPHA + ALPHA).slice(0, len);
    check(`decipher matches engine (len ${len})`, !!extracted.manifest && decipherSignature(extracted.manifest, sig) === groundTruth(sig));
  }
  check('junk input reports failedAt', extractCipherManifest('nothing here').failedAt === 'signatureTimestamp');

  console.log('\nresolve: ANDROID_VR success');
  mocks = [
    visitorMock,
    (c) => (c.url.includes('/youtubei/v1/player') && clientOf(c) === 'ANDROID_VR' ? json(androidVrOk()) : undefined),
  ];
  calls.length = 0;
  const r1 = await resolveTrack('vid1', { prefer: 'm4a' });
  check('tier is ANDROID_VR', r1.stream.tier === 'ANDROID_VR');
  check('prefers m4a (itag 140)', r1.stream.itag === 140, String(r1.stream.itag));
  check('metadata from response', r1.title === 'Song One' && r1.author === 'Artist One' && r1.durationSeconds === 215);
  check('egress ip read from URL', r1.urlParams.ip === '203.0.113.7');
  check('client param read', r1.urlParams.client === 'ANDROID_VR');
  check('no n param flagged', r1.urlParams.hasN === false);
  check('expiry from expire param', r1.stream.expiresAt === 1900000000 * 1000);
  check('hqdefault artwork', r1.thumbnail.endsWith('/vid1/hqdefault.jpg'));
  check('single successful attempt', r1.attempts.length === 1 && r1.attempts[0].ok);
  const playerCall = calls.find((c) => c.url.includes('/youtubei/v1/player'))!;
  check('request: ANDROID_VR identity', playerCall.body.context.client.clientVersion === '1.60.19' && playerCall.body.context.client.deviceModel === 'Quest 3');
  check('request: visitorData attached', playerCall.body.context.client.visitorData === 'VISITOR_X');
  check('request: consent cookie sent', (playerCall.headers.Cookie ?? '').includes('SOCS='));
  check('request: VR user agent sent', (playerCall.headers['User-Agent'] ?? '').includes('com.google.android.apps.youtube.vr.oculus'));
  check('isFresh true while valid', isFresh(r1) === true);

  const r2 = await resolveTrack('vid1', { prefer: 'webm' });
  check('prefers webm (itag 251)', r2.stream.itag === 251);

  console.log('\nresolve: edge cases');
  mocks = [
    visitorMock,
    (c) =>
      c.url.includes('/youtubei/v1/player')
        ? json(
            androidVrOk({
              adaptiveFormats: [
                { itag: 141, url: gv('&mime=audio%2Fmp4'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 256000, audioTrack: { audioIsDefault: false } },
                { itag: 140, url: gv('&mime=audio%2Fmp4&n=throttled'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 128000, audioTrack: { audioIsDefault: true } },
              ],
            }),
          )
        : undefined,
  ];
  const r3 = await resolveTrack('vid1', { prefer: 'm4a' });
  check('skips dubbed (non-default) audio track', r3.stream.itag === 140);
  check('flags the n throttle param', r3.urlParams.hasN === true);

  mocks = [
    visitorMock,
    (c) => (c.url.includes('/youtubei/v1/player') ? json(androidVrOk({ adaptiveFormats: [] })) : undefined),
  ];
  const r4 = await resolveTrack('vid1', { prefer: 'm4a' });
  check('falls back to muxed file when no audio-only format', r4.stream.muxed === true && r4.stream.itag === 18);

  console.log('\nresolve: ANDROID_VR blocked -> TV_EMBEDDED + cipher');
  const SIG = (ALPHA + ALPHA).slice(0, 88);
  mocks = [
    visitorMock,
    (c) => (c.url.endsWith('/iframe_api') ? new Response("var x='https:\\/\\/www.youtube.com\\/s\\/player\\/abcd1234\\/www-widgetapi.js';") : undefined),
    (c) => (c.url.includes('/s/player/abcd1234/') ? new Response(PLAYER_JS) : undefined),
    (c) =>
      c.url.includes('/youtubei/v1/player') && clientOf(c) === 'ANDROID_VR'
        ? json({ playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you are not a bot' } })
        : undefined,
    (c) =>
      c.url.includes('/youtubei/v1/player') && clientOf(c) === 'TVHTML5_SIMPLY_EMBEDDED_PLAYER'
        ? json({
            playabilityStatus: { status: 'OK' },
            videoDetails: { title: 'Age Gated', author: 'Someone', lengthSeconds: '100' },
            streamingData: {
              adaptiveFormats: [
                {
                  itag: 140,
                  mimeType: 'audio/mp4; codecs="mp4a.40.2"',
                  bitrate: 128000,
                  signatureCipher:
                    `s=${encodeURIComponent(SIG)}&sp=sig&url=` +
                    encodeURIComponent('https://rr2.googlevideo.com/videoplayback?expire=1900000000&ip=198.51.100.9&c=TVHTML5'),
                },
              ],
            },
          })
        : undefined,
  ];
  calls.length = 0;
  const r5 = await resolveTrack('vid2', { prefer: 'm4a' });
  check('tier is TV_EMBEDDED', r5.stream.tier === 'TV_EMBEDDED');
  check('attempt log: VR failed with reason, embedded ok', r5.attempts.length === 2 && !r5.attempts[0].ok && r5.attempts[0].playability === 'LOGIN_REQUIRED' && r5.attempts[1].ok);
  check('URL carries the correctly deciphered signature', r5.stream.url.includes(`sig=${encodeURIComponent(groundTruth(SIG))}`), r5.stream.url);
  const embeddedCall = calls.find((c) => clientOf(c) === 'TVHTML5_SIMPLY_EMBEDDED_PLAYER')!;
  check('embedded request sends signatureTimestamp', embeddedCall.body.playbackContext?.contentPlaybackContext?.signatureTimestamp === '20271');

  console.log('\nresolve: everything fails');
  mocks = [
    visitorMock,
    (c) => (c.url.endsWith('/iframe_api') ? new Response('<html>Before you continue to YouTube (consent wall)</html>', { status: 200 }) : undefined),
    (c) =>
      c.url.includes('/youtubei/v1/player')
        ? json({ playabilityStatus: { status: clientOf(c) === 'ANDROID_VR' ? 'UNPLAYABLE' : 'LOGIN_REQUIRED', reason: 'nope' } })
        : undefined,
  ];
  try {
    await resolveTrack('vid3', { prefer: 'm4a' });
    check('rejects when no tier works', false, 'did not throw');
  } catch (e) {
    check('rejects when no tier works', true);
    check('rejection carries the attempt log', isResolveFailure(e) && e.attempts.length === 2);
    check('attempt log keeps the iframe_api diagnosis', isResolveFailure(e) && (e.attempts[1].note ?? '').includes('Could not resolve player version'));
  }

  console.log('\nprobes');
  mocks = [
    (c) => {
      if (!c.url.includes('googlevideo.com')) return undefined;
      const range = c.headers.Range;
      if (c.url.includes('blocked')) return new Response('forbidden', { status: 403 });
      if (range === 'bytes=0-1') return new Response(new Uint8Array(2), { status: 206, headers: { 'content-range': 'bytes 0-1/3500000', 'content-type': 'audio/mp4' } });
      return new Response(new Uint8Array(262144), { status: 206 });
    },
  ];
  const ok = await probeStreamUrl('https://rr1.googlevideo.com/videoplayback?x=1');
  check('probe: 206 is ok', ok.ok && ok.status === 206 && ok.contentRange === 'bytes 0-1/3500000');
  const bad = await probeStreamUrl('https://rr1.googlevideo.com/videoplayback?blocked=1');
  check('probe: 403 is not ok', !bad.ok && bad.status === 403);
  const speed = await speedTest('https://rr1.googlevideo.com/videoplayback?x=1');
  check('speed test reads 256 KB', speed.bytes === 262144 && speed.kbps > 0);
  let threw = false;
  try {
    await speedTest('https://rr1.googlevideo.com/videoplayback?blocked=1');
  } catch {
    threw = true;
  }
  check('speed test surfaces a blocked CDN as an error', threw);

  console.log('\nruntime checks (Node here, Hermes on the device)');
  const lines = runRuntimeChecks();
  check('reports every expected check', ['Engine', 'new Function()', 'eval()', 'AbortController'].every((n) => lines.some((l) => l.name === n)));
  check('new Function() works in Node', lines.find((l) => l.name === 'new Function()')?.ok === true);

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('selftest crashed:', e);
  process.exit(1);
});
