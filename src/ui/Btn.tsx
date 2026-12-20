import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'default' | 'accent';
}

export function Btn({ label, onPress, disabled, tone = 'default' }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        tone === 'accent' && styles.accent,
        (pressed || disabled) && styles.dim,
      ]}
    >
      <Text style={[styles.label, tone === 'accent' && styles.accentLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  accent: { backgroundColor: colors.accent, borderColor: colors.accent },
  dim: { opacity: 0.5 },
  label: { color: colors.text, fontSize: 12, fontWeight: '600' },
  accentLabel: { color: '#06240f' },
});
