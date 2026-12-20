import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDuration } from '../core/format';
import { colors } from './theme';

interface Props {
  title?: string;
  artist?: string;
  artwork?: string;
  isPlaying: boolean;
  isBuffering: boolean;
  position: number;
  duration: number;
  buffered: number;
  onToggle: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onJump: (seconds: number) => void;
  onSeekFraction: (fraction: number) => void;
}

export function MiniPlayer(p: Props) {
  const [barWidth, setBarWidth] = useState(1);
  const frac = p.duration > 0 ? Math.min(1, p.position / p.duration) : 0;
  const bufFrac = p.duration > 0 ? Math.min(1, p.buffered / p.duration) : 0;

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.bar}
        onLayout={(e) => setBarWidth(e.nativeEvent.layout.width || 1)}
        onPress={(e) => p.onSeekFraction(Math.max(0, Math.min(1, e.nativeEvent.locationX / barWidth)))}
      >
        <View style={[styles.buffered, { width: `${bufFrac * 100}%` }]} />
        <View style={[styles.fill, { width: `${frac * 100}%` }]} />
      </Pressable>
      <View style={styles.times}>
        <Text style={styles.time}>{formatDuration(p.position)}</Text>
        <Text style={styles.time}>{formatDuration(p.duration)}</Text>
      </View>

      <View style={styles.row}>
        {p.artwork ? <Image source={{ uri: p.artwork }} style={styles.art} /> : <View style={styles.art} />}
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {p.title ?? 'Nothing playing'}
          </Text>
          <Text style={styles.artist} numberOfLines={1}>
            {p.artist ?? 'Tap a track'}
          </Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={p.onPrevious} hitSlop={10}>
          <Text style={styles.ctl}>⏮</Text>
        </Pressable>
        <Pressable onPress={() => p.onJump(-10)} hitSlop={10}>
          <Text style={styles.ctlSmall}>−10</Text>
        </Pressable>
        <Pressable onPress={p.onToggle} style={styles.play} hitSlop={10}>
          {p.isBuffering ? (
            <ActivityIndicator color="#06240f" />
          ) : (
            <Text style={styles.playGlyph}>{p.isPlaying ? '⏸' : '▶'}</Text>
          )}
        </Pressable>
        <Pressable onPress={() => p.onJump(10)} hitSlop={10}>
          <Text style={styles.ctlSmall}>+10</Text>
        </Pressable>
        <Pressable onPress={p.onNext} hitSlop={10}>
          <Text style={styles.ctl}>⏭</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 14,
    paddingBottom: 28,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  bar: { height: 14, justifyContent: 'center', backgroundColor: 'transparent' },
  buffered: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.border },
  fill: { position: 'absolute', left: 0, height: 4, borderRadius: 2, backgroundColor: colors.accent },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  time: { color: colors.muted, fontSize: 11 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  art: { width: 44, height: 44, borderRadius: 6, backgroundColor: colors.border },
  info: { flex: 1 },
  title: { color: colors.text, fontSize: 14, fontWeight: '600' },
  artist: { color: colors.muted, fontSize: 12 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingHorizontal: 8 },
  ctl: { color: colors.text, fontSize: 24 },
  ctlSmall: { color: colors.text, fontSize: 14, fontWeight: '700' },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  playGlyph: { color: '#06240f', fontSize: 22 },
});
