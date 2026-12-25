import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { initDatabase } from '@/core/db';
import {
  getBudgetsWithUsage,
  getCategoriesWithMeta,
  getMetaMap,
  getMonthlyCashflowSeries,
  getMonthlySummary,
  getRecurringRules,
  getSavingsGoals,
  getTopExpenseCategories,
  getTransactionsDetailed,
  getWalletsWithBalance,
  setMeta,
} from '@/core/db/repositories';
import type {
  BudgetWithUsage,
  CategorySpendItem,
  CategoryWithMeta,
  MonthlyCashflowPoint,
  RecurringRule,
  SavingsGoal,
  TransactionDetailed,
  TransactionFilter,
  WalletWithBalance,
} from '@/core/models';
import { computeWeeklyInsights } from '@/core/utils/insights';
import { calculateSafeToSpend } from '@/core/utils/safeToSpend';
import { BudgetsScreen } from '@/features/budgets/BudgetsScreen';
import { scheduleRecurringNotifications } from '@/features/budgets/notifications';
import { ReportsScreen } from '@/features/reports/ReportsScreen';
import { HomeScreen } from '@/features/transactions/HomeScreen';
import { QuickAddModal } from '@/features/transactions/QuickAddModal';
import { PinLockScreen } from '@/features/wallets/PinLockScreen';
import { WalletsDataScreen } from '@/features/wallets/WalletsDataScreen';
import { ErrorState, LoadingState } from '@/ui/components';
import { DARK_THEME, LIGHT_THEME, RADIUS, SPACING, ThemeContext } from '@/ui/theme';

