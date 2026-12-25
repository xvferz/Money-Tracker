import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { verifyPin } from '@/core/utils/crypto';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';

interface PinLockScreenProps {
  pinHash: string;
  pinSalt: string;
  pinLength: number;
  biometricEnabled: boolean;
  onUnlock: () => void;
}

export function PinLockScreen({
  pinHash,
  pinSalt,
  pinLength,
  biometricEnabled,
  onUnlock,
}: PinLockScreenProps) {
  const { theme } = useTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const effectiveLength = Math.max(4, Math.min(6, pinLength || 4));
  const dotIndices = Array.from({ length: effectiveLength }, (_, idx) => idx);

  const tryBiometric = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) return;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Buka ArusKas',
        cancelLabel: 'Gunakan PIN',
      });
      if (result.success) {
        onUnlock();
      }
    } catch {
      // Fallback silently to PIN keypad
    }
  };

  useEffect(() => {
    if (biometricEnabled) {
      void tryBiometric();
    }
  }, [biometricEnabled]);

  const handleDigit = (digit: string) => {
    if (pin.length >= effectiveLength) return;
    const next = `${pin}${digit}`;
    setPin(next);
    setError(null);

    if (next.length === effectiveLength) {
      void (async () => {
        const ok = await verifyPin(next, pinHash, pinSalt);
        if (ok) {
          onUnlock();
        } else {
          setError('PIN salah. Silakan coba lagi.');
          setPin('');
        }
      })();
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const rows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
    [biometricEnabled ? 'bio' : '', '0', 'del'],
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={[styles.iconWrap, { backgroundColor: theme.primarySoft }]}>
        <Ionicons name="lock-closed-outline" size={28} color={theme.primary} />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>ArusKas Terkunci</Text>
      <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
        Masukkan PIN {effectiveLength} digit
      </Text>

      <View style={styles.dotsRow}>
        {dotIndices.map((idx) => (
          <View
            key={idx}
            style={[
              styles.dot,
              {
                borderColor: theme.primary,
                backgroundColor: idx < pin.length ? theme.primary : 'transparent',
              },
            ]}
          />
        ))}
      </View>

      {error ? <Text style={[styles.error, { color: theme.expense }]}>{error}</Text> : null}

      <View style={styles.pad}>
        {rows.map((row, rIdx) => (
          <View key={rIdx} style={styles.padRow}>
            {row.map((key, cIdx) => {
              if (!key) return <View key={cIdx} style={styles.padBtnEmpty} />;
              if (key === 'bio') {
                return (
                  <TouchableOpacity
                    key={cIdx}
                    onPress={() => void tryBiometric()}
                    accessibilityLabel="Gunakan biometrik"
                    style={[styles.padBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Ionicons name="finger-print-outline" size={26} color={theme.primary} />
                  </TouchableOpacity>
                );
              }
              if (key === 'del') {
                return (
                  <TouchableOpacity
                    key={cIdx}
                    onPress={handleBackspace}
                    accessibilityLabel="Hapus digit"
                    style={[styles.padBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Ionicons name="backspace-outline" size={24} color={theme.text} />
                  </TouchableOpacity>
                );
              }
              return (
                <TouchableOpacity
                  key={cIdx}
                  onPress={() => handleDigit(key)}
                  style={[styles.padBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <Text style={[styles.padText, { color: theme.text }]}>{key}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: SPACING.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
  },
  error: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: SPACING.md,
  },
  pad: {
    marginTop: SPACING.lg,
    gap: SPACING.md,
  },
  padRow: {
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  padBtnEmpty: {
    width: 72,
    height: 72,
  },
  padBtn: {
    width: 72,
    height: 72,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  padText: {
    fontSize: 24,
    fontWeight: '600',
  },
});
