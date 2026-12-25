import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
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
import { ErrorState, LoadingState, ScalePressable } from '@/ui/components';
import { SettingsModal } from '@/ui/SettingsModal';
import {
  buildTheme,
  PALETTE_OPTIONS,
  RADIUS,
  SPACING,
  ThemeContext,
  type PaletteId,
  type ThemePalette,
} from '@/ui/theme';

type TabKey = 'home' | 'reports' | 'budgets' | 'wallets';
const TAB_ORDER: TabKey[] = ['home', 'reports', 'budgets', 'wallets'];

export default function App() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const pagerRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const scrollX = useRef(new Animated.Value(0)).current;

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');
  const [paletteId, setPaletteIdState] = useState<PaletteId>('forest');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const splashScale = useRef(new Animated.Value(0.92)).current;

  // Radial reveal state triggered from the Mode Gelap switch position
  const [revealState, setRevealState] = useState<{
    x: number;
    y: number;
    color: string;
    radius: number;
  } | null>(null);
  const revealScale = useRef(new Animated.Value(0)).current;
  const revealOpacity = useRef(new Animated.Value(0)).current;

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
  const fabMorph = useRef(new Animated.Value(0)).current;

  const theme = useMemo(() => buildTheme(themeMode, paletteId), [themeMode, paletteId]);

  useEffect(() => {
    if (reducedMotion) {
      fabMorph.setValue(quickAddVisible ? 1 : 0);
      return;
    }
    Animated.spring(fabMorph, {
      toValue: quickAddVisible ? 1 : 0,
      tension: 120,
      friction: 10,
      useNativeDriver: true,
    }).start();
  }, [fabMorph, quickAddVisible, reducedMotion]);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReducedMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => sub.remove();
  }, []);

  // Show the MoneyFlow logo splash briefly on launch before PIN/Home.
  useEffect(() => {
    if (reducedMotion) {
      splashScale.setValue(1);
      const timer = setTimeout(() => setShowSplash(false), 600);
      return () => clearTimeout(timer);
    }

    Animated.spring(splashScale, {
      toValue: 1,
      tension: 70,
      friction: 11,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => setShowSplash(false));
    }, 950);

    return () => clearTimeout(timer);
  }, [reducedMotion, splashOpacity, splashScale]);

  const goToTab = useCallback(
    (tab: TabKey) => {
      const idx = TAB_ORDER.indexOf(tab);
      // Scroll immediately without blocking on a full React re-render;
      // scrollX drives the tab indicator and icon color morphing in lockstep.
      pagerRef.current?.scrollTo({
        x: idx * screenWidth,
        y: 0,
        animated: !reducedMotion,
      });
      if (reducedMotion) {
        setActiveTab(tab);
      }
    },
    [reducedMotion, screenWidth]
  );

  // Keep pager aligned if screen width changes (rotation/split screen)
  useEffect(() => {
    const idx = TAB_ORDER.indexOf(activeTab);
    pagerRef.current?.scrollTo({ x: idx * screenWidth, y: 0, animated: false });
  }, [screenWidth]); // eslint-disable-line react-hooks/exhaustive-deps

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
        if (
          metaMap.palette_id &&
          PALETTE_OPTIONS.some((opt) => opt.id === metaMap.palette_id)
        ) {
          setPaletteIdState(metaMap.palette_id as PaletteId);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChangeFilter = useCallback((next: TransactionFilter) => {
    setFilter(next);
    void getTransactionsDetailed(next, 500).then(setTransactions);
  }, []);

  const handleRefresh = useCallback(() => {
    void loadData(filter, true);
  }, [filter, loadData]);

  const handleEditTransaction = useCallback((tx: TransactionDetailed) => {
    setEditingTx(tx);
    setQuickAddVisible(true);
  }, []);

  const handleOpenQuickAdd = useCallback(() => {
    setEditingTx(null);
    setQuickAddVisible(true);
  }, []);

  const handleGoToBackup = useCallback(() => {
    goToTab('wallets');
  }, [goToTab]);

  const handleCloseQuickAdd = useCallback(() => {
    setQuickAddVisible(false);
    setEditingTx(null);
  }, []);

  const handleQuickAddSaved = useCallback(() => {
    void loadData(filter);
  }, [filter, loadData]);

  const handleCloseSettings = useCallback(() => {
    setSettingsVisible(false);
  }, []);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: 'light' | 'dark' = themeMode === 'light' ? 'dark' : 'light';
      void setMeta('theme_mode', next);

      if (reducedMotion || !origin) {
        setThemeMode(next);
        return;
      }

      const targetBg = next === 'dark' ? '#0E1211' : '#F5F6F3';
      const maxX = Math.max(origin.x, screenWidth - origin.x);
      const maxY = Math.max(origin.y, screenHeight - origin.y);
      const radius = Math.ceil(Math.hypot(maxX, maxY));

      revealScale.setValue(0.02);
      revealOpacity.setValue(0.95);
      setRevealState({ x: origin.x, y: origin.y, color: targetBg, radius });

      Animated.timing(revealScale, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        setThemeMode(next);
        Animated.timing(revealOpacity, {
          toValue: 0,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start(() => {
          setRevealState(null);
        });
      });
    },
    [reducedMotion, revealOpacity, revealScale, screenHeight, screenWidth, themeMode]
  );

  const setPaletteId = useCallback((id: PaletteId) => {
    setPaletteIdState(id);
    void setMeta('palette_id', id);
  }, []);

  const openSettings = useCallback(() => setSettingsVisible(true), []);

  const safeToSpend = useMemo(
    () => calculateSafeToSpend(wallets, recurringRules, goals),
    [wallets, recurringRules, goals]
  );

  const insights = useMemo(() => computeWeeklyInsights(allTransactions), [allTransactions]);

  const pinEnabled = Boolean(meta.pin_hash && meta.pin_salt);
  const pinLength = Math.max(4, Math.min(6, Number(meta.pin_length) || 4));
  const biometricEnabled = meta.biometric_enabled === '1';

  // Animated indicator position across the 5-slot tab bar (skipping the center FAB slot at index 2)
  const slotWidth = (screenWidth - 68 - SPACING.xs * 2) / 4;
  const indicatorTranslateX = scrollX.interpolate({
    inputRange: [0, screenWidth, screenWidth * 2, screenWidth * 3],
    outputRange: [
      SPACING.xs + slotWidth * 0.25,
      SPACING.xs + slotWidth * 1.25,
      SPACING.xs + slotWidth * 2 + 68 + slotWidth * 0.25,
      SPACING.xs + slotWidth * 3 + 68 + slotWidth * 0.25,
    ],
    extrapolate: 'clamp',
  });

  const themeContextValue = useMemo(
    () => ({ theme, paletteId, setPaletteId, toggleTheme, reducedMotion, openSettings }),
    [theme, paletteId, setPaletteId, toggleTheme, reducedMotion, openSettings]
  );

  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={themeContextValue}>
        <StatusBar style={showSplash ? 'dark' : theme.mode === 'dark' ? 'light' : 'dark'} />
        <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
          {loading ? (
            <LoadingState message="Menyiapkan database SQLite lokal..." />
          ) : errorMsg ? (
            <ErrorState message={errorMsg} onRetry={() => void loadData(filter)} />
          ) : pinEnabled && !isUnlocked && !showSplash ? (
            <PinLockScreen
              pinHash={meta.pin_hash}
              pinSalt={meta.pin_salt}
              pinLength={pinLength}
              biometricEnabled={biometricEnabled}
              onUnlock={() => setIsUnlocked(true)}
            />
          ) : pinEnabled && !isUnlocked && showSplash ? (
            <View style={{ flex: 1, backgroundColor: '#F5F6F3' }} />
          ) : (
            <View style={styles.container}>
              <Animated.ScrollView
                ref={pagerRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                bounces
                overScrollMode="always"
                decelerationRate="fast"
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={16}
                onScroll={Animated.event(
                  [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                  { useNativeDriver: true }
                )}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
                  const nextTab = TAB_ORDER[idx];
                  if (nextTab && nextTab !== activeTab) {
                    setActiveTab(nextTab);
                  }
                }}
                style={styles.screenArea}
              >
                <View style={{ width: screenWidth, flex: 1 }}>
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
                    onEditTransaction={handleEditTransaction}
                    onOpenQuickAdd={handleOpenQuickAdd}
                    onGoToBackup={handleGoToBackup}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                </View>

                <View style={{ width: screenWidth, flex: 1 }}>
                  <ReportsScreen
                    monthlySeries={monthlySeries}
                    topCategories={topCategories}
                    insights={insights}
                    monthlyIncome={monthlySummary.income}
                    monthlyExpense={monthlySummary.expense}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                </View>

                <View style={{ width: screenWidth, flex: 1 }}>
                  <BudgetsScreen
                    budgets={budgets}
                    goals={goals}
                    recurringRules={recurringRules}
                    categories={categories}
                    wallets={wallets}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                </View>

                <View style={{ width: screenWidth, flex: 1 }}>
                  <WalletsDataScreen
                    wallets={wallets}
                    categories={categories}
                    lastBackupAt={meta.last_backup_at || ''}
                    refreshing={refreshing}
                    onRefresh={handleRefresh}
                  />
                </View>
              </Animated.ScrollView>

              {/* Bottom Navigation: 4 Tabs + Center + Button + Morphing Indicator */}
              <SafeAreaView
                edges={['bottom']}
                style={[
                  styles.tabBarWrap,
                  { backgroundColor: theme.tabBarBg, borderTopColor: theme.border },
                ]}
              >
                <Animated.View
                  style={[
                    styles.tabIndicator,
                    {
                      width: Math.max(24, slotWidth * 0.5),
                      backgroundColor: theme.primary,
                      transform: [{ translateX: indicatorTranslateX }],
                    },
                  ]}
                />
                <View style={styles.tabBar}>
                  <TabButton
                    label="Beranda"
                    icon="home-outline"
                    activeIcon="home"
                    index={0}
                    scrollX={scrollX}
                    screenWidth={screenWidth}
                    active={activeTab === 'home'}
                    onPress={() => goToTab('home')}
                    theme={theme}
                  />
                  <TabButton
                    label="Laporan"
                    icon="bar-chart-outline"
                    activeIcon="bar-chart"
                    index={1}
                    scrollX={scrollX}
                    screenWidth={screenWidth}
                    active={activeTab === 'reports'}
                    onPress={() => goToTab('reports')}
                    theme={theme}
                  />

                  <View style={styles.fabSlot}>
                    <ScalePressable
                      onPress={() => {
                        setEditingTx(null);
                        setQuickAddVisible(true);
                      }}
                      accessibilityLabel="Catat cepat"
                      style={[
                        styles.fab,
                        { backgroundColor: quickAddVisible ? theme.expense : theme.primary },
                      ]}
                    >
                      <Animated.View
                        style={{
                          transform: [
                            {
                              rotate: fabMorph.interpolate({
                                inputRange: [0, 1],
                                outputRange: ['0deg', '45deg'],
                              }),
                            },
                            {
                              scale: fabMorph.interpolate({
                                inputRange: [0, 0.5, 1],
                                outputRange: [1, 1.14, 1.04],
                              }),
                            },
                          ],
                        }}
                      >
                        <Ionicons name="add" size={28} color={theme.onPrimary} />
                      </Animated.View>
                    </ScalePressable>
                  </View>

                  <TabButton
                    label="Anggaran"
                    icon="pie-chart-outline"
                    activeIcon="pie-chart"
                    index={2}
                    scrollX={scrollX}
                    screenWidth={screenWidth}
                    active={activeTab === 'budgets'}
                    onPress={() => goToTab('budgets')}
                    theme={theme}
                  />
                  <TabButton
                    label="Dompet"
                    icon="wallet-outline"
                    activeIcon="wallet"
                    index={3}
                    scrollX={scrollX}
                    screenWidth={screenWidth}
                    active={activeTab === 'wallets'}
                    onPress={() => goToTab('wallets')}
                    theme={theme}
                  />
                </View>
              </SafeAreaView>

              <QuickAddModal
                visible={quickAddVisible}
                onClose={handleCloseQuickAdd}
                onSaved={handleQuickAddSaved}
                wallets={wallets}
                categories={categories}
                editingTx={editingTx}
              />

              <SettingsModal
                visible={settingsVisible}
                onClose={handleCloseSettings}
                pinEnabled={pinEnabled}
                biometricEnabled={biometricEnabled}
                onRefresh={handleRefresh}
                onOpenBackup={handleGoToBackup}
              />

              {revealState ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.themeRevealCircle,
                    {
                      left: revealState.x - revealState.radius,
                      top: revealState.y - revealState.radius,
                      width: revealState.radius * 2,
                      height: revealState.radius * 2,
                      borderRadius: revealState.radius,
                      backgroundColor: revealState.color,
                      opacity: revealOpacity,
                      transform: [{ scale: revealScale }],
                    },
                  ]}
                />
              ) : null}
            </View>
          )}

          {showSplash ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.splashOverlay, { opacity: splashOpacity }]}
            >
              <Animated.Image
                source={require('./assets/moneyflow-logo.png')}
                resizeMode="contain"
                style={[styles.splashLogo, { transform: [{ scale: splashScale }] }]}
              />
            </Animated.View>
          ) : null}
        </SafeAreaView>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}