type TabKey = 'home' | 'reports' | 'budgets' | 'wallets';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [categories, setCategories] = useState<CategoryWithMeta[]>([]);
  const [transactions, setTransactions] = useState<TransactionDetailed[]>([]);
  const [allTransactions, setAllTransactions] = useState<TransactionDetailed[]>([]);
  const [monthlySummary, setMonthlySummary] = useState({ income: 0, expense: 0, adminFee: 0, surplus: 0 });
  const [monthlySeries, setMonthlySeries] = useState<MonthlyCashflowPoint[]>([]);
  const [topCategories, setTopCategories] = useState<CategorySpendItem[]>([]);
  const [budgets, setBudgets] = useState<BudgetWithUsage[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [meta, setMetaState] = useState<Record<string, string>>({});

  const [filter, setFilter] = useState<TransactionFilter>({ type: 'all' });
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionDetailed | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);

  const theme = themeMode === 'dark' ? DARK_THEME : LIGHT_THEME;

  const loadData = useCallback(
    async (activeFilter: TransactionFilter, isPullRefresh = false) => {
      try {
        if (isPullRefresh) setRefreshing(true);
        setErrorMsg(null);
        await initDatabase();

        const [
          w,
          c,
          filteredTx,
          recentTx,
          mSum,
          mSeries,
          topCats,
          bList,
          gList,
          rList,
          metaMap,
        ] = await Promise.all([
          getWalletsWithBalance(true),
          getCategoriesWithMeta(true),
          getTransactionsDetailed(activeFilter, 500),
          getTransactionsDetailed(undefined, 1000),
          getMonthlySummary(),
          getMonthlyCashflowSeries(6),
          getTopExpenseCategories(),
          getBudgetsWithUsage(),
          getSavingsGoals(),
          getRecurringRules(),
          getMetaMap(),
        ]);

        setWallets(w);
        setCategories(c);
        setTransactions(filteredTx);
        setAllTransactions(recentTx);
        setMonthlySummary(mSum);
        setMonthlySeries(mSeries);
        setTopCategories(topCats);
        setBudgets(bList);
        setGoals(gList);
        setRecurringRules(rList);
        setMetaState(metaMap);

        if (metaMap.theme_mode === 'dark' || metaMap.theme_mode === 'light') {
          setThemeMode(metaMap.theme_mode);
        }
        if (!metaMap.pin_hash) {
          setIsUnlocked(true);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat database lokal.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadData(filter).then(() => {
      void getRecurringRules().then((rules) => {
        if (rules.length > 0) {
          void scheduleRecurringNotifications(rules);
        }
      });
    });
    // Only run initial boot once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeFilter = (next: TransactionFilter) => {
    setFilter(next);
    void getTransactionsDetailed(next, 500).then(setTransactions);
  };

  const handleRefresh = () => {
    void loadData(filter, true);
  };

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      void setMeta('theme_mode', next);
      return next;
    });
  }, []);

  const safeToSpend = useMemo(
    () => calculateSafeToSpend(wallets, recurringRules, goals),
    [wallets, recurringRules, goals]
  );

  const insights = useMemo(() => computeWeeklyInsights(allTransactions), [allTransactions]);

  const pinEnabled = Boolean(meta.pin_hash && meta.pin_salt);
  const biometricEnabled = meta.biometric_enabled === '1';

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
          {loading ? (
            <LoadingState message="Menyiapkan database SQLite lokal..." />
          ) : errorMsg ? (
            <ErrorState message={errorMsg} onRetry={() => void loadData(filter)} />
          ) : pinEnabled && !isUnlocked ? (
            <PinLockScreen
              pinHash={meta.pin_hash}
              pinSalt={meta.pin_salt}
              biometricEnabled={biometricEnabled}
              onUnlock={() => setIsUnlocked(true)}
            />
          ) : (
            <View style={styles.container}>
              <View style={styles.screenArea}>
                {activeTab === 'home' ? (
                  <HomeScreen
                    wallets={wallets}
                    categories={categories}
                    transactions={transactions}
                    monthlyIncome={monthlySummary.income}
                    monthlyExpense={monthlySummary.expense}
                    safeToSpend={safeToSpend}
                    lastBackupAt={meta.last_backup_at || ''}
                    filter={filter}
                    onChangeFilter={handleChangeFilter}
                    onEditTransaction={(tx) => {
                      setEditingTx(tx);
                      setQuickAddVisible(true);
                    }}
                    onOpenQuickAdd={() => {
                      setEditingTx(null);
                      setQuickAddVisible(true);
                    }}
                    onGoToBackup={() => setActiveTab('wallets')}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                ) : null}

                {activeTab === 'reports' ? (
                  <ReportsScreen
                    monthlySeries={monthlySeries}
                    topCategories={topCategories}
                    insights={insights}
                    monthlyIncome={monthlySummary.income}
                    monthlyExpense={monthlySummary.expense}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                ) : null}

                {activeTab === 'budgets' ? (
                  <BudgetsScreen
                    budgets={budgets}
                    goals={goals}
                    recurringRules={recurringRules}
                    categories={categories}
                    wallets={wallets}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                ) : null}

                {activeTab === 'wallets' ? (
                  <WalletsDataScreen
                    wallets={wallets}
                    categories={categories}
                    lastBackupAt={meta.last_backup_at || ''}
                    pinEnabled={pinEnabled}
                    biometricEnabled={biometricEnabled}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                ) : null}
              </View>

              {/* Bottom Navigation: 4 Tabs + Center + Button */}
              <SafeAreaView
                edges={['bottom']}
                style={[
                  styles.tabBarWrap,
                  { backgroundColor: theme.tabBarBg, borderTopColor: theme.border },
                ]}
              >
                <View style={styles.tabBar}>
                  <TabButton
                    label="Beranda"
                    icon="home-outline"
                    activeIcon="home"
                    active={activeTab === 'home'}
                    onPress={() => setActiveTab('home')}
                    theme={theme}
                  />
                  <TabButton
                    label="Laporan"
                    icon="bar-chart-outline"
                    activeIcon="bar-chart"
                    active={activeTab === 'reports'}
                    onPress={() => setActiveTab('reports')}
                    theme={theme}
                  />

                  <View style={styles.fabSlot}>
                    <TouchableOpacity
                      onPress={() => {
                        setEditingTx(null);
                        setQuickAddVisible(true);
                      }}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel="Catat cepat"
                      style={[styles.fab, { backgroundColor: theme.primary }]}
                    >
                      <Ionicons name="add" size={28} color={theme.onPrimary} />
                    </TouchableOpacity>
                  </View>

                  <TabButton
                    label="Anggaran"
                    icon="pie-chart-outline"
                    activeIcon="pie-chart"
                    active={activeTab === 'budgets'}
                    onPress={() => setActiveTab('budgets')}
                    theme={theme}
                  />
                  <TabButton
                    label="Dompet"
                    icon="wallet-outline"
                    activeIcon="wallet"
                    active={activeTab === 'wallets'}
                    onPress={() => setActiveTab('wallets')}
                    theme={theme}
                  />
                </View>
              </SafeAreaView>

              <QuickAddModal
                visible={quickAddVisible}
                onClose={() => {
                  setQuickAddVisible(false);
                  setEditingTx(null);
                }}
                onSaved={() => void loadData(filter)}
                wallets={wallets}
                categories={categories}
                editingTx={editingTx}
              />
            </View>
          )}
        </SafeAreaView>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}

function TabButton({
  label,
  icon,
  activeIcon,
  active,
  onPress,
  theme,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  theme: typeof LIGHT_THEME;
}) {
  const color = active ? theme.primary : theme.textMuted;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={styles.tabBtn}
    >
      <Ionicons name={active ? activeIcon : icon} size={22} color={color} />
      <Text style={[styles.tabLabel, { color, fontWeight: active ? '700' : '500' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  screenArea: {
    flex: 1,
  },
  tabBarWrap: {
    borderTopWidth: 1,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 64,
    paddingHorizontal: SPACING.xs,
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
  },
});
