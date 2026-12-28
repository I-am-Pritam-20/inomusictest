# On-device resolve spike (v2)

One question: **can a phone resolve and play YouTube audio entirely by itself, from its own IP, with no server?**
6 dummy tracks are resolved on the device, played through react-native-track-player, and every step is shown on screen.

## Findings from the first run (v1, on a real device)

| Result | Detail |
|---|---|
| **1 of 6 resolved** | `dQw4w9WgXcQ`: ANDROID_VR, itag 140 m4a, 333 ms, CDN `206`, playback started. |
| **5 of 6 blocked** | ANDROID_VR → `LOGIN_REQUIRED – Sign in to confirm you're not a bot`. Same phone, same session, same minute as the success, so it is **per-video, not a blanket IP block**. |
| **Tier 2 dead** | Cipher regex fails at `callsite` on player `32ecd6ef`, and the embedded `/player` call returns HTTP 403. |
| **`iframe_api` works on-device** | `OK in 341ms`, 3113 KB `base.js`. This is the exact step that fails on servers. |
| **Hermes allows dynamic code** | Hermes 260318099.0.9: `new Function()` ✓ and `eval()` ✓. `WebAssembly` and `document` are absent. |

Not yet known: debug vs release build (re-run the runtime checks in release), Wi-Fi vs mobile data, and whether custom headers reach the wire.

Context from yt-dlp's current source (`yt_dlp/extractor/youtube/_base.py`, fetched when v2 was built): ANDROID_VR carries comments about
selective PO-token enforcement since 2026.07, and almost every non-TV client now lists a PO token as required for HTTPS/DASH formats.
The `tv` family has no GVS PO-token policy but depends on the JS player (signature + `n`). That is why v2 tests clients, not just ANDROID_VR.

## What v2 adds

- **Client matrix**: asks YouTube about the selected track as 10 client identities at once, reporting playability, direct-vs-ciphered URLs, SABR-only, `n` throttle param, and a CDN check.
- **Header echo**: sends the exact InnerTube headers to httpbin.org and shows what actually arrived. This settles whether RN delivers `User-Agent` / `Cookie` / `Origin` unchanged.
- **Client-headers toggle**: adds the four headers yt-dlp sends on every call (`X-YouTube-Client-Name/Version`, `Origin`, `X-Goog-Visitor-Id`). v1 sent none of them.
- **`scripts/live.ts`**: the same core run from a laptop, for an A/B against the phone.
- Failed attempts now log the raw `playabilityStatus`; the cipher-failure hint now points at a real split/join pair instead of an unrelated helper.

## Run order

| # | Do | Why |
|---|---|---|
| 1 | **Echo request headers** | If `User-Agent` shows `✗ got: okhttp/...`, RN is replacing the client identity, which would explain the bot gate by itself. |
| 2 | Tap a failing track (e.g. Gehra Hua), then **Run client matrix** | Shows which identities get through from this device right now. |
| 3 | Turn on **Send X-YouTube-Client-* headers**, tap the failing tracks again | Compare against v1's 1/6. |
| 4 | Laptop on the same network: `npx tsx scripts/live.ts` (and `--client-headers`) | Same code, different runtime. Laptop wins → the phone's stack or connection is the difference. Both lose → it's YouTube's gate. |
| 5 | Repeat 2–3 on **Wi-Fi vs mobile data** | Carrier-shared IPs may be gated harder. |
| 6 | Re-run **Run runtime checks** in a **release** build | Confirms `new Function()` holds when the Hermes compiler may be stripped. |
| 7 | On a track that plays: seek by tapping the bar, lock screen, notification controls, switch network mid-playback | Range seeking, service wiring, IP-bound URLs. |

Reading the matrix: **✓** direct URL and the CDN serves it. **~** usable only after the cipher is solved. **✗** blocked or nothing playable.
Rows after the first two use yt-dlp-style headers, as yt-dlp does. The first two are the A/B pair for "do headers matter".

Use **Share** in the log panel to send the whole log back.

## Install

**Existing RN app:** copy `src/`; keep your own `index.js` but register the service:
`TrackPlayer.registerPlaybackService(() => PlaybackService)` with `import { PlaybackService } from './src/service'`. Render `src/App.tsx`.

**Fresh app:** `npx @react-native-community/cli init InoDeviceSpike`, copy `src/`, `index.js`, `app.json` over it,
`npm i react-native-track-player@5.0.0-alpha0`, follow RNTP's Android setup, `npx react-native run-android`.

No other dependencies; the core avoids `URL`/`URLSearchParams` and `Array.prototype.at`.

## Files

```
src/core/
  config.ts        client identity, cookie, cipher patterns
  clients.ts       client variants (copied from yt-dlp; re-copy when versions go stale)
  http.ts          fetch wrappers (timeouts, consent cookie, credentials:'omit')
  innertube.ts     request builders + /player calls
  cipher.ts        regex cipher extraction, decipher, signatureTimestamp
  resolver.ts      two-tier resolve, format picking, attempt log
  experiments.ts   client matrix + header echo
  probes.ts        URL check, speed test, runtime checks, iframe_api probe
src/player/ + src/service.ts   RNTP setup, notification handlers
src/ui/            dummy UI
src/data/tracks.ts the 6 test IDs (edit freely)
scripts/selftest.ts  core vs a mocked fetch:  npx tsx scripts/selftest.ts
scripts/live.ts      core against real YouTube from a laptop
```

## Verified vs not

- Strict type-check against real `react-native@0.89.1` and `react-native-track-player@5.0.0-alpha0` types: clean.
- `selftest.ts`: **69/69**. The cipher is checked against the JS engine running the same code. Covered: tier fallback, format picking, header options, the 10-row matrix, header echo, probes.
- `live.ts` runs and fails gracefully when YouTube is unreachable (all the sandbox can show). Its real output comes from your laptop.
- v1's device results are in the table above. **v2's new probes have not been run on a device.**

## Assumptions still open

- Custom `Cookie` / `User-Agent` / `Origin` reach the wire on RN Android (`credentials: 'omit'` is meant to protect the cookie). Step 1 answers this.
- Client versions in `clients.ts` come from a point-in-time yt-dlp snapshot and will age.
- httpbin.org is a third-party service; the echo sends it only the constant consent cookie and a dummy visitor id.
- Android only.
