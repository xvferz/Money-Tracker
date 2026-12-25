import React, { useMemo, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  WALLET_TYPE_ICONS,
  WALLET_TYPE_LABELS,
  type CategoryType,
  type CategoryWithMeta,
  type WalletType,
  type WalletWithBalance,
} from '@/core/models';
import {
  archiveOrDeleteCategory,
  archiveOrDeleteWallet,
  createCategory,
  createWallet,
  reconcileWalletBalance,
  updateWallet,
} from '@/core/db/repositories';
import { formatRupiah, formatThousandInput, parseIntegerInput } from '@/core/utils/format';
import { BackupPanel } from '@/features/backup/BackupPanel';
import {
  BottomSheetModal,
  Card,
  Chip,
  CurrencyText,
  MoneyInput,
  PrimaryButton,
  ScreenHeader,
} from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';

interface WalletsDataScreenProps {
  wallets: WalletWithBalance[];
  categories: CategoryWithMeta[];
  lastBackupAt: string;
  refreshing: boolean;
  onRefresh: () => void;
}

const WALLET_TYPES: WalletType[] = ['cash', 'bank', 'ewallet', 'savings', 'credit', 'paylater'];
const CATEGORY_COLORS = ['#0F5C4D', '#1B5E8A', '#A84A2F', '#63408C', '#B84A62', '#B07B18', '#5C6B73'];

