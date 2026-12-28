import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { EchoLine } from '../core/experiments';
import type { CheckLine } from '../core/probes';
import { Btn } from './Btn';
import { colors } from './theme';

interface Props {
  lines: CheckLine[] | null;
  iframeResult: string | null;
  iframeBusy: boolean;
  echoLines: EchoLine[] | null;
  echoError: string | null;
  echoBusy: boolean;
  onRunChecks: () => void;
  onProbeIframe: () => void;
  onEcho: () => void;
}

export function RuntimePanel({
  lines,
  iframeResult,
  iframeBusy,
  echoLines,
  echoError,
  echoBusy,
  onRunChecks,
  onProbeIframe,
  onEcho,
}: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>Environment checks</Text>
      <Text style={styles.hint}>Answers the open questions: does this JS engine allow dynamic code, and can this device fetch the player that fails on servers?</Text>
      <View style={styles.actions}>
        <Btn label="Run runtime checks" onPress={onRunChecks} />
        <Btn label={iframeBusy ? 'Probing…' : 'Probe iframe_api + cipher'} onPress={onProbeIframe} disabled={iframeBusy} />
        <Btn label={echoBusy ? 'Echoing…' : 'Echo request headers'} onPress={onEcho} disabled={echoBusy} />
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

      {echoError ? <Text style={[styles.iframe, { color: colors.error }]}>header echo failed: {echoError}</Text> : null}
      {echoLines ? (
        <View style={styles.echo}>
          <Text style={styles.echoHead}>Headers: sent → received (httpbin.org)</Text>
          {echoLines.map((l) => (
            <View key={l.header} style={styles.line}>
              <Text style={[styles.mark, { color: l.ok ? colors.accent : colors.error }]}>{l.ok ? '✓' : '✗'}</Text>
              <Text style={styles.echoName}>{l.header}</Text>
              <Text style={styles.detail} numberOfLines={3}>
                {l.ok ? 'delivered unchanged' : `got: ${l.received ?? 'MISSING'}`}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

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
  echo: { marginTop: 12 },
  echoHead: { color: colors.muted, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6 },
  echoName: { color: colors.text, fontSize: 11, fontWeight: '600', width: 150 },
});
