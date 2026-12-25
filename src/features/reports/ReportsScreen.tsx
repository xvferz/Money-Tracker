import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { Ionicons } from '@expo/vector-icons';
import type {
  CategorySpendItem,
  MonthlyCashflowPoint,
  SpendingInsight,
} from '@/core/models';
import { formatCompactRupiah, formatRupiah, getMonthKey, getMonthLabel } from '@/core/utils/format';
import {
  AnimatedFadeIn,
  Card,
  CurrencyText,
  EmptyState,
  ProgressBar,
  RollingCurrency,
  ScreenHeader,
} from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';

interface ReportsScreenProps {
  monthlySeries: MonthlyCashflowPoint[];
  topCategories: CategorySpendItem[];
  insights: SpendingInsight[];
  monthlyIncome: number;
  monthlyExpense: number;
  refreshing: boolean;
  onRefresh: () => void;
}

export const ReportsScreen = React.memo(function ReportsScreen({
  monthlySeries,
  topCategories,
  insights,
  monthlyIncome,
  monthlyExpense,
  refreshing,
  onRefresh,
}: ReportsScreenProps) {
  const { theme } = useTheme();
  const surplus = monthlyIncome - monthlyExpense;
  const savingsRatio =
    monthlyIncome > 0 ? Math.round(((monthlyIncome - monthlyExpense) / monthlyIncome) * 100) : 0;

  const barData = useMemo(() => {
    const out: Array<{
      value: number;
      label?: string;
      spacing?: number;
      labelWidth?: number;
      labelTextStyle?: { color: string; fontSize: number };
      frontColor: string;
    }> = [];

    for (const pt of monthlySeries) {
      out.push({
        value: Math.round(pt.income / 1000),
        label: pt.label,
        spacing: 4,
        labelWidth: 34,
        labelTextStyle: { color: theme.textMuted, fontSize: 11 },
        frontColor: theme.income,
      });
      out.push({
        value: Math.round(pt.expense / 1000),
        spacing: 16,
        frontColor: theme.expense,
      });
    }
    return out;
  }, [monthlySeries, theme]);

  const maxValue = useMemo(() => {
    let m = 100;
    for (const pt of monthlySeries) {
      m = Math.max(m, Math.round(pt.income / 1000), Math.round(pt.expense / 1000));
    }
    return Math.ceil(m * 1.15);
  }, [monthlySeries]);

  const hasChartData = monthlySeries.some((p) => p.income > 0 || p.expense > 0);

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
        title="Laporan"
        subtitle={`Analisis ${getMonthLabel(getMonthKey())}`}
      />

      <AnimatedFadeIn delay={40}>
        <Card style={styles.sectionCard}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Rasio Tabungan Bulan Ini</Text>
          <View style={styles.ratioRow}>
            <View>
              <RollingCurrency
                value={savingsRatio}
                formatter={(n) => `${n}`}
                suffix="%"
                style={[
                  styles.ratioBig,
                  { color: surplus >= 0 ? theme.income : theme.expense },
                ]}
              />
              <Text style={[styles.ratioSub, { color: theme.textSecondary }]}>
                {surplus >= 0
                  ? `Surplus ${formatRupiah(surplus)}`
                  : `Defisit ${formatRupiah(Math.abs(surplus))}`}
              </Text>
            </View>
            <View style={styles.ratioStats}>
              <Text style={[styles.ratioStatLine, { color: theme.income }]}>
                Masuk: {formatCompactRupiah(monthlyIncome)}
              </Text>
              <Text style={[styles.ratioStatLine, { color: theme.expense }]}>
                Keluar: {formatCompactRupiah(monthlyExpense)}
              </Text>
            </View>
          </View>
          <ProgressBar
            ratio={Math.max(0, Math.min(1, savingsRatio / 100))}
            color={surplus >= 0 ? theme.income : theme.expense}
            height={10}
          />
          <Text style={[styles.footnote, { color: theme.textMuted }]}>
            Nominal transfer dikecualikan. Biaya admin masuk ke kategori Biaya Admin.
          </Text>
        </Card>
      </AnimatedFadeIn>

      {insights.length > 0 ? (
        <View style={styles.insightsWrap}>
          <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            Insight Mingguan (vs rata-rata 4 minggu)
          </Text>
          {insights.map((ins) => {
            const isWarn = ins.severity === 'warning';
            const bg = isWarn ? theme.warningSoft : theme.incomeSoft;
            const fg = isWarn ? theme.warning : theme.income;
            return (
              <Card key={ins.id} style={[styles.insightCard, { backgroundColor: bg, borderColor: fg }]}>
                <View style={styles.insightRow}>
                  <Ionicons
                    name={isWarn ? 'trending-up-outline' : 'trending-down-outline'}
                    size={22}
                    color={fg}
                  />
                  <View style={styles.insightBody}>
                    <Text style={[styles.insightTitle, { color: fg }]}>{ins.title}</Text>
                    <Text style={[styles.insightDetail, { color: theme.text }]}>{ins.detail}</Text>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      <Card style={styles.sectionCard}>
        <View style={styles.chartHeader}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>Arus Kas 6 Bulan (rb)</Text>
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.income }]} />
              <Text style={[styles.legendText, { color: theme.textSecondary }]}>Masuk</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: theme.expense }]} />
              <Text style={[styles.legendText, { color: theme.textSecondary }]}>Keluar</Text>
            </View>
          </View>
        </View>
        {hasChartData ? (
          <View style={styles.chartWrap}>
            <BarChart
              data={barData}
              barWidth={14}
              maxValue={maxValue}
              noOfSections={4}
              yAxisThickness={0}
              xAxisThickness={1}
              xAxisColor={theme.border}
              rulesColor={theme.border}
              yAxisTextStyle={{ color: theme.textMuted, fontSize: 10 }}
              roundedTop
              isAnimated={false}
              height={170}
              initialSpacing={10}
            />
          </View>
        ) : (
          <EmptyState
            icon="bar-chart-outline"
            title="Belum ada data grafik"
            message="Catat pemasukan dan pengeluaran untuk melihat tren arus kas bulanan."
          />
        )}
      </Card>

      <Card style={styles.sectionCard}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>Kategori Pengeluaran Terbesar</Text>
        {topCategories.length === 0 ? (
          <Text style={[styles.emptyLine, { color: theme.textMuted }]}>
            Belum ada pengeluaran pada bulan ini.
          </Text>
        ) : (
          <View style={styles.catList}>
            {topCategories.map((cat) => (
              <View key={cat.categoryId} style={styles.catItem}>
                <View style={styles.catTop}>
                  <View style={styles.catNameRow}>
                    <Ionicons
                      name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                      size={16}
                      color={cat.color}
                    />
                    <Text style={[styles.catName, { color: theme.text }]}>{cat.categoryName}</Text>
                  </View>
                  <CurrencyText
                    value={`${formatRupiah(cat.amount)} (${cat.percentage}%)`}
                    style={[styles.catVal, { color: theme.text }]}
                  />
                </View>
                <ProgressBar ratio={cat.percentage / 100} color={cat.color} height={7} />
              </View>
            ))}
          </View>
        )}
      </Card>
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingBottom: 112,
    gap: SPACING.md,
  },
  sectionCard: {
    marginHorizontal: SPACING.lg,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: SPACING.md,
  },
  ratioRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: SPACING.md,
  },
  ratioBig: {
    fontSize: 32,
    fontWeight: '700',
  },
  ratioSub: {
    fontSize: 13,
    marginTop: 2,
  },
  ratioStats: {
    alignItems: 'flex-end',
    gap: 2,
  },
  ratioStatLine: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  footnote: {
    fontSize: 11,
    marginTop: SPACING.sm,
    lineHeight: 16,
  },
  insightsWrap: {
    marginHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  insightCard: {
    padding: SPACING.md,
  },
  insightRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'flex-start',
  },
  insightBody: {
    flex: 1,
  },
  insightTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  insightDetail: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  legendRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
  },
  chartWrap: {
    overflow: 'hidden',
    paddingTop: SPACING.sm,
  },
  emptyLine: {
    fontSize: 13,
    paddingVertical: SPACING.md,
  },
  catList: {
    gap: SPACING.md,
  },
  catItem: {
    gap: 6,
  },
  catTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  catName: {
    fontSize: 14,
    fontWeight: '600',
  },
  catVal: {
    fontSize: 13,
    fontWeight: '600',
  },
});
