import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatRupiah, formatThousandInput } from '@/core/utils/format';
import { RADIUS, SPACING, useTheme } from './theme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export function triggerLayoutTransition(reducedMotion = false) {
  if (reducedMotion) return;
  LayoutAnimation.configureNext({
    duration: 240,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.spring, springDamping: 0.85 },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
}

export function AnimatedFadeIn({
  children,
  delay = 0,
  offset = 12,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  offset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { reducedMotion } = useTheme();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reducedMotion ? 0 : offset)).current;

  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        delay,
        tension: 65,
        friction: 11,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, opacity, reducedMotion, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

export function ScalePressable({
  children,
  onPress,
  disabled,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityState,
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  accessibilityState?: { disabled?: boolean; selected?: boolean };
  style?: StyleProp<ViewStyle>;
}) {
  const { reducedMotion } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (val: number) => {
    if (reducedMotion) return;
    Animated.spring(scale, {
      toValue: val,
      tension: 180,
      friction: 14,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => animateTo(0.95)}
      onPressOut={() => animateTo(1)}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function RollingCurrency({
  value,
  style,
  showSign = false,
  suffix = '',
  formatter,
}: {
  value: number;
  style?: StyleProp<TextStyle>;
  showSign?: boolean;
  suffix?: string;
  formatter?: (n: number) => string;
}) {
  const { reducedMotion } = useTheme();
  const animVal = useRef(new Animated.Value(value)).current;
  const [displayVal, setDisplayVal] = useState(value);
  const prevRef = useRef(value);
  const lastEmitRef = useRef(0);

  useEffect(() => {
    if (reducedMotion || Math.abs(value - prevRef.current) < 1) {
      prevRef.current = value;
      animVal.setValue(value);
      setDisplayVal(value);
      return;
    }

    const listenerId = animVal.addListener(({ value: v }) => {
      const now = Date.now();
      // Throttle state updates to avoid starving JS thread during concurrent animations.
      if (now - lastEmitRef.current >= 42) {
        lastEmitRef.current = now;
        setDisplayVal(Math.round(v));
      }
    });

    const anim = Animated.timing(animVal, {
      toValue: value,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start(() => {
      prevRef.current = value;
      setDisplayVal(value);
    });

    return () => {
      anim.stop();
      animVal.removeListener(listenerId);
    };
  }, [animVal, reducedMotion, value]);

  const text = formatter ? formatter(displayVal) : formatRupiah(displayVal, showSign);
  return <Text style={[styles.tabular, style]}>{`${text}${suffix}`}</Text>;
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  rightAction,
  showSettings = true,
}: {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
  showSettings?: boolean;
}) {
  const { theme, openSettings } = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.headerRight}>
        {rightAction}
        {showSettings ? (
          <TouchableOpacity
            onPress={openSettings}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Pengaturan"
            style={[
              styles.settingsBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="settings-outline" size={20} color={theme.text} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

export function CurrencyText({
  value,
  style,
}: {
  value: string;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[styles.tabular, style]}>{value}</Text>;
}

export function MoneyInput({
  value,
  onChangeValue,
  allowNegative = false,
  placeholder = '0',
  autoFocus,
  style,
  inputStyle,
  showPrefix = true,
  ...rest
}: {
  value: string;
  onChangeValue: (formatted: string) => void;
  allowNegative?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  showPrefix?: boolean;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'style'>) {
  const { theme } = useTheme();

  const handleChange = (raw: string) => {
    onChangeValue(formatThousandInput(raw, allowNegative));
  };

  return (
    <View
      style={[
        styles.moneyWrap,
        { backgroundColor: theme.bg, borderColor: theme.border },
        style,
      ]}
    >
      {showPrefix ? (
        <Text style={[styles.moneyPrefix, { color: theme.textSecondary }]}>Rp</Text>
      ) : null}
      <TextInput
        {...rest}
        value={value}
        onChangeText={handleChange}
        keyboardType={allowNegative ? 'numbers-and-punctuation' : 'number-pad'}
        placeholder={placeholder}
        placeholderTextColor={theme.textMuted}
        autoFocus={autoFocus}
        style={[styles.moneyInput, { color: theme.text }, inputStyle]}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  icon,
  capsule = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'danger' | 'outline';
  icon?: keyof typeof Ionicons.glyphMap;
  capsule?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useTheme();
  const bg =
    variant === 'primary'
      ? theme.primary
      : variant === 'danger'
        ? theme.expense
        : 'transparent';
  const fg =
    variant === 'outline'
      ? theme.text
      : variant === 'danger'
        ? '#FFFFFF'
        : theme.onPrimary;
  const borderColor = variant === 'outline' ? theme.border : 'transparent';

  return (
    <ScalePressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? 1 : 0,
          borderRadius: capsule ? RADIUS.pill : RADIUS.md,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <View style={styles.buttonContent}>
          {icon ? <Ionicons name={icon} size={18} color={fg} style={styles.buttonIcon} /> : null}
          <Text style={[styles.buttonLabel, { color: fg }]}>{label}</Text>
        </View>
      )}
    </ScalePressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
  icon,
  color,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  color?: string;
}) {
  const { theme } = useTheme();
  const activeBg = color || theme.primary;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? activeBg : theme.surfaceAlt,
          borderColor: active ? activeBg : theme.border,
        },
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={15}
          color={active ? theme.onPrimary : theme.textSecondary}
          style={styles.chipIcon}
        />
      ) : null}
      <Text
        numberOfLines={1}
        style={[
          styles.chipLabel,
          { color: active ? theme.onPrimary : theme.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function ProgressBar({
  ratio,
  color,
  height = 8,
}: {
  ratio: number;
  color: string;
  height?: number;
}) {
  const { theme } = useTheme();
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <View style={[styles.progressTrack, { backgroundColor: theme.surfaceAlt, height }]}>
      <View
        style={[
          styles.progressFill,
          {
            backgroundColor: color,
            width: `${Math.round(clamped * 100)}%`,
            height,
          },
        ]}
      />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.stateBox}>
      <View style={[styles.stateIconWrap, { backgroundColor: theme.surfaceAlt }]}>
        <Ionicons name={icon} size={24} color={theme.textSecondary} />
      </View>
      <Text style={[styles.stateTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.stateMessage, { color: theme.textSecondary }]}>{message}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton label={actionLabel} onPress={onAction} capsule style={styles.stateBtn} />
      ) : null}
    </View>
  );
}

export function LoadingState({ message = 'Memuat data lokal...' }: { message?: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.stateBox}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.stateMessage, { color: theme.textSecondary, marginTop: SPACING.md }]}>
        {message}
      </Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.stateBox}>
      <View style={[styles.stateIconWrap, { backgroundColor: theme.expenseSoft }]}>
        <Ionicons name="alert-circle-outline" size={26} color={theme.expense} />
      </View>
      <Text style={[styles.stateTitle, { color: theme.text }]}>Terjadi kendala</Text>
      <Text style={[styles.stateMessage, { color: theme.textSecondary }]}>{message}</Text>
      {onRetry ? (
        <PrimaryButton
          label="Coba lagi"
          onPress={onRetry}
          variant="outline"
          capsule
          style={styles.stateBtn}
        />
      ) : null}
    </View>
  );
}

export function BottomSheetModal({
  visible,
  onClose,
  title,
  useFabCloseButton = false,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  useFabCloseButton?: boolean;
  children: React.ReactNode;
}) {
  const { theme, reducedMotion } = useTheme();
  const offscreenY = Dimensions.get('window').height + 40;
  const [rendered, setRendered] = useState(visible);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(offscreenY)).current;
  const closeMorph = useRef(new Animated.Value(0)).current;
  const closingRef = useRef(false);
  const prevVisibleRef = useRef(false);

  const dismissWithAnimation = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;

    if (reducedMotion) {
      setRendered(false);
      onClose();
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(sheetY, {
        toValue: offscreenY,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(closeMorph, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setRendered(false);
        onClose();
      }
    });
  }, [backdropOpacity, closeMorph, offscreenY, onClose, reducedMotion, sheetY]);

  // Drag handle gesture: elastic pull up, 1:1 follow down, dismiss past threshold or velocity.
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dy) > 4 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy >= 0) {
          sheetY.setValue(gs.dy);
          const fade = Math.max(0.1, 1 - gs.dy / 340);
          backdropOpacity.setValue(fade);
        } else {
          // Rubber-band resistance when pulling upward
          sheetY.setValue(gs.dy * 0.16);
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 85 || gs.vy > 0.6) {
          dismissWithAnimation();
        } else {
          Animated.parallel([
            Animated.spring(sheetY, {
              toValue: 0,
              tension: 140,
              friction: 16,
              useNativeDriver: true,
            }),
            Animated.timing(backdropOpacity, {
              toValue: 1,
              duration: 120,
              useNativeDriver: true,
            }),
          ]).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(sheetY, {
          toValue: 0,
          tension: 140,
          friction: 16,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  // Trigger open/close only on real visible transitions so closing never bounces back up.
  useEffect(() => {
    const wasVisible = prevVisibleRef.current;
    prevVisibleRef.current = visible;

    if (visible && !wasVisible) {
      closingRef.current = false;
      setRendered(true);
      if (reducedMotion) {
        backdropOpacity.setValue(1);
        sheetY.setValue(0);
        closeMorph.setValue(1);
      } else {
        backdropOpacity.setValue(0);
        sheetY.setValue(offscreenY);
        closeMorph.setValue(0);
        // Wait one frame after mounting the Modal window before starting the slide-up.
        requestAnimationFrame(() => {
          Animated.parallel([
            Animated.timing(backdropOpacity, {
              toValue: 1,
              duration: 280,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(sheetY, {
              toValue: 0,
              duration: 340,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(closeMorph, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]).start();
        });
      }
    } else if (!visible && wasVisible) {
      if (closingRef.current) {
        setRendered(false);
        return;
      }
      if (reducedMotion) {
        setRendered(false);
      } else {
        closingRef.current = true;
        Animated.parallel([
          Animated.timing(backdropOpacity, {
            toValue: 0,
            duration: 220,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(sheetY, {
            toValue: offscreenY,
            duration: 260,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(closeMorph, {
            toValue: 0,
            duration: 220,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => {
          setRendered(false);
        });
      }
    }
  }, [backdropOpacity, closeMorph, offscreenY, reducedMotion, sheetY, visible]);

  if (!rendered) return null;

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      hardwareAccelerated
      onRequestClose={dismissWithAnimation}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.scrim, opacity: backdropOpacity },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={dismissWithAnimation} />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheetContainer,
            useFabCloseButton && styles.sheetContainerWithFab,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              transform: [{ translateY: sheetY }],
            },
          ]}
        >
          <View {...panResponder.panHandlers} style={styles.sheetDragArea}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.border }]} />
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>{title}</Text>
              {!useFabCloseButton ? (
                <TouchableOpacity
                  onPress={dismissWithAnimation}
                  accessibilityRole="button"
                  accessibilityLabel="Tutup"
                  style={styles.sheetCloseBtn}
                >
                  <Ionicons name="close" size={22} color={theme.textSecondary} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
          {children}
        </Animated.View>

        {useFabCloseButton ? (
          <Animated.View
            style={[
              styles.modalFabWrap,
              {
                opacity: backdropOpacity,
                transform: [
                  {
                    scale: closeMorph.interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: [0.82, 1.12, 1],
                    }),
                  },
                ],
              },
            ]}
          >
            <ScalePressable
              onPress={dismissWithAnimation}
              accessibilityLabel="Tutup"
              style={[styles.modalFabBtn, { backgroundColor: theme.expense }]}
            >
              <Animated.View
                style={{
                  transform: [
                    {
                      rotate: closeMorph.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '45deg'],
                      }),
                    },
                  ],
                }}
              >
                <Ionicons name="add" size={28} color="#FFFFFF" />
              </Animated.View>
            </ScalePressable>
          </Animated.View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  headerLeft: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  headerSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  moneyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
  },
  moneyPrefix: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 6,
  },
  moneyInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    paddingVertical: 10,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonIcon: {
    marginRight: SPACING.sm,
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipIcon: {
    marginRight: 6,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  progressTrack: {
    width: '100%',
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  progressFill: {
    borderRadius: RADIUS.pill,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxxl,
    paddingHorizontal: SPACING.xl,
  },
  stateIconWrap: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  stateMessage: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  stateBtn: {
    marginTop: SPACING.lg,
    minWidth: 160,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
    maxHeight: '90%',
  },
  sheetContainerWithFab: {
    paddingBottom: Platform.OS === 'ios' ? 92 : 84,
  },
  modalFabWrap: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 26 : 18,
    alignSelf: 'center',
  },
  modalFabBtn: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDragArea: {
    paddingTop: SPACING.xs,
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: RADIUS.pill,
    alignSelf: 'center',
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sheetCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -SPACING.sm,
  },
});
