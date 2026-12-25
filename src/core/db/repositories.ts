import {
  ADMIN_FEE_CATEGORY_NAME,
  type AppMetaRow,
  type BackupPayload,
  type Budget,
  type BudgetPeriodType,
  type BudgetWithUsage,
  type Category,
  type CategorySpendItem,
  type CategoryType,
  type CategoryWithMeta,
  type MonthlyCashflowPoint,
  type RecurringFrequency,
  type RecurringRule,
  type RecurringTemplateTx,
  type SavingsGoal,
  type Transaction,
  type TransactionDetailed,
  type TransactionFilter,
  type TransactionType,
  type Wallet,
  type WalletType,
  type WalletWithBalance,
} from '@/core/models';
import { getDb, runInTransaction } from './index';
import { SCHEMA_VERSION } from './schema';
import { generateUUID } from '@/core/utils/id';
import {
  addFrequency,
  getMonthKey,
  getMonthStartEnd,
  getRecentMonthKeys,
  getShortMonthLabel,
  getWeekKey,
  getWeekStartEnd,
  safeParseTags,
  toIsoDateTime,
} from '@/core/utils/format';

// ---------------------------------------------------------------------------
// App Meta
// ---------------------------------------------------------------------------
export async function getMetaMap(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<AppMetaRow>('SELECT key, value FROM app_meta');
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export async function setMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [key, value]);
}

// ---------------------------------------------------------------------------
// Wallets
// ---------------------------------------------------------------------------
export async function getWalletsWithBalance(includeArchived = false): Promise<WalletWithBalance[]> {
  const db = await getDb();
  const where = includeArchived ? '' : 'WHERE w.is_archived = 0';
  return db.getAllAsync<WalletWithBalance>(`
    SELECT
      w.id,
      w.name,
      w.type,
      w.initial_balance,
      w.currency,
      w.include_in_safe_to_spend,
      w.is_archived,
      w.initial_balance
        + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'income' AND t.wallet_id = w.id), 0)
        - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'expense' AND t.wallet_id = w.id), 0)
        - COALESCE((SELECT SUM(t.amount + t.admin_fee) FROM transactions t WHERE t.type = 'transfer' AND t.wallet_id = w.id), 0)
        + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'transfer' AND t.to_wallet_id = w.id), 0)
        + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'adjustment' AND t.wallet_id = w.id), 0)
        AS current_balance,
      (SELECT COUNT(*) FROM transactions t WHERE t.wallet_id = w.id OR t.to_wallet_id = w.id) AS tx_count
    FROM wallets w
    ${where}
    ORDER BY w.is_archived ASC, w.name ASC
  `);
}

export async function createWallet(input: {
  name: string;
  type: WalletType;
  initial_balance: number;
  include_in_safe_to_spend: boolean;
}): Promise<Wallet> {
  const name = input.name.trim();
  if (!name) throw new Error('Nama dompet wajib diisi.');
  const id = generateUUID();
  const wallet: Wallet = {
    id,
    name,
    type: input.type,
    initial_balance: Math.round(input.initial_balance),
    currency: 'IDR',
    include_in_safe_to_spend: input.include_in_safe_to_spend ? 1 : 0,
    is_archived: 0,
  };
  await runInTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO wallets (id, name, type, initial_balance, currency, include_in_safe_to_spend, is_archived)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [
        wallet.id,
        wallet.name,
        wallet.type,
        wallet.initial_balance,
        wallet.currency,
        wallet.include_in_safe_to_spend,
      ]
    );
  });
  return wallet;
}

export async function updateWallet(
  id: string,
  input: {
    name: string;
    type: WalletType;
    initial_balance: number;
    include_in_safe_to_spend: boolean;
  }
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('Nama dompet wajib diisi.');
  await runInTransaction(async (txn) => {
    await txn.runAsync(
      `UPDATE wallets
       SET name = ?, type = ?, initial_balance = ?, include_in_safe_to_spend = ?
       WHERE id = ?`,
      [name, input.type, Math.round(input.initial_balance), input.include_in_safe_to_spend ? 1 : 0, id]
    );
  });
}

