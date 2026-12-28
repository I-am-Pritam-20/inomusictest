import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MatrixRow } from '../core/experiments';
import { Btn } from './Btn';
import { colors, mono } from './theme';

interface Props {
  trackLabel?: string;
  rows: MatrixRow[];
  busy: boolean;
  disabled: boolean;
  onRun: () => void;
}

type Tone = 'good' | 'meh' | 'bad';

function toneOf(r: MatrixRow): Tone {
  if (r.error || r.playability !== 'OK') return 'bad';
  const cdnOk = r.cdnStatus === 200 || r.cdnStatus === 206;
  if (r.directUrls > 0 && cdnOk) return 'good';
  if (r.directUrls > 0 || r.cipheredUrls > 0) return 'meh';
  return 'bad';
}

const TONE_COLOR: Record<Tone, string> = { good: colors.accent, meh: colors.warn, bad: colors.error };
const TONE_MARK: Record<Tone, string> = { good: '✓', meh: '~', bad: '✗' };

function detail(r: MatrixRow): string {
  const parts = [r.playability ?? 'ERR'];
  if (r.reason) parts.push(r.reason);
  parts.push(`audio ${r.audioFormats} (direct ${r.directUrls} / cipher ${r.cipheredUrls})`);
  if (r.sabr) parts.push('SABR only');
  if (r.hasN !== undefined) parts.push(`n:${r.hasN ? 'yes' : 'no'}`);
  if (r.cdnStatus) parts.push(`CDN ${r.cdnStatus}`);
  parts.push(`${r.ms}ms`);
  if (r.error) parts.push(r.error);
  return parts.join(' · ');
}

export function MatrixPanel({ trackLabel, rows, busy, disabled, onRun }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Client matrix{trackLabel ? ` · ${trackLabel}` : ''}</Text>
      <Text style={styles.hint}>
        Asks YouTube about this track as 10 different clients from this device. ✓ direct URL and CDN serves it, ~ usable
        only after the cipher is solved, ✗ blocked or nothing playable.
      </Text>
      <View style={styles.actions}>
        <Btn label={busy ? 'Running…' : 'Run client matrix'} onPress={onRun} disabled={busy || disabled} />
      </View>
      {rows.map((r, i) => {
        const tone = toneOf(r);
        return (
          <View key={`${r.id}-${i}`} style={styles.row}>
            <Text style={[styles.mark, { color: TONE_COLOR[tone] }]}>{TONE_MARK[tone]}</Text>
            <View style={styles.body}>
              <Text style={styles.label}>{r.label}</Text>
              <Text style={styles.detail}>{detail(r)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 14 },
  heading: { color: colors.text, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 11, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  mark: { fontSize: 14, width: 14, fontWeight: '700' },
  body: { flex: 1 },
  label: { color: colors.text, fontSize: 12, fontWeight: '600' },
  detail: { ...mono, color: colors.muted, fontSize: 10, marginTop: 2 },
});
