import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Share, StatusBar, StyleSheet, Text, View } from 'react-native';
import TrackPlayer, { Event, State, usePlaybackState, useProgress } from 'react-native-track-player';
import { CONFIG } from './src/core/config';
import { errMsg } from './src/core/format';
import { probeHeaderEcho, runClientMatrix, type EchoLine, type MatrixRow } from './src/core/experiments';
import { clearLog, getLog, log, subscribeLog } from './src/core/log';
import {
  probeIframeApi,
  probeStreamUrl,
  runRuntimeChecks,
  speedTest,
  type CheckLine,
} from './src/core/probes';
import { isFresh, isResolveFailure, resolveTrack, type ResolvedTrack } from './src/core/resolver';
import { TRACKS } from './src/data/tracks';
import { remoteBus } from './src/player/remoteBus';
import { ensurePlayerReady } from './src/player/setup';
import { DiagnosticsPanel } from './src/ui/DiagnosticsPanel';
import { LogPanel } from './src/ui/LogPanel';
import { MatrixPanel } from './src/ui/MatrixPanel';
import { MiniPlayer } from './src/ui/MiniPlayer';
import { RuntimePanel } from './src/ui/RuntimePanel';
import { colors } from './src/ui/theme';
import { TrackRow } from './src/ui/TrackRow';
import type { Entry } from './src/ui/types';