export async function archiveOrDeleteWallet(id: string): Promise<'archived' | 'deleted'> {
  return runInTransaction(async (txn) => {
    const activeCount = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM wallets WHERE is_archived = 0'
    );
    if ((activeCount?.count ?? 0) <= 1) {
      throw new Error('Minimal harus ada satu dompet aktif.');
    }
    const usage = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM transactions WHERE wallet_id = ? OR to_wallet_id = ?',
      [id, id]
    );
    if (usage && usage.count > 0) {
      await txn.runAsync('UPDATE wallets SET is_archived = 1 WHERE id = ?', [id]);
      return 'archived';
    }
    await txn.runAsync('DELETE FROM wallets WHERE id = ?', [id]);
    return 'deleted';
  });
}

export async function restoreWallet(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE wallets SET is_archived = 0 WHERE id = ?', [id]);
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function getCategoriesWithMeta(includeArchived = false): Promise<CategoryWithMeta[]> {
  const db = await getDb();
  const where = includeArchived ? '' : 'WHERE c.is_archived = 0';
  return db.getAllAsync<CategoryWithMeta>(`
    SELECT
      c.id,
      c.name,
      c.type,
      c.icon,
      c.color,
      c.parent_id,
      c.is_archived,
      p.name AS parent_name,
      (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id) AS tx_count
    FROM categories c
    LEFT JOIN categories p ON p.id = c.parent_id
    ${where}
    ORDER BY c.is_archived ASC, c.type ASC, COALESCE(p.name, c.name) ASC, c.parent_id IS NOT NULL ASC, c.name ASC
  `);
}

export async function createCategory(input: {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  parent_id?: string | null;
}): Promise<Category> {
  const name = input.name.trim();
  if (!name) throw new Error('Nama kategori wajib diisi.');
  const cat: Category = {
    id: generateUUID(),
    name,
    type: input.type,
    icon: input.icon || 'pricetag-outline',
    color: input.color || '#52605B',
    parent_id: input.parent_id || null,
    is_archived: 0,
  };
  await runInTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO categories (id, name, type, icon, color, parent_id, is_archived)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [cat.id, cat.name, cat.type, cat.icon, cat.color, cat.parent_id]
    );
  });
  return cat;
}

export async function updateCategory(
  id: string,
  input: {
    name: string;
    icon: string;
    color: string;
    parent_id?: string | null;
  }
): Promise<void> {
  const name = input.name.trim();
  if (!name) throw new Error('Nama kategori wajib diisi.');
  await runInTransaction(async (txn) => {
    await txn.runAsync(
      'UPDATE categories SET name = ?, icon = ?, color = ?, parent_id = ? WHERE id = ?',
      [name, input.icon, input.color, input.parent_id || null, id]
    );
  });
}

export async function archiveOrDeleteCategory(id: string): Promise<'archived' | 'deleted'> {
  return runInTransaction(async (txn) => {
    const usage = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM transactions WHERE category_id = ?',
      [id]
    );
    const childCount = await txn.getFirstAsync<{ count: number }>(
      'SELECT COUNT(*) as count FROM categories WHERE parent_id = ? AND is_archived = 0',
      [id]
    );
    if ((usage && usage.count > 0) || (childCount && childCount.count > 0)) {
      await txn.runAsync('UPDATE categories SET is_archived = 1 WHERE id = ?', [id]);
      return 'archived';
    }
    await txn.runAsync('DELETE FROM categories WHERE id = ?', [id]);
    return 'deleted';
  });
}

