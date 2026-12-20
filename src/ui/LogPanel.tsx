import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Btn } from './Btn';
import { colors, mono } from './theme';

interface Props {
  lines: string[];
  onShare: () => void;
  onClear: () => void;
}

export function LogPanel({ lines, onShare, onClear }: Props) {
  const shown = lines.slice(-40);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.heading}>Log ({lines.length})</Text>
        <View style={styles.actions}>
          <Btn label="Share" onPress={onShare} />
          <Btn label="Clear" onPress={onClear} />
        </View>
      </View>
      {shown.length === 0 ? <Text style={styles.empty}>empty</Text> : shown.map((l, i) => <Text key={i} style={styles.line}>{l}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  heading: { color: colors.text, fontSize: 14, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 8 },
  empty: { color: colors.muted, fontSize: 12 },
  line: { ...mono, color: colors.muted, fontSize: 10, marginBottom: 2 },
});
