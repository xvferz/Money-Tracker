import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CategoryWithMeta, TransactionFilter, WalletWithBalance } from '@/core/models';
import { parseUnsignedIntegerInput } from '@/core/utils/format';
import { BottomSheetModal, Chip, PrimaryButton } from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';

interface TransactionFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  filter: TransactionFilter;
  onApply: (next: TransactionFilter) => void;
  wallets: WalletWithBalance[];
  categories: CategoryWithMeta[];
}

export function TransactionFilterSheet({
  visible,
  onClose,
  filter,
  onApply,
  wallets,
  categories,
}: TransactionFilterSheetProps) {
  const { theme } = useTheme();
  const [keyword, setKeyword] = useState('');
  const [type, setType] = useState<TransactionFilter['type']>('all');
  const [walletId, setWalletId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [exactRaw, setExactRaw] = useState('');
  const [minRaw, setMinRaw] = useState('');
  const [maxRaw, setMaxRaw] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    if (!visible) return;
    setKeyword(filter.keyword || '');
    setType(filter.type || 'all');
    setWalletId(filter.walletId || null);
    setCategoryId(filter.categoryId || null);
    setExactRaw(filter.exactAmount ? String(filter.exactAmount) : '');
    setMinRaw(filter.minAmount ? String(filter.minAmount) : '');
    setMaxRaw(filter.maxAmount ? String(filter.maxAmount) : '');
    setDateFrom(filter.dateFrom || '');
    setDateTo(filter.dateTo || '');
  }, [visible, filter]);

  const handleReset = () => {
    onApply({ type: 'all' });
    onClose();
  };

  const handleApply = () => {
    const exact = parseUnsignedIntegerInput(exactRaw);
    const min = parseUnsignedIntegerInput(minRaw);
    const max = parseUnsignedIntegerInput(maxRaw);
    onApply({
      keyword: keyword.trim() || undefined,
      type: type || 'all',
      walletId: walletId || null,
      categoryId: categoryId || null,
      exactAmount: exact > 0 ? exact : null,
      minAmount: min > 0 ? min : null,
      maxAmount: max > 0 ? max : null,
      dateFrom: dateFrom.trim() || null,
      dateTo: dateTo.trim() || null,
    });
    onClose();
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title="Pencarian & Filter">
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: theme.textSecondary }]}>Kata kunci (catatan / tag)</Text>
        <TextInput
          value={keyword}
          onChangeText={setKeyword}
          placeholder="Contoh: kopi, #kerja, bca"
          placeholderTextColor={theme.textMuted}
          style={[
            styles.input,
            { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
          ]}
        />

        <Text style={[styles.label, { color: theme.textSecondary }]}>Tipe Transaksi</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          <View style={styles.chipRow}>
            <Chip label="Semua" active={type === 'all'} onPress={() => setType('all')} />
            <Chip label="Keluar" active={type === 'expense'} onPress={() => setType('expense')} />
            <Chip label="Masuk" active={type === 'income'} onPress={() => setType('income')} />
            <Chip label="Transfer" active={type === 'transfer'} onPress={() => setType('transfer')} />
            <Chip
              label="Penyesuaian"
              active={type === 'adjustment'}
              onPress={() => setType('adjustment')}
            />
          </View>
        </ScrollView>

        <Text style={[styles.label, { color: theme.textSecondary }]}>Nominal Tepat (Rp)</Text>
        <TextInput
          value={exactRaw}
          onChangeText={setExactRaw}
          keyboardType="number-pad"
          placeholder="Kosongkan jika pakai rentang"
          placeholderTextColor={theme.textMuted}
          style={[
            styles.input,
            { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
          ]}
        />

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Minimal (Rp)</Text>
            <TextInput
              value={minRaw}
              onChangeText={setMinRaw}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Maksimal (Rp)</Text>
            <TextInput
              value={maxRaw}
              onChangeText={setMaxRaw}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Dari (YYYY-MM-DD)</Text>
            <TextInput
              value={dateFrom}
              onChangeText={setDateFrom}
              placeholder="2026-01-01"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Sampai (YYYY-MM-DD)</Text>
            <TextInput
              value={dateTo}
              onChangeText={setDateTo}
              placeholder="2026-12-31"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: theme.textSecondary }]}>Dompet</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          <View style={styles.chipRow}>
            <Chip label="Semua" active={!walletId} onPress={() => setWalletId(null)} />
            {wallets.map((w) => (
              <Chip
                key={w.id}
                label={w.name}
                active={walletId === w.id}
                onPress={() => setWalletId(walletId === w.id ? null : w.id)}
              />
            ))}
          </View>
        </ScrollView>

        <Text style={[styles.label, { color: theme.textSecondary }]}>Kategori / Sub-kategori</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          <View style={styles.chipRow}>
            <Chip label="Semua" active={!categoryId} onPress={() => setCategoryId(null)} />
            {categories.map((c) => (
              <Chip
                key={c.id}
                label={c.parent_name ? `${c.parent_name}/${c.name}` : c.name}
                active={categoryId === c.id}
                onPress={() => setCategoryId(categoryId === c.id ? null : c.id)}
              />
            ))}
          </View>
        </ScrollView>

        <View style={styles.actions}>
          <PrimaryButton label="Reset" variant="outline" onPress={handleReset} style={styles.btn} />
          <PrimaryButton label="Terapkan" onPress={handleApply} style={styles.btn} />
        </View>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: SPACING.sm,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 44,
    fontSize: 14,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  col: {
    flex: 1,
  },
  chipScroll: {
    marginBottom: SPACING.xs,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
    marginBottom: SPACING.md,
  },
  btn: {
    flex: 1,
  },
});