export default function App() {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [activeId, setActiveId] = useState<string | null>(null);
  const [useClientUa, setUseClientUa] = useState(false);
  const [preferWebm, setPreferWebm] = useState(false);
  const [clientHeaders, setClientHeaders] = useState(false);
  const [echoLines, setEchoLines] = useState<EchoLine[] | null>(null);
  const [echoError, setEchoError] = useState<string | null>(null);
  const [echoBusy, setEchoBusy] = useState(false);
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [matrixBusy, setMatrixBusy] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [runtimeLines, setRuntimeLines] = useState<CheckLine[] | null>(null);
  const [iframeResult, setIframeResult] = useState<string | null>(null);
  const [iframeBusy, setIframeBusy] = useState(false);
  const [logLines, setLogLines] = useState<string[]>(getLog());

  const playback = usePlaybackState();
  const progress = useProgress(500);

  // Refs let long-lived event handlers see current values without re-subscribing.
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;
  const optsRef = useRef({ useClientUa, preferWebm, clientHeaders });
  optsRef.current = { useClientUa, preferWebm, clientHeaders };

  const patch = useCallback((id: string, update: Partial<Entry>) => {
    setEntries((prev) => {
      const base: Entry = prev[id] ?? { phase: 'idle' };
      return { ...prev, [id]: { ...base, ...update } };
    });
  }, []);

  const clientUa = useCallback(
    () => (optsRef.current.useClientUa ? CONFIG.androidVr.userAgent : undefined),
    [],
  );

  const runProbe = useCallback(
    async (id: string, resolved: ResolvedTrack) => {
      patch(id, { busy: 'probe', probeError: undefined });
      try {
        const probe = await probeStreamUrl(resolved.stream.url, clientUa());
        patch(id, { probe, busy: undefined });
        log(`probe ${id}: HTTP ${probe.status} in ${probe.ms}ms`);
      } catch (e) {
        patch(id, { probe: undefined, probeError: errMsg(e), busy: undefined });
        log(`probe ${id} failed: ${errMsg(e)}`);
      }
    },
    [patch, clientUa],
  );

  const resolve = useCallback(
    async (id: string, force = false): Promise<ResolvedTrack | undefined> => {
      const existing = entriesRef.current[id]?.resolved;
      if (existing && !force && isFresh(existing)) return existing;

      patch(id, { phase: 'resolving', error: undefined, probe: undefined, speed: undefined });
      try {
        const resolved = await resolveTrack(id, {
          prefer: optsRef.current.preferWebm ? 'webm' : 'm4a',
          clientHeaders: optsRef.current.clientHeaders,
        });
        patch(id, { phase: 'ready', resolved, attempts: resolved.attempts, error: undefined });
        void runProbe(id, resolved); // automatic "will the CDN serve this?" check
        return resolved;
      } catch (e) {
        patch(id, {
          phase: 'error',
          error: errMsg(e),
          attempts: isResolveFailure(e) ? e.attempts : undefined,
        });
        return undefined;
      }
    },
    [patch, runProbe],
  );

  const play = useCallback(
    async (id: string) => {
      setActiveId(id);
      activeRef.current = id;
      setPlayerError(null);
      const resolved = await resolve(id);
      if (!resolved || activeRef.current !== id) return; // failed, or the user already picked another track
      try {
        await ensurePlayerReady();
        await TrackPlayer.reset();
        await TrackPlayer.add({
          id,
          url: resolved.stream.url,
          title: resolved.title,
          artist: resolved.author,
          artwork: resolved.thumbnail,
          duration: resolved.durationSeconds,
          userAgent: clientUa(),
        });
        await TrackPlayer.play();
        log(`play ${id}: started`);
      } catch (e) {
        setPlayerError(errMsg(e));
        log(`play ${id} failed: ${errMsg(e)}`);
      }
    },
    [resolve, clientUa],
  );

  const step = useCallback(
    (delta: number) => {
      const index = TRACKS.findIndex((t) => t.videoId === activeRef.current);
      const next = index === -1 ? 0 : (index + delta + TRACKS.length) % TRACKS.length;
      void play(TRACKS[next].videoId);
    },
    [play],
  );
  const stepRef = useRef(step);
  stepRef.current = step;

  // Player + notification events (subscribed once).
  useEffect(() => {
    ensurePlayerReady().catch((e) => log(`player setup failed: ${errMsg(e)}`));
    const subs = [
      TrackPlayer.addEventListener(Event.PlaybackError, (e) => {
        const message = `${e.code}: ${e.message}`;
        setPlayerError(message);
        log(`PlaybackError ${message}`);
      }),
      TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => {
        log('track ended, advancing');
        stepRef.current(1);
      }),
    ];
    const off = remoteBus.on((cmd) => stepRef.current(cmd === 'next' ? 1 : -1));
    const unsubscribeLog = subscribeLog(setLogLines);
    return () => {
      subs.forEach((s) => s.remove());
      off();
      unsubscribeLog();
    };
  }, []);

  // 1s tick drives the URL-expiry countdown.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const state = playback.state;
  const isPlaying = state === State.Playing;
  const isBuffering = state === State.Buffering || state === State.Loading;
  const activeSeed = TRACKS.find((t) => t.videoId === activeId);
  const activeEntry = activeId ? entries[activeId] : undefined;
  const activeResolved = activeEntry?.resolved;
  const duration = progress.duration > 0 ? progress.duration : (activeResolved?.durationSeconds ?? 0);

  const toggle = useCallback(async () => {
    if (!activeRef.current) {
      void play(TRACKS[0].videoId);
      return;
    }
    if (isPlaying) await TrackPlayer.pause();
    else await TrackPlayer.play();
  }, [isPlaying, play]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>On-device resolve spike</Text>
        <Text style={styles.sub}>
          Every request below leaves this phone from its own IP. No server involved. Region {CONFIG.gl}/{CONFIG.hl}.
        </Text>

        <RuntimePanel
          lines={runtimeLines}
          iframeResult={iframeResult}
          iframeBusy={iframeBusy}
          echoLines={echoLines}
          echoError={echoError}
          echoBusy={echoBusy}
          onEcho={async () => {
            setEchoBusy(true);
            setEchoError(null);
            try {
              const lines = await probeHeaderEcho();
              setEchoLines(lines);
              lines.forEach((l) => log(`echo ${l.ok ? 'PASS' : 'FAIL'} ${l.header}: ${l.ok ? 'unchanged' : `got ${l.received ?? 'MISSING'}`}`));
            } catch (e) {
              setEchoError(errMsg(e));
              log(`header echo failed: ${errMsg(e)}`);
            }
            setEchoBusy(false);
          }}
          onRunChecks={() => {
            const lines = runRuntimeChecks();
            setRuntimeLines(lines);
            lines.forEach((l) => log(`runtime ${l.ok ? 'PASS' : 'FAIL'} ${l.name}: ${l.detail}`));
          }}
          onProbeIframe={async () => {
            setIframeBusy(true);
            const result = await probeIframeApi();
            setIframeResult(result);
            log(`iframe_api probe: ${result}`);
            setIframeBusy(false);
          }}
        />

        <Text style={styles.section}>Tracks</Text>
        {TRACKS.map((seed) => {
          const entry = entries[seed.videoId];
          return (
            <TrackRow
              key={seed.videoId}
              seed={seed}
              phase={entry?.phase ?? 'idle'}
              resolved={entry?.resolved}
              isActive={activeId === seed.videoId}
              isPlaying={isPlaying}
              onPress={() => void play(seed.videoId)}
            />
          );
        })}

        <DiagnosticsPanel
          seed={activeSeed}
          entry={activeEntry}
          now={now}
          playerState={String(state ?? 'none')}
          playerError={playerError}
          useClientUa={useClientUa}
          preferWebm={preferWebm}
          clientHeaders={clientHeaders}
          onToggleClientHeaders={setClientHeaders}
          onToggleClientUa={setUseClientUa}
          onTogglePreferWebm={setPreferWebm}
          onResolve={() => activeId && void resolve(activeId, true)}
          onProbe={() => activeResolved && activeId && void runProbe(activeId, activeResolved)}
          onSpeed={async () => {
            if (!activeId || !activeResolved) return;
            patch(activeId, { busy: 'speed', speedError: undefined });
            try {
              const speed = await speedTest(activeResolved.stream.url, clientUa());
              patch(activeId, { speed, busy: undefined });
              log(`speed ${activeId}: ${speed.kbps} kbps`);
            } catch (e) {
              patch(activeId, { speed: undefined, speedError: errMsg(e), busy: undefined });
              log(`speed ${activeId} failed: ${errMsg(e)}`);
            }
          }}
          onPlay={() => activeId && void play(activeId)}
        />

        <MatrixPanel
          trackLabel={activeResolved?.title ?? activeSeed?.label}
          rows={matrixRows}
          busy={matrixBusy}
          disabled={!activeId}
          onRun={async () => {
            if (!activeId) return;
            setMatrixRows([]);
            setMatrixBusy(true);
            try {
              await runClientMatrix(activeId, (row) => setMatrixRows((prev) => [...prev, row]));
            } catch (e) {
              log(`matrix failed: ${errMsg(e)}`);
            }
            setMatrixBusy(false);
          }}
        />

        <LogPanel
          lines={logLines}
          onShare={() => void Share.share({ message: getLog().join('\n') })}
          onClear={clearLog}
        />
      </ScrollView>

      <MiniPlayer
        title={activeResolved?.title ?? activeSeed?.label}
        artist={activeResolved?.author}
        artwork={activeResolved?.thumbnail}
        isPlaying={isPlaying}
        isBuffering={isBuffering || activeEntry?.phase === 'resolving'}
        position={progress.position}
        duration={duration}
        buffered={progress.buffered}
        onToggle={() => void toggle()}
        onNext={() => step(1)}
        onPrevious={() => step(-1)}
        onJump={(seconds) => void TrackPlayer.seekBy(seconds)}
        onSeekFraction={(fraction) => duration > 0 && void TrackPlayer.seekTo(fraction * duration)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingTop: (StatusBar.currentHeight ?? 0) + 16, paddingBottom: 240 },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: 14 },
  section: { color: colors.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
});
