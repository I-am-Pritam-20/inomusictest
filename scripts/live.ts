/* The same RN-free core, run from a laptop, for an A/B against the phone.
 *
 *   npx tsx scripts/live.ts                      resolve all 6 seed tracks
 *   npx tsx scripts/live.ts --client-headers     same, with yt-dlp-style headers
 *   npx tsx scripts/live.ts --matrix [videoId]   client matrix for one video (default: first seed)
 *
 * Run it on the SAME network as the phone, at the same time. Same code, two
 * runtimes: if the laptop resolves what the phone can't, the difference is the
 * RN request stack or the phone's connection, not the resolver logic. */
import { runClientMatrix } from '../src/core/experiments';
import { probeIframeApi, probeStreamUrl } from '../src/core/probes';
import { isResolveFailure, resolveTrack } from '../src/core/resolver';
import { TRACKS } from '../src/data/tracks';

const args = process.argv.slice(2);
const clientHeaders = args.includes('--client-headers');
const matrixAt = args.indexOf('--matrix');

async function main() {
  console.log(`player probe: ${await probeIframeApi()}\n`);

  if (matrixAt !== -1) {
    const next = args[matrixAt + 1];
    const videoId = next && !next.startsWith('--') ? next : TRACKS[0].videoId;
    console.log(`client matrix for ${videoId}\n`);
    await runClientMatrix(videoId, (r) => {
      const ok = r.playability === 'OK' && r.directUrls > 0 && (r.cdnStatus === 200 || r.cdnStatus === 206);
      const meh = r.playability === 'OK' && (r.directUrls > 0 || r.cipheredUrls > 0);
      console.log(
        `${ok ? 'OK  ' : meh ? 'MEH ' : 'FAIL'} ${r.label}\n       ${r.playability ?? 'ERR'}${r.reason ? ` · ${r.reason}` : ''}` +
          ` · audio ${r.audioFormats} (direct ${r.directUrls} / cipher ${r.cipheredUrls})${r.sabr ? ' · SABR only' : ''}` +
          `${r.hasN !== undefined ? ` · n:${r.hasN ? 'yes' : 'no'}` : ''}${r.cdnStatus ? ` · CDN ${r.cdnStatus}` : ''} · ${r.ms}ms${r.error ? ` · ${r.error}` : ''}`,
      );
    });
    return;
  }

  console.log(`resolving ${TRACKS.length} tracks (client headers: ${clientHeaders ? 'on' : 'off'})\n`);
  let resolved = 0;
  for (const t of TRACKS) {
    try {
      const r = await resolveTrack(t.videoId, { prefer: 'm4a', clientHeaders });
      const probe = await probeStreamUrl(r.stream.url).catch(() => undefined);
      resolved++;
      console.log(
        `OK   ${t.videoId}  ${r.stream.tier} itag ${r.stream.itag}  ip=${r.urlParams.ip ?? '?'}  CDN ${probe?.status ?? '?'}  ${r.totalMs}ms  ${r.title}`,
      );
    } catch (e) {
      const why = isResolveFailure(e)
        ? e.attempts.map((a) => `${a.tier}: ${[a.playability, a.reason].filter(Boolean).join(' - ') || a.note || 'failed'}`).join(' | ')
        : String(e);
      console.log(`FAIL ${t.videoId}  ${why}`);
    }
  }
  console.log(`\nresolved ${resolved}/${TRACKS.length}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
