import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  const { theme, reducedMotion } = useTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unlocked, setUnlocked] = useState(false);

  const effectiveLength = Math.max(4, Math.min(6, pinLength || 4));
  const dotIndices = Array.from({ length: effectiveLength }, (_, idx) => idx);

  const unlockingRef = useRef(false);
  const padOpacity = useRef(new Animated.Value(1)).current;
  const padTranslateY = useRef(new Animated.Value(0)).current;
  const welcomeOpacity = useRef(new Animated.Value(0)).current;
  const welcomeTranslateY = useRef(new Animated.Value(16)).current;
  const iconScale = useRef(new Animated.Value(1)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const screenScale = useRef(new Animated.Value(1)).current;

  const playUnlockSequence = useCallback(() => {
    if (unlockingRef.current) return;
    unlockingRef.current = true;
    setError(null);
    setUnlocked(true);

    if (reducedMotion) {
      setTimeout(onUnlock, 220);
      return;
    }

    Animated.sequence([
      Animated.parallel([
        Animated.timing(padOpacity, {
          toValue: 0,
          duration: 200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(padTranslateY, {
          toValue: 20,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.spring(iconScale, {
            toValue: 1.18,
            tension: 120,
            friction: 9,
            useNativeDriver: true,
          }),
          Animated.spring(iconScale, {
            toValue: 1,
            tension: 110,
            friction: 10,
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(welcomeOpacity, {
          toValue: 1,
          duration: 300,
          delay: 80,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(welcomeTranslateY, {
          toValue: 0,
          duration: 340,
          delay: 80,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(560),
      Animated.parallel([
        Animated.timing(screenOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(screenScale, {
          toValue: 1.04,
          duration: 280,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(({ finished }) => {
      if (finished) {
        onUnlock();
      }
    });
  }, [
    iconScale,
    onUnlock,
    padOpacity,
    padTranslateY,
    reducedMotion,
    screenOpacity,
    screenScale,
    welcomeOpacity,
    welcomeTranslateY,
  ]);

  const tryBiometric = useCallback(async () => {
    if (unlockingRef.current) return;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) return;
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Buka ArusKas',
        cancelLabel: 'Gunakan PIN',
      });
      if (result.success) {
        playUnlockSequence();
      }
    } catch {
      // Fallback silently to PIN keypad
    }
  }, [playUnlockSequence]);

  useEffect(() => {
    if (biometricEnabled) {
      void tryBiometric();
    }
  }, [biometricEnabled, tryBiometric]);

  const handleDigit = (digit: string) => {
    if (unlocked || pin.length >= effectiveLength) return;
    const next = `${pin}${digit}`;
    setPin(next);
    setError(null);

    if (next.length === effectiveLength) {
      void (async () => {
        const ok = await verifyPin(next, pinHash, pinSalt);
        if (ok) {
          playUnlockSequence();
        } else {
          setError('PIN salah. Silakan coba lagi.');
          setPin('');
        }
      })();
    }
  };

  const handleBackspace = () => {
    if (unlocked) return;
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
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: theme.bg,
          opacity: screenOpacity,
          transform: [{ scale: screenScale }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.iconWrap,
          {
            backgroundColor: unlocked ? theme.incomeSoft : theme.primarySoft,
            transform: [{ scale: iconScale }],
          },
        ]}
      >
        <Ionicons
          name={unlocked ? 'lock-open-outline' : 'lock-closed-outline'}
          size={30}
          color={unlocked ? theme.income : theme.primary}
        />
      </Animated.View>

      {!unlocked ? (
        <View style={styles.headerBlock}>
          <Text style={[styles.title, { color: theme.text }]}>ArusKas Terkunci</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Masukkan PIN {effectiveLength} digit
          </Text>
        </View>
      ) : (
        <Animated.View
          style={[
            styles.welcomeBlock,
            {
              opacity: welcomeOpacity,
              transform: [{ translateY: welcomeTranslateY }],
            },
          ]}
        >
          <Text style={[styles.welcomeTitle, { color: theme.text }]}>Selamat datang kembali</Text>
          <Text style={[styles.welcomeSub, { color: theme.income }]}>Berhasil terbuka</Text>
        </Animated.View>
      )}

      <Animated.View
        pointerEvents={unlocked ? 'none' : 'auto'}
        style={[
          styles.interactiveArea,
          {
            opacity: padOpacity,
            transform: [{ translateY: padTranslateY }],
          },
        ]}
      >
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
                      style={[
                        styles.padBtn,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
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
                      style={[
                        styles.padBtn,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <Ionicons name="backspace-outline" size={24} color={theme.text} />
                    </TouchableOpacity>
                  );
                }
                return (
                  <TouchableOpacity
                    key={cIdx}
                    onPress={() => handleDigit(key)}
                    style={[
                      styles.padBtn,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.padText, { color: theme.text }]}>{key}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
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
    width: 68,
    height: 68,
    borderRadius: RADIUS.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.lg,
  },
  headerBlock: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
  },
  welcomeBlock: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  welcomeSub: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
  },
  interactiveArea: {
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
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
