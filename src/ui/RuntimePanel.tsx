import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CheckLine } from '../core/probes';
import { Btn } from './Btn';
import { colors } from './theme';

interface Props {
  lines: CheckLine[] | null;
  iframeResult: string | null;
  iframeBusy: boolean;
  onRunChecks: () => void;
  onProbeIframe: () => void;
}

export function RuntimePanel({ lines, iframeResult, iframeBusy, onRunChecks, onProbeIframe }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Environment checks</Text>
      <Text style={styles.hint}>Answers the open questions: does this JS engine allow dynamic code, and can this device fetch the player that fails on servers?</Text>
      <View style={styles.actions}>
        <Btn label="Run runtime checks" onPress={onRunChecks} />
        <Btn label={iframeBusy ? 'Probing…' : 'Probe iframe_api + cipher'} onPress={onProbeIframe} disabled={iframeBusy} />
      </View>

      {lines?.map((l) => (
        <View key={l.name} style={styles.line}>
          <Text style={[styles.mark, { color: l.ok ? colors.accent : colors.error }]}>{l.ok ? '✓' : '✗'}</Text>
          <Text style={styles.name}>{l.name}</Text>
          <Text style={styles.detail} numberOfLines={2}>
            {l.detail}
          </Text>
        </View>
      ))}

      {iframeResult ? (
        <Text style={[styles.iframe, { color: iframeResult.startsWith('OK') ? colors.accent : colors.warn }]}>{iframeResult}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 14 },
  heading: { color: colors.text, fontSize: 14, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 11, marginTop: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  mark: { fontSize: 13, width: 14 },
  name: { color: colors.text, fontSize: 12, fontWeight: '600', width: 120 },
  detail: { color: colors.muted, fontSize: 11, flex: 1 },
  iframe: { fontSize: 11, marginTop: 10, fontFamily: 'monospace' },
});
