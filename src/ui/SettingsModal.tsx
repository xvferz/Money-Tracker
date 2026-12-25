import React, { useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { setMeta } from '@/core/db/repositories';
import { createPinHash } from '@/core/utils/crypto';
import { BottomSheetModal, PrimaryButton } from './components';
import { PALETTE_OPTIONS, RADIUS, SPACING, useTheme } from './theme';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  pinEnabled: boolean;
  biometricEnabled: boolean;
  onRefresh: () => void;
  onOpenBackup: () => void;
}

export function SettingsModal({
  visible,
  onClose,
  pinEnabled,
  biometricEnabled,
  onRefresh,
  onOpenBackup,
}: SettingsModalProps) {
  const { theme, paletteId, setPaletteId, toggleTheme } = useTheme();
  const [pinDraft, setPinDraft] = useState('');
  const [settingPin, setSettingPin] = useState(false);
  const switchAnchorRef = useRef<React.ComponentRef<typeof View> | null>(null);

  const handleToggleThemeFromSwitch = () => {
    const node = switchAnchorRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        toggleTheme({ x: x + width / 2, y: y + height / 2 });
      });
    } else {
      toggleTheme();
    }
  };

  const handleSavePin = async () => {
    const cleaned = pinDraft.replace(/[^0-9]/g, '');
    if (cleaned.length < 4 || cleaned.length > 6) {
      Alert.alert('PIN tidak valid', 'Masukkan 4 sampai 6 digit angka.');
      return;
    }
    const { hash, salt } = await createPinHash(cleaned);
    await setMeta('pin_hash', hash);
    await setMeta('pin_salt', salt);
    await setMeta('pin_length', String(cleaned.length));
    setPinDraft('');
    setSettingPin(false);
    onRefresh();
    Alert.alert('Aktif', `Kunci PIN (${cleaned.length} digit) sudah diaktifkan.`);
  };

  const handleDisablePin = async () => {
    await setMeta('pin_hash', '');
    await setMeta('pin_salt', '');
    await setMeta('pin_length', '');
    await setMeta('biometric_enabled', '0');
    onRefresh();
  };

  const handleToggleBiometric = async (next: boolean) => {
    if (next) {
      if (!pinEnabled) {
        Alert.alert('Aktifkan PIN dulu', 'Siapkan PIN cadangan sebelum mengaktifkan biometrik.');
        return;
      }
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        Alert.alert('Tidak tersedia', 'Biometrik belum aktif di perangkat ini.');
        return;
      }
    }
    await setMeta('biometric_enabled', next ? '1' : '0');
    onRefresh();
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title="Pengaturan">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        {/* Theme Mode */}
        <View style={[styles.rowCard, { backgroundColor: theme.bg, borderColor: theme.border }]}>
          <View style={styles.rowLeft}>
            <Ionicons
              name={theme.mode === 'dark' ? 'moon-outline' : 'sunny-outline'}
              size={20}
              color={theme.primary}
            />
            <View>
              <Text style={[styles.rowTitle, { color: theme.text }]}>Mode Gelap</Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                {theme.mode === 'dark' ? 'Tampilan gelap aktif' : 'Tampilan terang aktif'}
              </Text>
            </View>
          </View>
          <View ref={switchAnchorRef} collapsable={false}>
            <Switch
              value={theme.mode === 'dark'}
              onValueChange={handleToggleThemeFromSwitch}
              trackColor={{ true: theme.primary }}
            />
          </View>
        </View>

        {/* Color Palette Picker */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Palet Warna</Text>
          <View style={styles.paletteGrid}>
            {PALETTE_OPTIONS.map((opt) => {
              const selected = opt.id === paletteId;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => setPaletteId(opt.id)}
                  activeOpacity={0.78}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.paletteItem,
                    {
                      backgroundColor: selected ? theme.primarySoft : theme.bg,
                      borderColor: selected ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: opt.swatch }]}>
                    {selected ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
                  </View>
                  <Text
                    style={[
                      styles.paletteLabel,
                      { color: selected ? theme.primary : theme.text },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Security */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>Keamanan</Text>
          <View style={[styles.groupCard, { backgroundColor: theme.bg, borderColor: theme.border }]}>
            <View style={styles.groupRow}>
              <View style={styles.flexOne}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>Kunci PIN</Text>
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                  {pinEnabled ? 'Aktif (SHA-256 lokal)' : 'Nonaktif'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  if (pinEnabled) {
                    Alert.alert('Nonaktifkan PIN', 'Hapus kunci PIN dari aplikasi?', [
                      { text: 'Batal', style: 'cancel' },
                      {
                        text: 'Hapus',
                        style: 'destructive',
                        onPress: () => void handleDisablePin(),
                      },
                    ]);
                  } else {
                    setSettingPin((v) => !v);
                  }
                }}
                style={[
                  styles.smallPill,
                  { backgroundColor: pinEnabled ? theme.expenseSoft : theme.primarySoft },
                ]}
              >
                <Text
                  style={[
                    styles.smallPillText,
                    { color: pinEnabled ? theme.expense : theme.primary },
                  ]}
                >
                  {pinEnabled ? 'Hapus' : settingPin ? 'Batal' : 'Atur PIN'}
                </Text>
              </TouchableOpacity>
            </View>

            {settingPin && !pinEnabled ? (
              <View style={styles.pinSetupBox}>
                <TextInput
                  value={pinDraft}
                  onChangeText={setPinDraft}
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={6}
                  placeholder="4–6 digit angka"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.pinInput,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />
                <PrimaryButton label="Simpan" capsule onPress={() => void handleSavePin()} />
              </View>
            ) : null}

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.groupRow}>
              <View style={styles.flexOne}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>Biometrik</Text>
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                  Sidik jari / wajah (perlu PIN)
                </Text>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={(v) => void handleToggleBiometric(v)}
                trackColor={{ true: theme.primary }}
              />
            </View>
          </View>
        </View>

        {/* Shortcut to Backup */}
        <TouchableOpacity
          onPress={() => {
            onClose();
            onOpenBackup();
          }}
          style={[styles.rowCard, { backgroundColor: theme.bg, borderColor: theme.border }]}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="archive-outline" size={20} color={theme.primary} />
            <View>
              <Text style={[styles.rowTitle, { color: theme.text }]}>Backup & Restore</Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                Ekspor/impor .xlsx, .csv, atau .json
              </Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
        </TouchableOpacity>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 2,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 2,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  paletteItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  swatch: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  flexOne: {
    flex: 1,
  },
  smallPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  smallPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pinSetupBox: {
    gap: SPACING.sm,
  },
  pinInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    fontSize: 15,
  },
  divider: {
    height: 1,
  },
});