export const WalletsDataScreen = React.memo(function WalletsDataScreen({
  wallets,
  categories,
  lastBackupAt,
  refreshing,
  onRefresh,
}: WalletsDataScreenProps) {
  const { theme } = useTheme();

  // Wallet modal state
  const [walletModal, setWalletModal] = useState(false);
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [wName, setWName] = useState('');
  const [wType, setWType] = useState<WalletType>('ewallet');
  const [wInitial, setWInitial] = useState('');
  const [wIncludeSafe, setWIncludeSafe] = useState(true);

  // Reconcile modal
  const [recWallet, setRecWallet] = useState<WalletWithBalance | null>(null);
  const [recActual, setRecActual] = useState('');

  // Category modal
  const [catModal, setCatModal] = useState(false);
  const [cName, setCName] = useState('');
  const [cType, setCType] = useState<CategoryType>('expense');
  const [cColor, setCColor] = useState(CATEGORY_COLORS[0]);
  const [cParentId, setCParentId] = useState<string | null>(null);

  const activeWallets = useMemo(() => wallets.filter((w) => w.is_archived === 0), [wallets]);
  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_archived === 0),
    [categories]
  );
  const parentCandidates = useMemo(
    () => activeCategories.filter((c) => c.type === cType && !c.parent_id),
    [activeCategories, cType]
  );

  const openAddWallet = (w?: WalletWithBalance) => {
    if (w) {
      setEditingWalletId(w.id);
      setWName(w.name);
      setWType(w.type);
      setWInitial(formatThousandInput(String(w.initial_balance), true));
      setWIncludeSafe(w.include_in_safe_to_spend === 1);
    } else {
      setEditingWalletId(null);
      setWName('');
      setWType('ewallet');
      setWInitial('0');
      setWIncludeSafe(true);
    }
    setWalletModal(true);
  };

  const handleSaveWallet = async () => {
    try {
      const payload = {
        name: wName,
        type: wType,
        initial_balance: parseIntegerInput(wInitial),
        include_in_safe_to_spend: wIncludeSafe,
      };
      if (editingWalletId) await updateWallet(editingWalletId, payload);
      else await createWallet(payload);
      setWalletModal(false);
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Periksa data dompet.');
    }
  };

  const handleReconcile = async () => {
    if (!recWallet) return;
    try {
      await reconcileWalletBalance({
        wallet_id: recWallet.id,
        actual_balance: parseIntegerInput(recActual),
      });
      setRecWallet(null);
      onRefresh();
      Alert.alert('Berhasil', 'Transaksi penyesuaian saldo berhasil dicatat.');
    } catch (err) {
      Alert.alert('Info', err instanceof Error ? err.message : 'Gagal menyesuaikan saldo.');
    }
  };

  const handleSaveCategory = async () => {
    try {
      await createCategory({
        name: cName,
        type: cType,
        icon: cType === 'income' ? 'cash-outline' : 'pricetag-outline',
        color: cColor,
        parent_id: cParentId,
      });
      setCatModal(false);
      setCName('');
      setCParentId(null);
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Periksa nama kategori.');
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
      bounces
      overScrollMode="always"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
      }
    >
      <ScreenHeader
        title="Dompet & Data"
        subtitle="Kelola dompet, kategori, dan backup"
      />

      {/* Wallets Section */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionTop}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Dompet ({activeWallets.length})
          </Text>
          <TouchableOpacity onPress={() => openAddWallet()} style={styles.linkBtn}>
            <Ionicons name="add-circle-outline" size={18} color={theme.primary} />
            <Text style={[styles.linkText, { color: theme.primary }]}>Tambah</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.gapSm}>
          {activeWallets.map((w) => (
            <Card key={w.id} style={styles.walletCard}>
              <View style={styles.walletTop}>
                <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
                  <Ionicons
                    name={(WALLET_TYPE_ICONS[w.type] as keyof typeof Ionicons.glyphMap) || 'wallet-outline'}
                    size={20}
                    color={theme.primary}
                  />
                </View>
                <View style={styles.flexOne}>
                  <Text style={[styles.walletName, { color: theme.text }]}>{w.name}</Text>
                  <Text style={[styles.walletMeta, { color: theme.textMuted }]}>
                    {WALLET_TYPE_LABELS[w.type]}
                    {w.include_in_safe_to_spend === 1 ? '' : ' · Di luar Safe-to-Spend'}
                  </Text>
                </View>
                <CurrencyText
                  value={formatRupiah(w.current_balance)}
                  style={[
                    styles.walletBal,
                    { color: w.current_balance < 0 ? theme.expense : theme.text },
                  ]}
                />
              </View>

              <View style={styles.walletActions}>
                <TouchableOpacity
                  onPress={() => {
                    setRecWallet(w);
                    setRecActual(formatThousandInput(String(w.current_balance), true));
                  }}
                  style={[styles.miniBtn, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={[styles.miniBtnText, { color: theme.text }]}>Sesuaikan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openAddWallet(w)}
                  style={[styles.miniBtn, { backgroundColor: theme.surfaceAlt }]}
                >
                  <Text style={[styles.miniBtnText, { color: theme.text }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    Alert.alert(
                      'Arsipkan / Hapus Dompet',
                      w.tx_count > 0
                        ? `"${w.name}" sudah memiliki transaksi dan akan diarsipkan.`
                        : `Hapus "${w.name}" permanen?`,
                      [
                        { text: 'Batal', style: 'cancel' },
                        {
                          text: w.tx_count > 0 ? 'Arsipkan' : 'Hapus',
                          style: 'destructive',
                          onPress: () => {
                            void archiveOrDeleteWallet(w.id)
                              .then(onRefresh)
                              .catch((err) => Alert.alert('Gagal', err.message));
                          },
                        },
                      ]
                    );
                  }}
                  style={styles.iconAction}
                >
                  <Ionicons name="archive-outline" size={18} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
            </Card>
          ))}
        </View>
      </View>

      {/* Categories Section */}
      <View style={styles.sectionBlock}>
        <View style={styles.sectionTop}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Kategori ({activeCategories.length})
          </Text>
          <TouchableOpacity onPress={() => setCatModal(true)} style={styles.linkBtn}>
            <Ionicons name="add-circle-outline" size={18} color={theme.primary} />
            <Text style={[styles.linkText, { color: theme.primary }]}>Tambah</Text>
          </TouchableOpacity>
        </View>

        <Card style={styles.catListCard}>
          {activeCategories.map((c) => (
            <View
              key={c.id}
              style={[styles.catRow, { borderBottomColor: theme.border }]}
            >
              <View style={styles.catLeft}>
                <View style={[styles.catDot, { backgroundColor: c.color }]} />
                <Text style={[styles.catLabel, { color: theme.text }]}>
                  {c.parent_name ? `${c.parent_name} / ${c.name}` : c.name}
                </Text>
                <Text style={[styles.catTypeTag, { color: theme.textMuted }]}>
                  {c.type === 'income' ? 'Masuk' : 'Keluar'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    'Arsipkan Kategori',
                    `Arsipkan atau hapus kategori "${c.name}"?`,
                    [
                      { text: 'Batal', style: 'cancel' },
                      {
                        text: 'Lanjut',
                        style: 'destructive',
                        onPress: () => void archiveOrDeleteCategory(c.id).then(onRefresh),
                      },
                    ]
                  );
                }}
                style={styles.iconAction}
              >
                <Ionicons name="trash-outline" size={17} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
          ))}
        </Card>
      </View>

      {/* Backup Panel */}
      <View style={styles.sectionBlock}>
        <BackupPanel lastBackupAt={lastBackupAt} onChanged={onRefresh} />
      </View>

      {/* Wallet Modal */}
      <BottomSheetModal
        visible={walletModal}
        onClose={() => setWalletModal(false)}
        title={editingWalletId ? 'Edit Dompet' : 'Dompet Baru'}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nama Dompet</Text>
          <TextInput
            value={wName}
            onChangeText={setWName}
            placeholder="Contoh: BCA, GoPay, Kantong Darurat"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Tipe Dompet</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rowGap}>
              {WALLET_TYPES.map((t) => (
                <Chip
                  key={t}
                  label={WALLET_TYPE_LABELS[t]}
                  active={wType === t}
                  onPress={() => setWType(t)}
                />
              ))}
            </View>
          </ScrollView>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Saldo Awal (Rp)</Text>
          <MoneyInput
            value={wInitial}
            onChangeValue={setWInitial}
            allowNegative
            placeholder="0"
          />
          <View style={styles.switchRow}>
            <Text style={[styles.switchLabel, { color: theme.text }]}>
              Hitung ke Safe-to-Spend harian
            </Text>
            <Switch
              value={wIncludeSafe}
              onValueChange={setWIncludeSafe}
              trackColor={{ true: theme.primary }}
            />
          </View>
          <PrimaryButton
            label="Simpan Dompet"
            capsule
            onPress={() => void handleSaveWallet()}
            style={styles.modalBtn}
          />
        </ScrollView>
      </BottomSheetModal>

      {/* Reconcile Modal */}
      <BottomSheetModal
        visible={!!recWallet}
        onClose={() => setRecWallet(null)}
        title={`Sesuaikan Saldo: ${recWallet?.name || ''}`}
      >
        <Text style={[styles.label, { color: theme.textSecondary }]}>
          Saldo tercatat di aplikasi:{' '}
          {recWallet ? formatRupiah(recWallet.current_balance) : 'Rp0'}
        </Text>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Saldo Asli Saat Ini (Rp)</Text>
        <MoneyInput
          value={recActual}
          onChangeValue={setRecActual}
          allowNegative
          autoFocus
        />
        <PrimaryButton
          label="Simpan Penyesuaian"
          capsule
          onPress={() => void handleReconcile()}
          style={styles.modalBtn}
        />
      </BottomSheetModal>

      {/* Category Modal */}
      <BottomSheetModal
        visible={catModal}
        onClose={() => setCatModal(false)}
        title="Tambah Kategori / Sub-kategori"
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.rowGap}>
            <Chip
              label="Pengeluaran"
              active={cType === 'expense'}
              color={theme.expense}
              onPress={() => {
                setCType('expense');
                setCParentId(null);
              }}
            />
            <Chip
              label="Pemasukan"
              active={cType === 'income'}
              color={theme.income}
              onPress={() => {
                setCType('income');
                setCParentId(null);
              }}
            />
          </View>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nama</Text>
          <TextInput
            value={cName}
            onChangeText={setCName}
            placeholder="Contoh: Kopi & Minuman"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Induk (opsional untuk sub-kategori)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rowGap}>
              <Chip
                label="Kategori Utama"
                active={!cParentId}
                onPress={() => setCParentId(null)}
              />
              {parentCandidates.map((p) => (
                <Chip
                  key={p.id}
                  label={p.name}
                  active={cParentId === p.id}
                  onPress={() => setCParentId(p.id)}
                />
              ))}
            </View>
          </ScrollView>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Warna</Text>
          <View style={styles.colorRow}>
            {CATEGORY_COLORS.map((col) => (
              <TouchableOpacity
                key={col}
                onPress={() => setCColor(col)}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: col,
                    borderWidth: cColor === col ? 3 : 0,
                    borderColor: theme.text,
                  },
                ]}
              />
            ))}
          </View>
          <PrimaryButton
            label="Simpan Kategori"
            capsule
            onPress={() => void handleSaveCategory()}
            style={styles.modalBtn}
          />
        </ScrollView>
      </BottomSheetModal>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingBottom: 112,
    gap: SPACING.lg,
  },
  sectionBlock: {
    marginHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  gapSm: {
    gap: SPACING.sm,
  },
  walletCard: {
    gap: SPACING.md,
  },
  walletTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
  walletName: {
    fontSize: 15,
    fontWeight: '700',
  },
  walletMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  walletBal: {
    fontSize: 15,
    fontWeight: '700',
  },
  walletActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  miniBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  miniBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconAction: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  catListCard: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  catDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.pill,
  },
  catLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  catTypeTag: {
    fontSize: 11,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: SPACING.md,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    fontSize: 14,
  },
  rowGap: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  colorRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
  },
  modalBtn: {
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
});