function TabButton({
  label,
  icon,
  activeIcon,
  index,
  scrollX,
  screenWidth,
  active,
  onPress,
  theme,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  index: number;
  scrollX: Animated.Value;
  screenWidth: number;
  active: boolean;
  onPress: () => void;
  theme: ThemePalette;
}) {
  // Interpolate active/inactive crossfade directly from scrollX so colors track finger swipe.
  const center = index * screenWidth;
  const activeOpacity = scrollX.interpolate({
    inputRange: [center - screenWidth, center, center + screenWidth],
    outputRange: [0, 1, 0],
    extrapolate: 'clamp',
  });
  const inactiveOpacity = scrollX.interpolate({
    inputRange: [center - screenWidth, center, center + screenWidth],
    outputRange: [1, 0, 1],
    extrapolate: 'clamp',
  });
  const iconScale = scrollX.interpolate({
    inputRange: [center - screenWidth, center, center + screenWidth],
    outputRange: [0.94, 1.08, 0.94],
    extrapolate: 'clamp',
  });

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={styles.tabBtn}
    >
      <Animated.View style={[styles.tabIconLayer, { transform: [{ scale: iconScale }] }]}>
        <Animated.View style={[styles.tabIconAbs, { opacity: inactiveOpacity }]}>
          <Ionicons name={icon} size={22} color={theme.textMuted} />
        </Animated.View>
        <Animated.View style={[styles.tabIconAbs, { opacity: activeOpacity }]}>
          <Ionicons name={activeIcon} size={22} color={theme.primary} />
        </Animated.View>
      </Animated.View>
      <View style={styles.tabLabelStack}>
        <Animated.Text
          style={[styles.tabLabel, { color: theme.textMuted, fontWeight: '500', opacity: inactiveOpacity }]}
        >
          {label}
        </Animated.Text>
        <Animated.Text
          style={[
            styles.tabLabel,
            styles.tabLabelOverlay,
            { color: theme.primary, fontWeight: '700', opacity: activeOpacity },
          ]}
        >
          {label}
        </Animated.Text>
      </View>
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
  tabIndicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 3,
    borderBottomLeftRadius: RADIUS.pill,
    borderBottomRightRadius: RADIUS.pill,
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
  tabIconLayer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconAbs: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabelStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabelOverlay: {
    position: 'absolute',
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
  },
  themeRevealCircle: {
    position: 'absolute',
    zIndex: 9999,
  },
  splashOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#F5F6F3',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10000,
  },
  splashLogo: {
    width: 240,
    height: 240,
  },
});
