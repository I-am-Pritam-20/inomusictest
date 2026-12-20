# On-device resolve spike

One question: **can a phone resolve and play YouTube audio entirely by itself, from its own IP, with no server?**
This app resolves 6 dummy tracks on the device, plays them through react-native-track-player, and shows
exactly what happened at each step.

## Install

**Into an existing RN app (recommended if RNTP v5 alpha already works there)**
1. Copy `src/` into the app. Keep your own `index.js`; just make sure it registers the service:
   `TrackPlayer.registerPlaybackService(() => PlaybackService)` with `import { PlaybackService } from './src/service'`
2. Render `src/App.tsx` (or mount it on a test screen).

**Fresh app**
1. `npx @react-native-community/cli init inomusictest`, then copy `src/`, `index.js`, `app.json` over it.
2. `npm i react-native-track-player@5.0.0-alpha0` and follow RNTP's Android setup.
3. `npx react-native run-android`

No other dependencies. The core deliberately avoids `URL`/`URLSearchParams`, `Array.prototype.at` and any polyfill.

## Run these in order

| # | Action | What a good result means |
|---|---|---|
| 1 | **Run runtime checks** | `new Function()` ✓ means dynamic code runs on this Hermes build (needed for BotGuard / executing player JS). ✗ is fine for the ANDROID_VR path but rules those out. |
| 2 | **Probe iframe_api + cipher** | `OK` means this device IP can fetch the player that keeps failing on servers. "cipher failed at X" means the regexes are stale, which is the remote-config case. |
| 3 | Tap a track | Diagnostics shows the attempt log. `✓ ANDROID_VR` means resolution works from a device IP. |
| 4 | Read "egress IP seen" | Should be this phone's public IP. Switch Wi-Fi ↔ mobile data and it should change. |
| 5 | "CDN check" | `HTTP 206` means googlevideo will serve this URL to this device. `403` → flip "Send ANDROID_VR User-Agent". |
| 6 | **Speed test** | Healthy is hundreds of kbps or more. A very slow result plus `n param: present` means throttling. |
| 7 | Play, then tap the progress bar | Seeking sends Range requests; it should jump without restarting. |
| 8 | Lock the screen / use the notification | Play, pause, ±10s, next, previous. Next/previous come back through the service. |
| 9 | **Switch network mid-playback** | Stream URLs are generally bound to the requesting IP. If it dies with a PlaybackError, that is the answer; tap Re-resolve. |
| 10 | Tap through all 6 | Count how many resolve and play. Failures show their reason. |

Use **Share** in the log panel to send the whole log back.

## Files

```
src/core/       RN-free logic (also runs in Node)
  config.ts     client identity, cookie, cipher patterns: the "remote config" candidates
  http.ts       fetch wrappers (timeouts, consent cookie, credentials:'omit')
  innertube.ts  raw ANDROID_VR + TV-embedded player calls
  cipher.ts     regex cipher extraction + decipher
  resolver.ts   two-tier resolve, format picking, attempt log
  probes.ts     URL check, speed test, runtime checks, iframe_api probe
src/player/     RNTP setup + remote-command bus
src/service.ts  notification / lock-screen handlers
src/ui/         dummy UI
src/data/tracks.ts   the 6 test IDs (edit freely)
scripts/selftest.ts  core logic against a mocked fetch: `npx tsx scripts/selftest.ts`
```

## What was and wasn't verified

- **Type-checked** (strict) against real `react-native@0.89.1` and `react-native-track-player@5.0.0-alpha0` types. That caught two real errors, both fixed.
- **`selftest.ts`: 48/48 passing.** The cipher is checked against the JS engine running the same code, across several signature lengths. The tier fallback, format picking, dubbed-track skipping, URL-parameter parsing and probes are covered.
- **Not run on a device, and not run against real YouTube.** The sandbox can't reach it. The mocks prove the logic, not that YouTube accepts these requests from your phone. That is what this app is for.

## Assumptions to confirm on the phone

- **Custom `Cookie` / `User-Agent` headers reach the wire on RN Android.** `credentials: 'omit'` is meant to stop OkHttp's cookie jar from overriding the cookie. I believe that's right but haven't confirmed it.
- **ANDROID_VR is not blocked or token-gated on your carrier IP.** It worked from a server before; YouTube can tighten this.
- **ExoPlayer plays these URLs as-is.** Possibly it needs the VR User-Agent, hence the toggle.
- **The RNTP v5 alpha API.** I used `setupPlayer`, `updateOptions`, `reset`, `add`, `play`, `seekTo`, `seekBy`, `usePlaybackState` and `useProgress`, as typed in `5.0.0-alpha0`. If your alpha differs, setup.ts and App.tsx are the only files that touch it.
- Android only; iOS cookie handling differs.