export async function ensureAdminFeeCategoryId(txn?: Awaited<ReturnType<typeof getDb>>): Promise<string> {
  const db = txn ?? (await getDb());
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM categories WHERE LOWER(name) = LOWER(?) LIMIT 1',
    [ADMIN_FEE_CATEGORY_NAME]
  );
  if (existing) return existing.id;
  const id = generateUUID();
  await db.runAsync(
    `INSERT INTO categories (id, name, type, icon, color, parent_id, is_archived)
     VALUES (?, ?, 'expense', 'swap-horizontal-outline', '#6B7280', NULL, 0)`,
    [id, ADMIN_FEE_CATEGORY_NAME]
  );
  return id;
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------
export async function getTransactionsDetailed(
  filter?: TransactionFilter,
  limit = 500
): Promise<TransactionDetailed[]> {
  const db = await getDb();
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (filter) {
    if (filter.type && filter.type !== 'all') {
      clauses.push('t.type = ?');
      params.push(filter.type);
    }
    if (filter.walletId) {
      clauses.push('(t.wallet_id = ? OR t.to_wallet_id = ?)');
      params.push(filter.walletId, filter.walletId);
    }
    if (filter.categoryId) {
      clauses.push('(t.category_id = ? OR c.parent_id = ?)');
      params.push(filter.categoryId, filter.categoryId);
    }
    if (filter.dateFrom) {
      clauses.push('t.date >= ?');
      params.push(`${filter.dateFrom} 00:00:00`);
    }
    if (filter.dateTo) {
      clauses.push('t.date <= ?');
      params.push(`${filter.dateTo} 23:59:59`);
    }
    if (filter.exactAmount !== null && filter.exactAmount !== undefined && filter.exactAmount > 0) {
      clauses.push('ABS(t.amount) = ?');
      params.push(Math.round(filter.exactAmount));
    } else {
      if (filter.minAmount !== null && filter.minAmount !== undefined && filter.minAmount > 0) {
        clauses.push('ABS(t.amount) >= ?');
        params.push(Math.round(filter.minAmount));
      }
      if (filter.maxAmount !== null && filter.maxAmount !== undefined && filter.maxAmount > 0) {
        clauses.push('ABS(t.amount) <= ?');
        params.push(Math.round(filter.maxAmount));
      }
    }
    if (filter.keyword && filter.keyword.trim().length > 0) {
      const kw = `%${filter.keyword.trim().toLowerCase()}%`;
      clauses.push(
        '(LOWER(t.note) LIKE ? OR LOWER(t.tags) LIKE ? OR LOWER(COALESCE(c.name, \'\')) LIKE ? OR LOWER(w.name) LIKE ?)'
      );
      params.push(kw, kw, kw, kw);
    }
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(limit);

  return db.getAllAsync<TransactionDetailed>(
    `
    SELECT
      t.id,
      t.type,
      t.amount,
      t.admin_fee,
      t.wallet_id,
      t.to_wallet_id,
      t.category_id,
      t.date,
      t.note,
      t.tags,
      w.name AS wallet_name,
      tw.name AS to_wallet_name,
      c.name AS category_name,
      c.icon AS category_icon,
      c.color AS category_color,
      c.parent_id AS parent_category_id,
      pc.name AS parent_category_name
    FROM transactions t
    INNER JOIN wallets w ON w.id = t.wallet_id
    LEFT JOIN wallets tw ON tw.id = t.to_wallet_id
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN categories pc ON pc.id = c.parent_id
    ${where}
    ORDER BY t.date DESC, t.rowid DESC
    LIMIT ?
    `,
    params
  );
}

export async function saveTransaction(input: {
  id?: string;
  type: TransactionType;
  amount: number;
  admin_fee?: number;
  wallet_id: string;
  to_wallet_id?: string | null;
  category_id?: string | null;
  date?: string;
  note?: string;
  tags?: string[];
}): Promise<Transaction> {
  if (!input.wallet_id) throw new Error('Dompet asal wajib dipilih.');

  const amount = Math.round(input.amount);
  const adminFee = input.type === 'transfer' ? Math.max(0, Math.round(input.admin_fee ?? 0)) : 0;

  if (input.type === 'transfer') {
    if (!input.to_wallet_id) {
      throw new Error('Dompet tujuan wajib dipilih untuk transfer.');
    }
    if (input.wallet_id === input.to_wallet_id) {
      throw new Error('Dompet asal dan tujuan tidak boleh sama.');
    }
    if (amount <= 0) {
      throw new Error('Nominal transfer harus lebih dari 0.');
    }
  } else if (input.type === 'adjustment') {
    if (amount === 0) {
      throw new Error('Selisih penyesuaian saldo adalah 0 (saldo sudah cocok).');
    }
  } else {
    if (amount <= 0) {
      throw new Error('Nominal transaksi harus lebih dari 0.');
    }
  }

  const tx: Transaction = {
    id: input.id || generateUUID(),
    type: input.type,
    amount,
    admin_fee: adminFee,
    wallet_id: input.wallet_id,
    to_wallet_id: input.type === 'transfer' ? input.to_wallet_id ?? null : null,
    category_id:
      input.type === 'income' || input.type === 'expense' ? input.category_id ?? null : null,
    date: input.date || toIsoDateTime(),
    note: (input.note || '').trim(),
    tags: JSON.stringify(safeParseTags(input.tags ?? [])),
  };

  await runInTransaction(async (txn) => {
    if (tx.type === 'transfer' && tx.admin_fee > 0) {
      tx.category_id = await ensureAdminFeeCategoryId(txn);
    }

    if (input.id) {
      await txn.runAsync(
        `UPDATE transactions
         SET type = ?, amount = ?, admin_fee = ?, wallet_id = ?, to_wallet_id = ?,
             category_id = ?, date = ?, note = ?, tags = ?
         WHERE id = ?`,
        [
          tx.type,
          tx.amount,
          tx.admin_fee,
          tx.wallet_id,
          tx.to_wallet_id,
          tx.category_id,
          tx.date,
          tx.note,
          tx.tags,
          tx.id,
        ]
      );
    } else {
      await txn.runAsync(
        `INSERT INTO transactions
         (id, type, amount, admin_fee, wallet_id, to_wallet_id, category_id, date, note, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tx.id,
          tx.type,
          tx.amount,
          tx.admin_fee,
          tx.wallet_id,
          tx.to_wallet_id,
          tx.category_id,
          tx.date,
          tx.note,
          tx.tags,
        ]
      );
    }
  });

  return tx;
}

export async function reconcileWalletBalance(input: {
  wallet_id: string;
  actual_balance: number;
  note?: string;
}): Promise<Transaction> {
  return runInTransaction(async (txn) => {
    const row = await txn.getFirstAsync<{ current_balance: number }>(
      `
      SELECT
        w.initial_balance
          + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'income' AND t.wallet_id = w.id), 0)
          - COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'expense' AND t.wallet_id = w.id), 0)
          - COALESCE((SELECT SUM(t.amount + t.admin_fee) FROM transactions t WHERE t.type = 'transfer' AND t.wallet_id = w.id), 0)
          + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'transfer' AND t.to_wallet_id = w.id), 0)
          + COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.type = 'adjustment' AND t.wallet_id = w.id), 0)
          AS current_balance
      FROM wallets w
      WHERE w.id = ?
      `,
      [input.wallet_id]
    );

    if (!row) throw new Error('Dompet tidak ditemukan.');
    const diff = Math.round(input.actual_balance) - row.current_balance;
    if (diff === 0) {
      throw new Error('Saldo aplikasi sudah sama dengan saldo asli.');
    }

    const tx: Transaction = {
      id: generateUUID(),
      type: 'adjustment',
      amount: diff,
      admin_fee: 0,
      wallet_id: input.wallet_id,
      to_wallet_id: null,
      category_id: null,
      date: toIsoDateTime(),
      note: (input.note || '').trim() || 'Penyesuaian saldo (rekonsiliasi)',
      tags: JSON.stringify(['rekonsiliasi']),
    };

    await txn.runAsync(
      `INSERT INTO transactions
       (id, type, amount, admin_fee, wallet_id, to_wallet_id, category_id, date, note, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tx.id, tx.type, tx.amount, 0, tx.wallet_id, null, null, tx.date, tx.note, tx.tags]
    );

    return tx;
  });
}

