import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  CategoryWithMeta,
  TransactionDetailed,
  TransactionType,
  WalletWithBalance,
} from '@/core/models';
import {
  deleteTransaction,
  reconcileWalletBalance,
  saveTransaction,
} from '@/core/db/repositories';
import {
  formatRupiah,
  parseUnsignedIntegerInput,
  safeParseTags,
  toIsoDateTime,
} from '@/core/utils/format';
import { parseQuickEntry } from '@/core/utils/quickParser';
import { BottomSheetModal, Chip, CurrencyText, PrimaryButton } from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';

interface QuickAddModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  wallets: WalletWithBalance[];
  categories: CategoryWithMeta[];
  editingTx?: TransactionDetailed | null;
  initialMode?: 'tap' | 'text';
  initialType?: TransactionType;
  initialWalletId?: string | null;
}

export function QuickAddModal({
  visible,
  onClose,
  onSaved,
  wallets,
  categories,
  editingTx,
  initialMode = 'tap',
  initialType = 'expense',
  initialWalletId,
}: QuickAddModalProps) {
  const { theme } = useTheme();
  const activeWallets = useMemo(() => wallets.filter((w) => w.is_archived === 0), [wallets]);
  const activeCategories = useMemo(() => categories.filter((c) => c.is_archived === 0), [categories]);

  const [mode, setMode] = useState<'tap' | 'text'>(initialMode);
  const [txType, setTxType] = useState<TransactionType>(initialType);
  const [amountRaw, setAmountRaw] = useState('');
  const [adminFeeRaw, setAdminFeeRaw] = useState('');
  const [walletId, setWalletId] = useState<string>('');
  const [toWalletId, setToWalletId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [dateStr, setDateStr] = useState(toIsoDateTime());
  const [quickText, setQuickText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    setSaving(false);

    if (editingTx) {
      setMode('tap');
      setTxType(editingTx.type);
      setAmountRaw(editingTx.type === 'adjustment' ? String(editingTx.amount) : String(Math.abs(editingTx.amount)));
      setAdminFeeRaw(editingTx.admin_fee > 0 ? String(editingTx.admin_fee) : '');
      setWalletId(editingTx.wallet_id);
      setToWalletId(editingTx.to_wallet_id || '');
      setCategoryId(editingTx.category_id);
      setNote(editingTx.note);
      setTagsRaw(safeParseTags(editingTx.tags).join(', '));
      setDateStr(editingTx.date);
      setQuickText('');
    } else {
      setMode(initialMode);
      setTxType(initialType);
      setAmountRaw('');
      setAdminFeeRaw('');
      const defaultWallet = initialWalletId || activeWallets[0]?.id || '';
      setWalletId(defaultWallet);
      const secondWallet = activeWallets.find((w) => w.id !== defaultWallet);
      setToWalletId(secondWallet?.id || '');
      const firstCat = activeCategories.find(
        (c) => c.type === (initialType === 'income' ? 'income' : 'expense')
      );
      setCategoryId(firstCat?.id || null);
      setNote('');
      setTagsRaw('');
      setDateStr(toIsoDateTime());
      setQuickText('');
    }
  }, [visible, editingTx, initialMode, initialType, initialWalletId, activeWallets, activeCategories]);

  const parsedPreview = useMemo(
    () => parseQuickEntry(quickText, activeWallets, activeCategories),
    [quickText, activeWallets, activeCategories]
  );

  const filteredCategories = useMemo(() => {
    const targetType = txType === 'income' ? 'income' : 'expense';
    return activeCategories.filter((c) => c.type === targetType);
  }, [activeCategories, txType]);

  const selectedWallet = useMemo(
    () => activeWallets.find((w) => w.id === walletId),
    [activeWallets, walletId]
  );

  const adjustmentDiff = useMemo(() => {
    if (txType !== 'adjustment' || editingTx || !selectedWallet) return 0;
    const actual = parseUnsignedIntegerInput(amountRaw);
    return actual - selectedWallet.current_balance;
  }, [txType, editingTx, selectedWallet, amountRaw]);

  const handleApplyQuickText = (saveImmediately: boolean) => {
    if (parsedPreview.amount <= 0) {
      setErrorMsg('Nominal tidak terbaca. Contoh: "kopi 25rb gopay" atau "gaji 5jt bca".');
      return;
    }
    setErrorMsg(null);
    setTxType(parsedPreview.type);
    setAmountRaw(String(parsedPreview.amount));
    setAdminFeeRaw(parsedPreview.adminFee > 0 ? String(parsedPreview.adminFee) : '');
    if (parsedPreview.walletId) setWalletId(parsedPreview.walletId);
    if (parsedPreview.toWalletId) setToWalletId(parsedPreview.toWalletId);
    if (parsedPreview.categoryId) setCategoryId(parsedPreview.categoryId);
    setNote(parsedPreview.note);
    setTagsRaw(parsedPreview.tags.join(', '));

    if (saveImmediately) {
      void submitValues({
        type: parsedPreview.type,
        amount: parsedPreview.amount,
        adminFee: parsedPreview.adminFee,
        wId: parsedPreview.walletId || walletId,
        twId: parsedPreview.toWalletId || toWalletId,
        cId: parsedPreview.categoryId,
        txNote: parsedPreview.note,
        tags: parsedPreview.tags,
        date: toIsoDateTime(),
      });
    } else {
      setMode('tap');
    }
  };

  const submitValues = async (params: {
    type: TransactionType;
    amount: number;
    adminFee: number;
    wId: string;
    twId: string;
    cId: string | null;
    txNote: string;
    tags: string[];
    date: string;
  }) => {
    try {
      setSaving(true);
      setErrorMsg(null);

      if (params.type === 'adjustment' && !editingTx) {
        await reconcileWalletBalance({
          wallet_id: params.wId,
          actual_balance: params.amount,
          note: params.txNote,
        });
      } else {
        await saveTransaction({
          id: editingTx?.id,
          type: params.type,
          amount: params.amount,
          admin_fee: params.adminFee,
          wallet_id: params.wId,
          to_wallet_id: params.type === 'transfer' ? params.twId : null,
          category_id: params.type === 'income' || params.type === 'expense' ? params.cId : null,
          date: params.date,
          note: params.txNote,
          tags: params.tags,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    const isEditingAdjustment = txType === 'adjustment' && !!editingTx;
    const numericAmount = isEditingAdjustment
      ? Number.parseInt(amountRaw.replace(/[^0-9-]/g, ''), 10) || 0
      : parseUnsignedIntegerInput(amountRaw);
    const adminFee = txType === 'transfer' ? parseUnsignedIntegerInput(adminFeeRaw) : 0;
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter((s) => s.length > 0);

    if (txType === 'transfer' && walletId === toWalletId) {
      setErrorMsg('Dompet asal dan tujuan tidak boleh sama.');
      return;
    }

    if (txType === 'adjustment' && !editingTx && amountRaw.trim() === '') {
      setErrorMsg('Masukkan saldo asli saat ini pada dompet yang dipilih.');
      return;
    }

    if (txType !== 'adjustment' && numericAmount <= 0) {
      setErrorMsg('Masukkan nominal lebih dari Rp0.');
      return;
    }

    void submitValues({
      type: txType,
      amount: numericAmount,
      adminFee,
      wId: walletId,
      twId: toWalletId,
      cId: categoryId,
      txNote: note,
      tags,
      date: dateStr,
    });
  };

  const handleDelete = () => {
    if (!editingTx) return;
    Alert.alert(
      'Hapus Transaksi',
      'Transaksi ini akan dihapus dan saldo dompet akan dihitung ulang otomatis.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await deleteTransaction(editingTx.id);
                onSaved();
                onClose();
              } catch (err) {
                setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus.');
              }
            })();
          },
        },
      ]
    );
  };

  const previewWalletName =
    activeWallets.find((w) => w.id === parsedPreview.walletId)?.name || 'Belum dipilih';
  const previewToWalletName =
    activeWallets.find((w) => w.id === parsedPreview.toWalletId)?.name || 'Belum dipilih';
  const previewCategoryName =
    activeCategories.find((c) => c.id === parsedPreview.categoryId)?.name || 'Lainnya';

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title={editingTx ? 'Edit Transaksi' : 'Catat Cepat'}
    >
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {!editingTx ? (
          <View style={[styles.modeSwitch, { backgroundColor: theme.surfaceAlt }]}>
            <TouchableOpacity
              onPress={() => setMode('tap')}
              style={[
                styles.modeBtn,
                mode === 'tap' && { backgroundColor: theme.surface },
              ]}
            >
              <Ionicons
                name="keypad-outline"
                size={16}
                color={mode === 'tap' ? theme.primary : theme.textSecondary}
              />
              <Text
                style={[
                  styles.modeText,
                  { color: mode === 'tap' ? theme.text : theme.textSecondary },
                ]}
              >
                Ketuk Cepat
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMode('text')}
              style={[
                styles.modeBtn,
                mode === 'text' && { backgroundColor: theme.surface },
              ]}
            >
              <Ionicons
                name="text-outline"
                size={16}
                color={mode === 'text' ? theme.primary : theme.textSecondary}
              />
              <Text
                style={[
                  styles.modeText,
                  { color: mode === 'text' ? theme.text : theme.textSecondary },
                ]}
              >
                Teks Cepat
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {mode === 'text' && !editingTx ? (
          <View style={styles.section}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>
              Ketik transaksi secara natural (diproses offline):
            </Text>
            <TextInput
              value={quickText}
              onChangeText={(t) => {
                setQuickText(t);
                setErrorMsg(null);
              }}
              placeholder='Contoh: kopi 25rb tunai #kerja'
              placeholderTextColor={theme.textMuted}
              autoFocus
              style={[
                styles.quickInput,
                {
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />
            <Text style={[styles.helperText, { color: theme.textMuted }]}>
              Format lain: "gaji 5jt bca", "transfer 200rb bca ke gopay admin 2500"
            </Text>

            {quickText.trim().length > 0 ? (
              <View
                style={[
                  styles.previewBox,
                  { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.previewTitle, { color: theme.text }]}>
                  Pratinjau Terdeteksi
                </Text>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewKey, { color: theme.textSecondary }]}>Tipe</Text>
                  <Text style={[styles.previewVal, { color: theme.text }]}>
                    {parsedPreview.type === 'expense'
                      ? 'Pengeluaran'
                      : parsedPreview.type === 'income'
                        ? 'Pemasukan'
                        : 'Transfer'}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewKey, { color: theme.textSecondary }]}>Nominal</Text>
                  <CurrencyText
                    value={formatRupiah(parsedPreview.amount)}
                    style={[styles.previewVal, { color: theme.primary }]}
                  />
                </View>
                <View style={styles.previewRow}>
                  <Text style={[styles.previewKey, { color: theme.textSecondary }]}>
                    {parsedPreview.type === 'transfer' ? 'Dari / Ke' : 'Dompet'}
                  </Text>
                  <Text style={[styles.previewVal, { color: theme.text }]}>
                    {parsedPreview.type === 'transfer'
                      ? `${previewWalletName} -> ${previewToWalletName}`
                      : previewWalletName}
                  </Text>
                </View>
                {parsedPreview.type !== 'transfer' ? (
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewKey, { color: theme.textSecondary }]}>Kategori</Text>
                    <Text style={[styles.previewVal, { color: theme.text }]}>
                      {previewCategoryName}
                    </Text>
                  </View>
                ) : parsedPreview.adminFee > 0 ? (
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewKey, { color: theme.textSecondary }]}>Biaya Admin</Text>
                    <CurrencyText
                      value={formatRupiah(parsedPreview.adminFee)}
                      style={[styles.previewVal, { color: theme.expense }]}
                    />
                  </View>
                ) : null}
                {parsedPreview.tags.length > 0 ? (
                  <View style={styles.previewRow}>
                    <Text style={[styles.previewKey, { color: theme.textSecondary }]}>Tag</Text>
                    <Text style={[styles.previewVal, { color: theme.text }]}>
                      {parsedPreview.tags.map((t) => `#${t}`).join(' ')}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {errorMsg ? (
              <Text style={[styles.errorText, { color: theme.expense }]}>{errorMsg}</Text>
            ) : null}

            <View style={styles.dualBtnRow}>
              <PrimaryButton
                label="Ubah Dulu"
                variant="outline"
                onPress={() => handleApplyQuickText(false)}
                style={styles.flexBtn}
              />
              <PrimaryButton
                label="Simpan Langsung"
                onPress={() => handleApplyQuickText(true)}
                loading={saving}
                style={styles.flexBtn}
              />
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              <View style={styles.chipRow}>
                <Chip
                  label="Keluar"
                  active={txType === 'expense'}
                  color={theme.expense}
                  onPress={() => {
                    setTxType('expense');
                    const first = activeCategories.find((c) => c.type === 'expense');
                    setCategoryId(first?.id || null);
                  }}
                />
                <Chip
                  label="Masuk"
                  active={txType === 'income'}
                  color={theme.income}
                  onPress={() => {
                    setTxType('income');
                    const first = activeCategories.find((c) => c.type === 'income');
                    setCategoryId(first?.id || null);
                  }}
                />
                <Chip
                  label="Transfer"
                  active={txType === 'transfer'}
                  color={theme.transfer}
                  onPress={() => setTxType('transfer')}
                />
                <Chip
                  label="Penyesuaian"
                  active={txType === 'adjustment'}
                  color={theme.warning}
                  onPress={() => setTxType('adjustment')}
                />
              </View>
            </ScrollView>

            <View
              style={[
                styles.amountBox,
                { backgroundColor: theme.bg, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.amountPrefix, { color: theme.textSecondary }]}>Rp</Text>
              <TextInput
                value={amountRaw}
                onChangeText={(t) => {
                  setAmountRaw(t);
                  setErrorMsg(null);
                }}
                keyboardType={txType === 'adjustment' && editingTx ? 'numbers-and-punctuation' : 'number-pad'}
                placeholder={txType === 'adjustment' && !editingTx ? 'Saldo asli saat ini' : '0'}
                placeholderTextColor={theme.textMuted}
                autoFocus={!editingTx}
                style={[styles.amountInput, { color: theme.text }]}
              />
            </View>

            {txType === 'adjustment' && !editingTx && selectedWallet ? (
              <View style={[styles.infoStrip, { backgroundColor: theme.warningSoft }]}>
                <Text style={[styles.infoStripText, { color: theme.warning }]}>
                  Saldo aplikasi: {formatRupiah(selectedWallet.current_balance)} | Selisih:{' '}
                  {amountRaw ? formatRupiah(adjustmentDiff, true) : 'Rp0'}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.label, { color: theme.textSecondary }]}>
              {txType === 'transfer' ? 'Dompet Asal' : 'Dompet'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              <View style={styles.chipRow}>
                {activeWallets.map((w) => (
                  <Chip
                    key={w.id}
                    label={w.name}
                    active={walletId === w.id}
                    onPress={() => setWalletId(w.id)}
                  />
                ))}
              </View>
            </ScrollView>

            {txType === 'transfer' ? (
              <>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Dompet Tujuan</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.chipScroll}
                >
                  <View style={styles.chipRow}>
                    {activeWallets.map((w) => (
                      <Chip
                        key={w.id}
                        label={w.name}
                        active={toWalletId === w.id}
                        color={theme.transfer}
                        onPress={() => setToWalletId(w.id)}
                      />
                    ))}
                  </View>
                </ScrollView>

                <Text style={[styles.label, { color: theme.textSecondary }]}>
                  Biaya Admin (opsional, dicatat di kategori Biaya Admin)
                </Text>
                <TextInput
                  value={adminFeeRaw}
                  onChangeText={setAdminFeeRaw}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                />
              </>
            ) : null}

            {txType === 'income' || txType === 'expense' ? (
              <>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Kategori</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.chipScroll}
                >
                  <View style={styles.chipRow}>
                    {filteredCategories.map((c) => (
                      <Chip
                        key={c.id}
                        label={c.parent_name ? `${c.parent_name} / ${c.name}` : c.name}
                        active={categoryId === c.id}
                        color={c.color}
                        onPress={() => setCategoryId(c.id)}
                      />
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : null}

            <Text style={[styles.label, { color: theme.textSecondary }]}>Catatan</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Contoh: Makan siang warteg"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.textInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />

            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Tag (pisah koma)</Text>
                <TextInput
                  value={tagsRaw}
                  onChangeText={setTagsRaw}
                  placeholder="kerja, rutin"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                />
              </View>
              <View style={styles.col}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>Tanggal</Text>
                <TextInput
                  value={dateStr}
                  onChangeText={setDateStr}
                  placeholder="YYYY-MM-DD HH:MM:SS"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                />
              </View>
            </View>

            {errorMsg ? (
              <Text style={[styles.errorText, { color: theme.expense }]}>{errorMsg}</Text>
            ) : null}

            <View style={styles.actionRow}>
              {editingTx ? (
                <PrimaryButton
                  label="Hapus"
                  variant="danger"
                  onPress={handleDelete}
                  style={styles.deleteBtn}
                />
              ) : null}
              <PrimaryButton
                label={editingTx ? 'Simpan Perubahan' : 'Simpan'}
                onPress={handleSave}
                loading={saving}
                style={styles.flexBtn}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    padding: 4,
    marginBottom: SPACING.md,
  },
  modeBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    paddingBottom: SPACING.md,
  },
  chipScroll: {
    marginBottom: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingRight: SPACING.md,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    marginVertical: SPACING.sm,
    minHeight: 58,
  },
  amountPrefix: {
    fontSize: 18,
    fontWeight: '600',
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingVertical: SPACING.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: SPACING.sm,
    marginBottom: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    fontSize: 14,
  },
  quickInput: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 54,
    fontSize: 16,
  },
  helperText: {
    fontSize: 12,
    marginTop: 6,
    marginBottom: SPACING.md,
  },
  previewBox: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: SPACING.sm,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  previewKey: {
    fontSize: 13,
  },
  previewVal: {
    fontSize: 13,
    fontWeight: '600',
  },
  infoStrip: {
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  infoStripText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  col: {
    flex: 1,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: SPACING.sm,
  },
  dualBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  deleteBtn: {
    minWidth: 100,
  },
  flexBtn: {
    flex: 1,
  },
});
