import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  CategoryWithMeta,
  SafeToSpendResult,
  TransactionDetailed,
  TransactionFilter,
  WalletWithBalance,
} from '@/core/models';
import {
  daysSince,
  formatDateHeader,
  formatRupiah,
  getMonthKey,
  getMonthLabel,
  safeParseTags,
} from '@/core/utils/format';
import {
  AnimatedFadeIn,
  Card,
  CurrencyText,
  EmptyState,
  RollingCurrency,
  ScalePressable,
  ScreenHeader,
} from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';
import { TransactionFilterSheet } from './TransactionFilterSheet';

interface HomeScreenProps {
  wallets: WalletWithBalance[];
  categories: CategoryWithMeta[];
  transactions: TransactionDetailed[];
  monthlyIncome: number;
  monthlyExpense: number;
  safeToSpend: SafeToSpendResult;
  lastBackupAt: string;
  filter: TransactionFilter;
  onChangeFilter: (next: TransactionFilter) => void;
  onEditTransaction: (tx: TransactionDetailed) => void;
  onOpenQuickAdd: () => void;
  onGoToBackup: () => void;
  refreshing: boolean;
  onRefresh: () => void;
}

interface SectionGroup {
  title: string;
  dateKey: string;
  data: TransactionDetailed[];
}

