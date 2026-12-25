export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'credit' | 'paylater';

export type CategoryType = 'income' | 'expense';

export type TransactionType = 'income' | 'expense' | 'transfer' | 'adjustment';

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type BudgetPeriodType = 'weekly' | 'monthly';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  initial_balance: number;
  currency: string;
  include_in_safe_to_spend: number; // 0 | 1
  is_archived: number; // 0 | 1
}

export interface WalletWithBalance extends Wallet {
  current_balance: number;
  tx_count: number;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  parent_id: string | null;
  is_archived: number; // 0 | 1
}

export interface CategoryWithMeta extends Category {
  tx_count: number;
  parent_name?: string | null;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number; // INTEGER rupiah penuh; khusus adjustment boleh positif/negatif
  admin_fee: number; // INTEGER >= 0, khusus transfer
  wallet_id: string;
  to_wallet_id: string | null;
  category_id: string | null;
  date: string; // YYYY-MM-DD HH:MM:SS
  note: string;
  tags: string; // JSON array string
}

export interface TransactionDetailed extends Transaction {
  wallet_name: string;
  to_wallet_name: string | null;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  parent_category_id: string | null;
  parent_category_name: string | null;
}

export interface RecurringTemplateTx {
  type: Exclude<TransactionType, 'adjustment'>;
  amount: number;
  admin_fee: number;
  wallet_id: string;
  to_wallet_id: string | null;
  category_id: string | null;
  note: string;
  tags: string[];
}

export interface RecurringRule {
  id: string;
  template_tx: string; // JSON string of RecurringTemplateTx
  frequency: RecurringFrequency;
  next_run_date: string; // YYYY-MM-DD HH:MM:SS
  is_active: number; // 0 | 1
}

export interface Budget {
  id: string;
  category_id: string;
  limit_amount: number;
  period_type: BudgetPeriodType;
  period_key: string; // YYYY-MM atau YYYY-Www
}

export interface BudgetWithUsage extends Budget {
  category_name: string;
  category_icon: string;
  category_color: string;
  spent_amount: number;
  ratio: number; // 0..inf
}

export interface SavingsGoal {
  id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  wallet_id: string | null;
  is_completed: number; // 0 | 1
}

export interface AppMetaRow {
  key: string;
  value: string;
}

export interface TransactionFilter {
  keyword?: string;
  exactAmount?: number | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  dateFrom?: string | null; // YYYY-MM-DD
  dateTo?: string | null; // YYYY-MM-DD
  walletId?: string | null;
  categoryId?: string | null;
  type?: TransactionType | 'all';
}

export interface SafeToSpendResult {
  dailyAmount: number;
  rawAvailable: number;
  eligibleBalance: number;
  remainingRecurringThisMonth: number;
  remainingGoalsDueThisMonth: number;
  remainingDays: number;
  isDeficit: boolean;
  deficitAmount: number;
}

export interface MonthlyCashflowPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 'Jul', 'Agu'
  income: number;
  expense: number;
  surplus: number;
}

export interface CategorySpendItem {
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  amount: number;
  percentage: number;
}

export interface SpendingInsight {
  id: string;
  categoryName: string;
  severity: 'warning' | 'positive' | 'info';
  title: string;
  detail: string;
  percentChange: number;
  thisWeekAmount: number;
  avgFourWeeksAmount: number;
}

export interface BackupPayload {
  version: number;
  exported_at: string;
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  recurring_rules: RecurringRule[];
  budgets: Budget[];
  savings_goals: SavingsGoal[];
  app_meta: AppMetaRow[];
}

export interface ImportPreviewSummary {
  sourceFormat: 'xlsx' | 'csv' | 'json';
  fileName: string;
  payload: BackupPayload;
  newWallets: number;
  newCategories: number;
  newTransactions: number;
  duplicateTransactions: number;
  newBudgets: number;
  newGoals: number;
  newRecurring: number;
}

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  credit: 'Kartu Kredit',
  paylater: 'PayLater',
};

export const WALLET_TYPE_ICONS: Record<WalletType, string> = {
  cash: 'cash-outline',
  bank: 'business-outline',
  ewallet: 'phone-portrait-outline',
  savings: 'shield-checkmark-outline',
  credit: 'card-outline',
  paylater: 'time-outline',
};

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
  yearly: 'Tahunan',
};

export const ADMIN_FEE_CATEGORY_NAME = 'Biaya Admin';
