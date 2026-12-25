import {
  ADMIN_FEE_CATEGORY_NAME,
  type SpendingInsight,
  type TransactionDetailed,
} from '@/core/models';
import { formatRupiah, parseIsoDateTime } from './format';

/**
 * Generates up to 2 notable spending insight cards without any AI/cloud:
 * compares this week's spending per top-level category against the weekly average of the previous 4 weeks.
 */
export function computeWeeklyInsights(
  transactions: TransactionDetailed[],
  now: Date = new Date()
): SpendingInsight[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOffset = (startOfToday.getDay() + 6) % 7; // Monday = 0
  const thisWeekStart = new Date(startOfToday);
  thisWeekStart.setDate(thisWeekStart.getDate() - dayOffset);

  const fourWeeksAgoStart = new Date(thisWeekStart);
  fourWeeksAgoStart.setDate(fourWeeksAgoStart.getDate() - 28);

  const thisWeekByCat = new Map<string, { name: string; amount: number }>();
  const prevFourByCat = new Map<string, { name: string; amount: number }>();

  const addSpend = (
    map: Map<string, { name: string; amount: number }>,
    key: string,
    name: string,
    amount: number
  ) => {
    const existing = map.get(key);
    if (existing) {
      existing.amount += amount;
    } else {
      map.set(key, { name, amount });
    }
  };

  for (const tx of transactions) {
    const txDate = parseIsoDateTime(tx.date);
    if (txDate < fourWeeksAgoStart || txDate > now) continue;

    const isThisWeek = txDate >= thisWeekStart;
    const targetMap = isThisWeek ? thisWeekByCat : prevFourByCat;

    if (tx.type === 'expense') {
      const key = tx.parent_category_id || tx.category_id || 'other';
      const name = tx.parent_category_name || tx.category_name || 'Lainnya';
      addSpend(targetMap, key, name, tx.amount);
    } else if (tx.type === 'transfer' && tx.admin_fee > 0) {
      addSpend(targetMap, 'admin-fee', ADMIN_FEE_CATEGORY_NAME, tx.admin_fee);
    }
  }

  const candidates: Array<SpendingInsight & { score: number }> = [];

  for (const [key, thisWeek] of thisWeekByCat.entries()) {
    const prev = prevFourByCat.get(key);
    const avg = prev ? Math.round(prev.amount / 4) : 0;
    if (avg <= 0) continue;

    const diff = thisWeek.amount - avg;
    const percentChange = Math.round((diff / avg) * 100);

    if (percentChange > 20 && diff >= 20_000) {
      candidates.push({
        id: `insight-up-${key}`,
        categoryName: thisWeek.name,
        severity: 'warning',
        title: `${thisWeek.name} naik ${percentChange}%`,
        detail: `Minggu ini ${formatRupiah(thisWeek.amount)} vs rata-rata 4 minggu ${formatRupiah(avg)}.`,
        percentChange,
        thisWeekAmount: thisWeek.amount,
        avgFourWeeksAmount: avg,
        score: Math.abs(percentChange) + diff / 100_000,
      });
    } else if (percentChange < -25 && avg >= 50_000 && now.getDay() >= 4) {
      candidates.push({
        id: `insight-down-${key}`,
        categoryName: thisWeek.name,
        severity: 'positive',
        title: `${thisWeek.name} lebih hemat ${Math.abs(percentChange)}%`,
        detail: `Minggu ini ${formatRupiah(thisWeek.amount)} dibanding rata-rata ${formatRupiah(avg)}.`,
        percentChange,
        thisWeekAmount: thisWeek.amount,
        avgFourWeeksAmount: avg,
        score: Math.abs(percentChange) * 0.6,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, 2).map(({ score: _score, ...rest }) => rest);
}