export const HomeScreen = React.memo(function HomeScreen({
  wallets,
  categories,
  transactions,
  monthlyIncome,
  monthlyExpense,
  safeToSpend,
  lastBackupAt,
  filter,
  onChangeFilter,
  onEditTransaction,
  onOpenQuickAdd,
  onGoToBackup,
  refreshing,
  onRefresh,
}: HomeScreenProps) {
  const { theme } = useTheme();
  const [filterVisible, setFilterVisible] = useState(false);

  const netBalance = useMemo(
    () => wallets.filter((w) => w.is_archived === 0).reduce((s, w) => s + w.current_balance, 0),
    [wallets]
  );

  const backupDays = useMemo(() => daysSince(lastBackupAt), [lastBackupAt]);
  const showBackupReminder = backupDays === null || backupDays > 30;

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filter.type && filter.type !== 'all') count += 1;
    if (filter.walletId) count += 1;
    if (filter.categoryId) count += 1;
    if (filter.exactAmount) count += 1;
    if (filter.minAmount) count += 1;
    if (filter.maxAmount) count += 1;
    if (filter.dateFrom) count += 1;
    if (filter.dateTo) count += 1;
    return count;
  }, [filter]);

  const sections = useMemo<SectionGroup[]>(() => {
    const grouped = new Map<string, TransactionDetailed[]>();
    for (const tx of transactions) {
      const dateKey = tx.date.slice(0, 10);
      const list = grouped.get(dateKey);
      if (list) list.push(tx);
      else grouped.set(dateKey, [tx]);
    }
    return Array.from(grouped.entries()).map(([dateKey, data]) => ({
      dateKey,
      title: formatDateHeader(dateKey),
      data,
    }));
  }, [transactions]);

  const currentMonthLabel = getMonthLabel(getMonthKey());

  const headerElement = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <ScreenHeader
          title="MoneyFlow"
          subtitle={`Ringkasan ${currentMonthLabel}`}
        />

        <AnimatedFadeIn delay={0}>
          <Card style={[styles.heroCard, { backgroundColor: theme.primary, borderColor: theme.primary }]}>
            <Text style={[styles.heroLabel, { color: 'rgba(255,255,255,0.82)' }]}>
              Total Saldo Bersih
            </Text>
            <RollingCurrency value={netBalance} style={[styles.heroAmount, { color: theme.onPrimary }]} />
            <View style={styles.heroDivider} />
            <View style={styles.heroSubRow}>
              <View style={styles.heroStat}>
                <Text style={[styles.heroStatLabel, { color: 'rgba(255,255,255,0.82)' }]}>Masuk</Text>
                <RollingCurrency
                  value={monthlyIncome}
                  style={[styles.heroStatVal, { color: theme.onPrimary }]}
                />
              </View>
              <View style={styles.heroStatRight}>
                <Text style={[styles.heroStatLabel, { color: 'rgba(255,255,255,0.82)' }]}>Keluar</Text>
                <RollingCurrency
                  value={monthlyExpense}
                  style={[styles.heroStatVal, { color: theme.onPrimary }]}
                />
              </View>
            </View>
          </Card>
        </AnimatedFadeIn>

        <AnimatedFadeIn delay={60}>
          <Card
            style={[
              styles.safeCard,
              safeToSpend.isDeficit
                ? { backgroundColor: theme.expenseSoft, borderColor: theme.expense }
                : { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.safeTopRow}>
              <View style={styles.safeLeft}>
                <Text
                  style={[
                    styles.safeLabel,
                    { color: safeToSpend.isDeficit ? theme.expense : theme.textSecondary },
                  ]}
                >
                  Safe-to-Spend Harian
                </Text>
                <RollingCurrency
                  value={safeToSpend.dailyAmount}
                  style={[
                    styles.safeValue,
                    { color: safeToSpend.isDeficit ? theme.expense : theme.text },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.safeStatusBox,
                  {
                    backgroundColor: safeToSpend.isDeficit ? theme.expense : theme.primarySoft,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.safeStatusText,
                    { color: safeToSpend.isDeficit ? '#FFFFFF' : theme.primary },
                  ]}
                >
                  {safeToSpend.isDeficit ? 'Defisit' : `${safeToSpend.remainingDays} hari`}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.safeNote,
                { color: safeToSpend.isDeficit ? theme.expense : theme.textMuted },
              ]}
            >
              {safeToSpend.isDeficit
                ? `Defisit ${formatRupiah(safeToSpend.deficitAmount)} setelah tagihan rutin & target bulan ini.`
                : `Sisa ${formatRupiah(safeToSpend.rawAvailable)} setelah tagihan & target bulan ini.`}
            </Text>
          </Card>
        </AnimatedFadeIn>

        {showBackupReminder && transactions.length > 0 ? (
          <TouchableOpacity
            onPress={onGoToBackup}
            activeOpacity={0.8}
            style={[
              styles.reminderBanner,
              { backgroundColor: theme.warningSoft, borderColor: theme.warning },
            ]}
          >
            <Ionicons name="cloud-offline-outline" size={18} color={theme.warning} />
            <Text style={[styles.reminderText, { color: theme.warning }]}>
              {lastBackupAt
                ? `Sudah ${backupDays} hari sejak backup terakhir. Cadangkan data lokalmu.`
                : 'Belum ada backup lokal. Ketuk untuk ekspor ke Excel/CSV/JSON.'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={theme.warning} />
          </TouchableOpacity>
        ) : null}

        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="search-outline" size={18} color={theme.textMuted} />
            <TextInput
              value={filter.keyword || ''}
              onChangeText={(txt) => onChangeFilter({ ...filter, keyword: txt })}
              placeholder="Cari catatan, tag, dompet..."
              placeholderTextColor={theme.textMuted}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {filter.keyword ? (
              <TouchableOpacity
                onPress={() => onChangeFilter({ ...filter, keyword: '' })}
                accessibilityLabel="Bersihkan pencarian"
              >
                <Ionicons name="close-circle" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            onPress={() => setFilterVisible(true)}
            accessibilityLabel="Filter transaksi"
            style={[
              styles.filterBtn,
              {
                backgroundColor: activeFilterCount > 0 ? theme.primary : theme.surface,
                borderColor: activeFilterCount > 0 ? theme.primary : theme.border,
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={activeFilterCount > 0 ? theme.onPrimary : theme.text}
            />
            {activeFilterCount > 0 ? (
              <Text style={[styles.filterCount, { color: theme.onPrimary }]}>
                {activeFilterCount}
              </Text>
            ) : null}
          </TouchableOpacity>
        </View>

        <Text style={[styles.listTitle, { color: theme.textSecondary }]}>
          Riwayat Transaksi ({transactions.length})
        </Text>
      </View>
    ),
    [
      activeFilterCount,
      backupDays,
      currentMonthLabel,
      filter,
      lastBackupAt,
      monthlyExpense,
      monthlyIncome,
      netBalance,
      onChangeFilter,
      onGoToBackup,
      safeToSpend,
      showBackupReminder,
      theme,
      transactions.length,
    ]
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={headerElement}
        stickySectionHeadersEnabled={false}
        bounces
        overScrollMode="always"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="wallet-outline"
            title="Belum ada transaksi"
            message="Catat pengeluaran atau pemasukan pertamamu lewat tombol + di tengah."
            actionLabel="Catat Sekarang"
            onAction={onOpenQuickAdd}
          />
        }
        renderSectionHeader={({ section }) => (
          <Text style={[styles.sectionHeader, { color: theme.textMuted }]}>{section.title}</Text>
        )}
        renderItem={({ item }) => {
          const isIncome = item.type === 'income';
          const isTransfer = item.type === 'transfer';
          const isAdjustment = item.type === 'adjustment';
          const tags = safeParseTags(item.tags);

          const iconName = isTransfer
            ? 'swap-horizontal-outline'
            : isAdjustment
              ? 'construct-outline'
              : ((item.category_icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline');

          const iconColor = isTransfer
            ? theme.transfer
            : isAdjustment
              ? theme.warning
              : item.category_color || (isIncome ? theme.income : theme.expense);

          const amountColor = isIncome
            ? theme.income
            : isTransfer
              ? theme.transfer
              : isAdjustment
                ? item.amount >= 0
                  ? theme.income
                  : theme.expense
                : theme.expense;

          const title = isTransfer
            ? `${item.wallet_name} ke ${item.to_wallet_name || 'Dompet'}`
            : isAdjustment
              ? 'Penyesuaian Saldo'
              : item.category_name || (isIncome ? 'Pemasukan' : 'Pengeluaran');

          const amountDisplay = isTransfer
            ? formatRupiah(item.amount)
            : isAdjustment
              ? formatRupiah(item.amount, true)
              : formatRupiah(isIncome ? item.amount : -item.amount, true);

          return (
            <ScalePressable
              onPress={() => onEditTransaction(item)}
              style={[
                styles.txRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={[styles.txIconWrap, { backgroundColor: `${iconColor}1A` }]}>
                <Ionicons name={iconName} size={19} color={iconColor} />
              </View>
              <View style={styles.txBody}>
                <Text numberOfLines={1} style={[styles.txTitle, { color: theme.text }]}>
                  {title}
                </Text>
                <Text numberOfLines={1} style={[styles.txMeta, { color: theme.textMuted }]}>
                  {item.note ? `${item.note} · ` : ''}
                  {item.wallet_name}
                  {item.admin_fee > 0 ? ` · admin ${formatRupiah(item.admin_fee)}` : ''}
                </Text>
                {tags.length > 0 ? (
                  <Text numberOfLines={1} style={[styles.txTags, { color: theme.primary }]}>
                    {tags.map((t) => `#${t}`).join(' ')}
                  </Text>
                ) : null}
              </View>
              <CurrencyText value={amountDisplay} style={[styles.txAmount, { color: amountColor }]} />
            </ScalePressable>
          );
        }}
      />

      <TransactionFilterSheet
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        filter={filter}
        onApply={onChangeFilter}
        wallets={wallets}
        categories={categories}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 112,
  },
  headerBlock: {
    gap: SPACING.md,
  },
  heroCard: {
    marginHorizontal: SPACING.lg,
    borderRadius: RADIUS.xl,
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  heroAmount: {
    fontSize: 30,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginVertical: SPACING.md,
  },
  heroSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroStat: {
    flex: 1,
  },
  heroStatRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  heroStatLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
  },
  heroStatVal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 2,
  },
  safeCard: {
    marginHorizontal: SPACING.lg,
    padding: SPACING.md + 2,
  },
  safeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  safeLeft: {
    flex: 1,
    paddingRight: SPACING.sm,
  },
  safeLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  safeValue: {
    fontSize: 21,
    fontWeight: '700',
    marginTop: 2,
  },
  safeStatusBox: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  safeStatusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  safeNote: {
    fontSize: 12,
    marginTop: SPACING.sm,
    lineHeight: 17,
  },
  reminderBanner: {
    marginHorizontal: SPACING.lg,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  reminderText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  searchRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginHorizontal: SPACING.lg,
  },
  searchBox: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  filterBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    gap: 4,
  },
  filterCount: {
    fontSize: 12,
    fontWeight: '700',
  },
  listTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
  },
  sectionHeader: {
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs + 2,
  },
  txRow: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  txIconWrap: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txBody: {
    flex: 1,
    minWidth: 0,
  },
  txTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  txMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  txTags: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
});