export async function deleteTransaction(id: string): Promise<void> {
  await runInTransaction(async (txn) => {
    await txn.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
  });
}

export async function getMonthlySummary(
  monthKey: string = getMonthKey()
): Promise<{ income: number; expense: number; adminFee: number; surplus: number }> {
  const db = await getDb();
  const { start, end } = getMonthStartEnd(monthKey);

  const row = await db.getFirstAsync<{
    income: number;
    expense: number;
    admin_fee: number;
  }>(
    `
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expense,
      COALESCE(SUM(CASE WHEN type = 'transfer' THEN admin_fee ELSE 0 END), 0) AS admin_fee
    FROM transactions
    WHERE date >= ? AND date <= ?
    `,
    [start, end]
  );

  const income = row?.income ?? 0;
  const adminFee = row?.admin_fee ?? 0;
  const expense = (row?.expense ?? 0) + adminFee;
  return { income, expense, adminFee, surplus: income - expense };
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
export async function getMonthlyCashflowSeries(months = 6): Promise<MonthlyCashflowPoint[]> {
  const keys = getRecentMonthKeys(months);
  const points: MonthlyCashflowPoint[] = [];
  for (const key of keys) {
    const summary = await getMonthlySummary(key);
    points.push({
      monthKey: key,
      label: getShortMonthLabel(key),
      income: summary.income,
      expense: summary.expense,
      surplus: summary.surplus,
    });
  }
  return points;
}

export async function getTopExpenseCategories(
  monthKey: string = getMonthKey()
): Promise<CategorySpendItem[]> {
  const db = await getDb();
  const { start, end } = getMonthStartEnd(monthKey);

  const expenseRows = await db.getAllAsync<{
    category_id: string;
    category_name: string;
    color: string;
    icon: string;
    amount: number;
  }>(
    `
    SELECT
      COALESCE(pc.id, c.id, 'other') AS category_id,
      COALESCE(pc.name, c.name, 'Lainnya') AS category_name,
      COALESCE(pc.color, c.color, '#5C6B73') AS color,
      COALESCE(pc.icon, c.icon, 'ellipsis-horizontal-circle-outline') AS icon,
      SUM(t.amount) AS amount
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN categories pc ON pc.id = c.parent_id
    WHERE t.type = 'expense' AND t.date >= ? AND t.date <= ?
    GROUP BY COALESCE(pc.id, c.id, 'other')
    `,
    [start, end]
  );

  const feeRow = await db.getFirstAsync<{ fee_sum: number }>(
    `SELECT COALESCE(SUM(admin_fee), 0) AS fee_sum
     FROM transactions
     WHERE type = 'transfer' AND admin_fee > 0 AND date >= ? AND date <= ?`,
    [start, end]
  );

  const map = new Map<string, { categoryId: string; categoryName: string; color: string; icon: string; amount: number }>();
  for (const r of expenseRows) {
    map.set(r.category_id, {
      categoryId: r.category_id,
      categoryName: r.category_name,
      color: r.color,
      icon: r.icon,
      amount: r.amount,
    });
  }

  if (feeRow && feeRow.fee_sum > 0) {
    const existingAdmin = Array.from(map.values()).find(
      (item) => item.categoryName.toLowerCase() === ADMIN_FEE_CATEGORY_NAME.toLowerCase()
    );
    if (existingAdmin) {
      existingAdmin.amount += feeRow.fee_sum;
    } else {
      map.set('admin-fee', {
        categoryId: 'admin-fee',
        categoryName: ADMIN_FEE_CATEGORY_NAME,
        color: '#6B7280',
        icon: 'swap-horizontal-outline',
        amount: feeRow.fee_sum,
      });
    }
  }

  const list = Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  const total = list.reduce((sum, item) => sum + item.amount, 0);

  return list.map((item) => ({
    ...item,
    percentage: total > 0 ? Math.round((item.amount / total) * 100) : 0,
  }));
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------
export async function getBudgetsWithUsage(periodType?: BudgetPeriodType): Promise<BudgetWithUsage[]> {
  const db = await getDb();
  const currentMonth = getMonthKey();
  const currentWeek = getWeekKey();

  let rows: Array<
    Budget & { category_name: string; category_icon: string; category_color: string }
  >;

  if (periodType === 'monthly') {
    rows = await db.getAllAsync(
      `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM budgets b
       INNER JOIN categories c ON c.id = b.category_id
       WHERE b.period_type = 'monthly' AND b.period_key = ?
       ORDER BY c.name ASC`,
      [currentMonth]
    );
  } else if (periodType === 'weekly') {
    rows = await db.getAllAsync(
      `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM budgets b
       INNER JOIN categories c ON c.id = b.category_id
       WHERE b.period_type = 'weekly' AND b.period_key = ?
       ORDER BY c.name ASC`,
      [currentWeek]
    );
  } else {
    rows = await db.getAllAsync(
      `SELECT b.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM budgets b
       INNER JOIN categories c ON c.id = b.category_id
       WHERE (b.period_type = 'monthly' AND b.period_key = ?)
          OR (b.period_type = 'weekly' AND b.period_key = ?)
       ORDER BY b.period_type ASC, c.name ASC`,
      [currentMonth, currentWeek]
    );
  }

  const results: BudgetWithUsage[] = [];
  for (const row of rows) {
    const range =
      row.period_type === 'monthly'
        ? getMonthStartEnd(row.period_key)
        : getWeekStartEnd(row.period_key);

    const spendRow = await db.getFirstAsync<{ total: number }>(
      `
      SELECT COALESCE(SUM(t.amount), 0) AS total
      FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.type = 'expense'
        AND (t.category_id = ? OR c.parent_id = ?)
        AND t.date >= ? AND t.date <= ?
      `,
      [row.category_id, row.category_id, range.start, range.end]
    );

    let spentAmount = spendRow?.total ?? 0;

    if (row.category_name.toLowerCase() === ADMIN_FEE_CATEGORY_NAME.toLowerCase()) {
      const feeRow = await db.getFirstAsync<{ fee_total: number }>(
        `SELECT COALESCE(SUM(admin_fee), 0) AS fee_total
         FROM transactions
         WHERE type = 'transfer' AND admin_fee > 0 AND date >= ? AND date <= ?`,
        [range.start, range.end]
      );
      spentAmount += feeRow?.fee_total ?? 0;
    }

    results.push({
      ...row,
      spent_amount: spentAmount,
      ratio: row.limit_amount > 0 ? spentAmount / row.limit_amount : 0,
    });
  }

  return results;
}

export async function upsertBudget(input: {
  id?: string;
  category_id: string;
  limit_amount: number;
  period_type: BudgetPeriodType;
  period_key?: string;
}): Promise<Budget> {
  const limit = Math.round(input.limit_amount);
  if (limit <= 0) throw new Error('Batas anggaran harus lebih dari 0.');
  const periodKey =
    input.period_key || (input.period_type === 'monthly' ? getMonthKey() : getWeekKey());

  return runInTransaction(async (txn) => {
    const existing = input.id
      ? await txn.getFirstAsync<Budget>('SELECT * FROM budgets WHERE id = ?', [input.id])
      : await txn.getFirstAsync<Budget>(
          'SELECT * FROM budgets WHERE category_id = ? AND period_type = ? AND period_key = ?',
          [input.category_id, input.period_type, periodKey]
        );

    if (existing) {
      await txn.runAsync(
        'UPDATE budgets SET category_id = ?, limit_amount = ?, period_type = ?, period_key = ? WHERE id = ?',
        [input.category_id, limit, input.period_type, periodKey, existing.id]
      );
      return {
        ...existing,
        category_id: input.category_id,
        limit_amount: limit,
        period_type: input.period_type,
        period_key: periodKey,
      };
    }

    const budget: Budget = {
      id: generateUUID(),
      category_id: input.category_id,
      limit_amount: limit,
      period_type: input.period_type,
      period_key: periodKey,
    };
    await txn.runAsync(
      `INSERT INTO budgets (id, category_id, limit_amount, period_type, period_key)
       VALUES (?, ?, ?, ?, ?)`,
      [budget.id, budget.category_id, budget.limit_amount, budget.period_type, budget.period_key]
    );
    return budget;
  });
}

export async function deleteBudget(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM budgets WHERE id = ?', [id]);
}

// ---------------------------------------------------------------------------
// Savings Goals
// ---------------------------------------------------------------------------
export async function getSavingsGoals(): Promise<SavingsGoal[]> {
  const db = await getDb();
  return db.getAllAsync<SavingsGoal>(
    'SELECT * FROM savings_goals ORDER BY is_completed ASC, target_date IS NULL ASC, target_date ASC, name ASC'
  );
}

export async function saveSavingsGoal(input: {
  id?: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date?: string | null;
  wallet_id?: string | null;
}): Promise<SavingsGoal> {
  const name = input.name.trim();
  if (!name) throw new Error('Nama target tabungan wajib diisi.');
  const targetAmount = Math.round(input.target_amount);
  if (targetAmount <= 0) throw new Error('Nominal target harus lebih dari 0.');
  const currentAmount = Math.max(0, Math.round(input.current_amount));
  const isCompleted = currentAmount >= targetAmount ? 1 : 0;

  const goal: SavingsGoal = {
    id: input.id || generateUUID(),
    name,
    target_amount: targetAmount,
    current_amount: currentAmount,
    target_date: input.target_date || null,
    wallet_id: input.wallet_id || null,
    is_completed: isCompleted,
  };

  await runInTransaction(async (txn) => {
    if (input.id) {
      await txn.runAsync(
        `UPDATE savings_goals
         SET name = ?, target_amount = ?, current_amount = ?, target_date = ?, wallet_id = ?, is_completed = ?
         WHERE id = ?`,
        [
          goal.name,
          goal.target_amount,
          goal.current_amount,
          goal.target_date,
          goal.wallet_id,
          goal.is_completed,
          goal.id,
        ]
      );
    } else {
      await txn.runAsync(
        `INSERT INTO savings_goals (id, name, target_amount, current_amount, target_date, wallet_id, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          goal.id,
          goal.name,
          goal.target_amount,
          goal.current_amount,
          goal.target_date,
          goal.wallet_id,
          goal.is_completed,
        ]
      );
    }
  });

  return goal;
}

export async function contributeToSavingsGoal(id: string, delta: number): Promise<void> {
  await runInTransaction(async (txn) => {
    const goal = await txn.getFirstAsync<SavingsGoal>('SELECT * FROM savings_goals WHERE id = ?', [
      id,
    ]);
    if (!goal) throw new Error('Target tabungan tidak ditemukan.');
    const nextAmount = Math.max(0, goal.current_amount + Math.round(delta));
    const isCompleted = nextAmount >= goal.target_amount ? 1 : 0;
    await txn.runAsync(
      'UPDATE savings_goals SET current_amount = ?, is_completed = ? WHERE id = ?',
      [nextAmount, isCompleted, id]
    );
  });
}

export async function deleteSavingsGoal(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM savings_goals WHERE id = ?', [id]);
}

// ---------------------------------------------------------------------------
// Recurring Rules
// ---------------------------------------------------------------------------
export async function getRecurringRules(): Promise<RecurringRule[]> {
  const db = await getDb();
  return db.getAllAsync<RecurringRule>(
    'SELECT * FROM recurring_rules ORDER BY is_active DESC, next_run_date ASC'
  );
}

export async function saveRecurringRule(input: {
  id?: string;
  template_tx: RecurringTemplateTx;
  frequency: RecurringFrequency;
  next_run_date: string;
  is_active?: boolean;
}): Promise<RecurringRule> {
  if (input.template_tx.amount <= 0) {
    throw new Error('Nominal transaksi rutin harus lebih dari 0.');
  }
  const rule: RecurringRule = {
    id: input.id || generateUUID(),
    template_tx: JSON.stringify(input.template_tx),
    frequency: input.frequency,
    next_run_date: input.next_run_date,
    is_active: input.is_active === false ? 0 : 1,
  };
  await runInTransaction(async (txn) => {
    if (input.id) {
      await txn.runAsync(
        `UPDATE recurring_rules SET template_tx = ?, frequency = ?, next_run_date = ?, is_active = ? WHERE id = ?`,
        [rule.template_tx, rule.frequency, rule.next_run_date, rule.is_active, rule.id]
      );
    } else {
      await txn.runAsync(
        `INSERT INTO recurring_rules (id, template_tx, frequency, next_run_date, is_active)
         VALUES (?, ?, ?, ?, ?)`,
        [rule.id, rule.template_tx, rule.frequency, rule.next_run_date, rule.is_active]
      );
    }
  });
  return rule;
}

export async function toggleRecurringRule(id: string, isActive: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE recurring_rules SET is_active = ? WHERE id = ?', [
    isActive ? 1 : 0,
    id,
  ]);
}

export async function deleteRecurringRule(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM recurring_rules WHERE id = ?', [id]);
}

/**
 * Executes a single recurring rule right now: writes the transaction and advances next_run_date.
 */
export async function executeRecurringRuleNow(rule: RecurringRule): Promise<void> {
  const tpl = JSON.parse(rule.template_tx) as RecurringTemplateTx;
  await saveTransaction({
    type: tpl.type,
    amount: tpl.amount,
    admin_fee: tpl.admin_fee,
    wallet_id: tpl.wallet_id,
    to_wallet_id: tpl.to_wallet_id,
    category_id: tpl.category_id,
    date: toIsoDateTime(),
    note: tpl.note || 'Transaksi berulang',
    tags: [...(tpl.tags || []), 'rutin'],
  });
  const nextDate = addFrequency(rule.next_run_date, rule.frequency);
  const db = await getDb();
  await db.runAsync('UPDATE recurring_rules SET next_run_date = ? WHERE id = ?', [
    nextDate,
    rule.id,
  ]);
}

// ---------------------------------------------------------------------------
// Backup & Restore Helpers
// ---------------------------------------------------------------------------
export async function exportAllTablesAsPayload(): Promise<BackupPayload> {
  const db = await getDb();
  const [wallets, categories, transactions, recurring_rules, budgets, savings_goals, app_meta] =
    await Promise.all([
      db.getAllAsync<Wallet>('SELECT * FROM wallets'),
      db.getAllAsync<Category>('SELECT * FROM categories'),
      db.getAllAsync<Transaction>('SELECT * FROM transactions ORDER BY date DESC'),
      db.getAllAsync<RecurringRule>('SELECT * FROM recurring_rules'),
      db.getAllAsync<Budget>('SELECT * FROM budgets'),
      db.getAllAsync<SavingsGoal>('SELECT * FROM savings_goals'),
      db.getAllAsync<AppMetaRow>('SELECT * FROM app_meta'),
    ]);

  return {
    version: SCHEMA_VERSION,
    exported_at: toIsoDateTime(),
    wallets,
    categories,
    transactions,
    recurring_rules,
    budgets,
    savings_goals,
    app_meta,
  };
}

export async function getExistingEntityIds(): Promise<{
  wallets: Set<string>;
  categories: Set<string>;
  transactions: Set<string>;
  budgets: Set<string>;
  goals: Set<string>;
  recurring: Set<string>;
}> {
  const db = await getDb();
  const [w, c, t, b, g, r] = await Promise.all([
    db.getAllAsync<{ id: string }>('SELECT id FROM wallets'),
    db.getAllAsync<{ id: string }>('SELECT id FROM categories'),
    db.getAllAsync<{ id: string }>('SELECT id FROM transactions'),
    db.getAllAsync<{ id: string }>('SELECT id FROM budgets'),
    db.getAllAsync<{ id: string }>('SELECT id FROM savings_goals'),
    db.getAllAsync<{ id: string }>('SELECT id FROM recurring_rules'),
  ]);
  return {
    wallets: new Set(w.map((x) => x.id)),
    categories: new Set(c.map((x) => x.id)),
    transactions: new Set(t.map((x) => x.id)),
    budgets: new Set(b.map((x) => x.id)),
    goals: new Set(g.map((x) => x.id)),
    recurring: new Set(r.map((x) => x.id)),
  };
}

export async function importBackupPayload(payload: BackupPayload): Promise<{
  insertedTransactions: number;
  skippedTransactions: number;
}> {
  let insertedTransactions = 0;
  let skippedTransactions = 0;

  await runInTransaction(async (txn) => {
    for (const w of payload.wallets || []) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO wallets
         (id, name, type, initial_balance, currency, include_in_safe_to_spend, is_archived)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          w.id,
          w.name,
          w.type,
          Math.round(w.initial_balance || 0),
          w.currency || 'IDR',
          w.include_in_safe_to_spend ? 1 : 0,
          w.is_archived ? 1 : 0,
        ]
      );
    }

    // Insert parent categories before sub-categories to respect foreign key
    const sortedCats = [...(payload.categories || [])].sort(
      (a, b) => (a.parent_id ? 1 : 0) - (b.parent_id ? 1 : 0)
    );
    for (const c of sortedCats) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO categories
         (id, name, type, icon, color, parent_id, is_archived)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [c.id, c.name, c.type, c.icon || 'pricetag-outline', c.color || '#52605B', c.parent_id || null, c.is_archived ? 1 : 0]
      );
    }

    for (const t of payload.transactions || []) {
      const exists = await txn.getFirstAsync<{ id: string }>(
        'SELECT id FROM transactions WHERE id = ?',
        [t.id]
      );
      if (exists) {
        skippedTransactions += 1;
        continue;
      }
      await txn.runAsync(
        `INSERT OR IGNORE INTO transactions
         (id, type, amount, admin_fee, wallet_id, to_wallet_id, category_id, date, note, tags)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id,
          t.type,
          Math.round(t.amount || 0),
          Math.round(t.admin_fee || 0),
          t.wallet_id,
          t.to_wallet_id || null,
          t.category_id || null,
          t.date,
          t.note || '',
          typeof t.tags === 'string' ? t.tags : JSON.stringify(t.tags || []),
        ]
      );
      insertedTransactions += 1;
    }

    for (const b of payload.budgets || []) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO budgets (id, category_id, limit_amount, period_type, period_key)
         VALUES (?, ?, ?, ?, ?)`,
        [b.id, b.category_id, Math.round(b.limit_amount || 0), b.period_type, b.period_key]
      );
    }

    for (const g of payload.savings_goals || []) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO savings_goals
         (id, name, target_amount, current_amount, target_date, wallet_id, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          g.id,
          g.name,
          Math.round(g.target_amount || 0),
          Math.round(g.current_amount || 0),
          g.target_date || null,
          g.wallet_id || null,
          g.is_completed ? 1 : 0,
        ]
      );
    }

    for (const r of payload.recurring_rules || []) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO recurring_rules (id, template_tx, frequency, next_run_date, is_active)
         VALUES (?, ?, ?, ?, ?)`,
        [r.id, r.template_tx, r.frequency, r.next_run_date, r.is_active ? 1 : 0]
      );
    }
  });

  return { insertedTransactions, skippedTransactions };
}
