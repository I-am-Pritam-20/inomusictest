import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { formatBytes, formatCountdown, formatKbps } from '../core/format';
import type { SeedTrack } from '../data/tracks';
import { Btn } from './Btn';
import { colors, mono } from './theme';
import type { Entry } from './types';

interface Props {
  seed?: SeedTrack;
  entry?: Entry;
  now: number;
  playerState: string;
  playerError: string | null;
  useClientUa: boolean;
  preferWebm: boolean;
  clientHeaders: boolean;
  onToggleClientHeaders: (value: boolean) => void;
  onToggleClientUa: (value: boolean) => void;
  onTogglePreferWebm: (value: boolean) => void;
  onResolve: () => void;
  onProbe: () => void;
  onSpeed: () => void;
  onPlay: () => void;
}

function Row({ k, v, tone }: { k: string; v: string; tone?: 'ok' | 'bad' }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.k}>{k}</Text>
      <Text style={[styles.v, tone === 'ok' && { color: colors.accent }, tone === 'bad' && { color: colors.error }]}>{v}</Text>
    </View>
  );
}

export function DiagnosticsPanel(p: Props) {
  const resolved = p.entry?.resolved;
  const expiresAt = resolved?.stream.expiresAt;

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Diagnostics{p.seed ? ` · ${resolved?.title ?? p.seed.label}` : ''}</Text>

      {!p.seed ? (
        <Text style={styles.empty}>Tap a track to resolve it on this device.</Text>
      ) : (
        <>
          <Text style={styles.section}>Resolve attempts</Text>
          {(p.entry?.attempts ?? []).length === 0 ? (
            <Text style={styles.empty}>none yet</Text>
          ) : (
            p.entry?.attempts?.map((a, i) => (
              <Text key={i} style={[styles.attempt, { color: a.ok ? colors.accent : colors.error }]}>
                {a.ok ? '✓' : '✗'} {a.tier} · {a.ms}ms
                {a.playability && a.playability !== 'OK' ? ` · ${a.playability}` : ''}
                {a.reason ? ` · ${a.reason}` : ''}
                {a.note ? ` · ${a.note}` : ''}
              </Text>
            ))
          )}
          {p.entry?.error ? <Text style={styles.err}>{p.entry.error}</Text> : null}

          {resolved ? (
            <>
              <Text style={styles.section}>Chosen stream</Text>
              <Row k="source tier" v={resolved.stream.tier} tone={resolved.stream.tier === 'ANDROID_VR' ? 'ok' : undefined} />
              <Row k="resolved in" v={`${resolved.totalMs} ms`} />
              <Row k="itag / mime" v={`${resolved.stream.itag} · ${resolved.stream.mimeType.split(';')[0]}`} />
              <Row k="bitrate" v={formatKbps(resolved.stream.bitrate)} />
              <Row k="size" v={formatBytes(resolved.stream.contentLength)} />
              <Row k="muxed fallback" v={resolved.stream.muxed ? 'yes (video+audio file)' : 'no (audio-only)'} />

              <Text style={styles.section}>What YouTube recorded (from the URL)</Text>
              <Row k="egress IP seen" v={resolved.urlParams.ip ?? 'not in URL'} />
              <Row k="client (c)" v={resolved.urlParams.client ?? '–'} />
              <Row k="throttle param (n)" v={resolved.urlParams.hasN ? 'present — may throttle' : 'absent'} tone={resolved.urlParams.hasN ? 'bad' : 'ok'} />
              <Row k="ratebypass" v={resolved.urlParams.ratebypass ?? '–'} />
              <Row k="expires in" v={expiresAt ? formatCountdown(expiresAt - p.now) : 'unknown'} tone={expiresAt && expiresAt - p.now <= 0 ? 'bad' : undefined} />

              <Text style={styles.section}>CDN check from this device</Text>
              {p.entry?.probe ? (
                <Row
                  k="Range 0-1"
                  v={`HTTP ${p.entry.probe.status} in ${p.entry.probe.ms}ms${p.entry.probe.contentRange ? ` · ${p.entry.probe.contentRange}` : ''}`}
                  tone={p.entry.probe.ok ? 'ok' : 'bad'}
                />
              ) : (
                <Row k="Range 0-1" v={p.entry?.busy === 'probe' ? 'checking…' : p.entry?.probeError ?? 'not run'} tone={p.entry?.probeError ? 'bad' : undefined} />
              )}
              {p.entry?.speed ? (
                <Row k="256 KB pull" v={`${formatBytes(p.entry.speed.bytes)} in ${p.entry.speed.ms}ms · ${p.entry.speed.kbps} kbps`} tone="ok" />
              ) : (
                <Row k="256 KB pull" v={p.entry?.busy === 'speed' ? 'running…' : p.entry?.speedError ?? 'not run'} tone={p.entry?.speedError ? 'bad' : undefined} />
              )}
            </>
          ) : null}

          <Text style={styles.section}>Player</Text>
          <Row k="state" v={p.playerState} />
          <Row k="last error" v={p.playerError ?? 'none'} tone={p.playerError ? 'bad' : undefined} />

          <Text style={styles.section}>Variables to flip while testing</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Send ANDROID_VR User-Agent to the player</Text>
            <Switch value={p.useClientUa} onValueChange={p.onToggleClientUa} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Send X-YouTube-Client-* / Origin / visitor headers (yt-dlp style)</Text>
            <Switch value={p.clientHeaders} onValueChange={p.onToggleClientHeaders} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Prefer opus/webm (else AAC/m4a)</Text>
            <Switch value={p.preferWebm} onValueChange={p.onTogglePreferWebm} />
          </View>

          <View style={styles.actions}>
            <Btn label="Re-resolve" onPress={p.onResolve} />
            <Btn label="Check URL" onPress={p.onProbe} disabled={!resolved} />
            <Btn label="Speed test" onPress={p.onSpeed} disabled={!resolved} />
            <Btn label="Play" onPress={p.onPlay} tone="accent" />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 8 },
  heading: { color: colors.text, fontSize: 14, fontWeight: '700' },
  section: { color: colors.muted, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 14, marginBottom: 4 },
  empty: { color: colors.muted, fontSize: 12, marginTop: 6 },
  attempt: { ...mono, fontSize: 11, marginBottom: 2 },
  err: { color: colors.error, fontSize: 12, marginTop: 6 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  k: { color: colors.muted, fontSize: 12 },
  v: { ...mono, color: colors.text, fontSize: 12, flexShrink: 1, textAlign: 'right' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  switchLabel: { color: colors.text, fontSize: 12, flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
});
