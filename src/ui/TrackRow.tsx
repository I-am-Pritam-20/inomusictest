import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDuration } from '../core/format';
import type { ResolvedTrack } from '../core/resolver';
import type { SeedTrack } from '../data/tracks';
import { colors } from './theme';
import type { Phase } from './types';

interface Props {
  seed: SeedTrack;
  phase: Phase;
  resolved?: ResolvedTrack;
  isActive: boolean;
  isPlaying: boolean;
  onPress: () => void;
}

function sourceBadge(resolved?: ResolvedTrack): { text: string; color: string } {
  if (!resolved) return { text: 'not resolved', color: colors.muted };
  const { tier, muxed } = resolved.stream;
  const text = muxed ? `${tier} · muxed` : tier;
  return { text, color: tier === 'ANDROID_VR' ? colors.accent : colors.warn };
}

export function TrackRow({ seed, phase, resolved, isActive, isPlaying, onPress }: Props) {
  const badge = sourceBadge(resolved);
  const statusColor = phase === 'error' ? colors.error : phase === 'ready' ? colors.accent : colors.muted;

  return (
    <Pressable onPress={onPress} style={[styles.row, isActive && styles.active]}>
      <Image source={{ uri: `https://i.ytimg.com/vi/${seed.videoId}/hqdefault.jpg` }} style={styles.art} />
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {resolved?.title ?? seed.label}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {resolved ? `${resolved.author} · ${formatDuration(resolved.durationSeconds)}` : seed.note}
        </Text>
        <View style={styles.meta}>
          <Text style={[styles.badge, { color: badge.color, borderColor: badge.color }]}>{badge.text}</Text>
          <Text style={[styles.status, { color: statusColor }]}>{phase}</Text>
        </View>
      </View>
      <View style={styles.side}>
        {phase === 'resolving' ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text style={styles.glyph}>{isActive && isPlaying ? '⏸' : '▶'}</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  active: { borderColor: colors.accent },
  art: { width: 64, height: 64, borderRadius: 8, backgroundColor: colors.border },
  body: { flex: 1 },
  title: { color: colors.text, fontSize: 14, fontWeight: '600' },
  sub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  badge: { fontSize: 10, borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  status: { fontSize: 10 },
  side: { width: 32, alignItems: 'center' },
  glyph: { color: colors.text, fontSize: 20 },
});
