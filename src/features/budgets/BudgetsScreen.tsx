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
  FREQUENCY_LABELS,
  type BudgetPeriodType,
  type BudgetWithUsage,
  type CategoryWithMeta,
  type RecurringFrequency,
  type RecurringRule,
  type RecurringTemplateTx,
  type SavingsGoal,
  type WalletWithBalance,
} from '@/core/models';
import {
  contributeToSavingsGoal,
  deleteBudget,
  deleteRecurringRule,
  deleteSavingsGoal,
  executeRecurringRuleNow,
  saveRecurringRule,
  saveSavingsGoal,
  toggleRecurringRule,
  upsertBudget,
} from '@/core/db/repositories';
import {
  formatRupiah,
  formatShortDate,
  getMonthKey,
  getWeekKey,
  parseUnsignedIntegerInput,
  toIsoDateTime,
} from '@/core/utils/format';
import {
  BottomSheetModal,
  Card,
  Chip,
  CurrencyText,
  EmptyState,
  PrimaryButton,
  ProgressBar,
  ScreenHeader,
} from '@/ui/components';
import { RADIUS, SPACING, useTheme } from '@/ui/theme';
import { scheduleRecurringNotifications } from './notifications';

interface BudgetsScreenProps {
  budgets: BudgetWithUsage[];
  goals: SavingsGoal[];
  recurringRules: RecurringRule[];
  categories: CategoryWithMeta[];
  wallets: WalletWithBalance[];
  refreshing: boolean;
  onRefresh: () => void;
}

type SubTab = 'budgets' | 'goals' | 'recurring';

export function BudgetsScreen({
  budgets,
  goals,
  recurringRules,
  categories,
  wallets,
  refreshing,
  onRefresh,
}: BudgetsScreenProps) {
  const { theme } = useTheme();
  const [subTab, setSubTab] = useState<SubTab>('budgets');

  // Budget modal
  const [budgetModal, setBudgetModal] = useState(false);
  const [bCatId, setBCatId] = useState('');
  const [bLimit, setBLimit] = useState('');
  const [bPeriod, setBPeriod] = useState<BudgetPeriodType>('monthly');

  // Goal modal
  const [goalModal, setGoalModal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gCurrent, setGCurrent] = useState('');
  const [gDate, setGDate] = useState('');
  const [gWalletId, setGWalletId] = useState<string | null>(null);

  // Contribute modal
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribRaw, setContribRaw] = useState('');

  // Recurring modal
  const [recModal, setRecModal] = useState(false);
  const [rNote, setRNote] = useState('');
  const [rAmount, setRAmount] = useState('');
  const [rType, setRType] = useState<'expense' | 'income'>('expense');
  const [rWalletId, setRWalletId] = useState('');
  const [rCatId, setRCatId] = useState<string | null>(null);
  const [rFreq, setRFreq] = useState<RecurringFrequency>('monthly');
  const [rNextDate, setRNextDate] = useState(toIsoDateTime());

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense' && c.is_archived === 0 && !c.parent_id),
    [categories]
  );

  const activeWallets = useMemo(() => wallets.filter((w) => w.is_archived === 0), [wallets]);

  const openAddBudget = () => {
    setBCatId(expenseCategories[0]?.id || '');
    setBLimit('');
    setBPeriod('monthly');
    setBudgetModal(true);
  };

  const handleSaveBudget = async () => {
    try {
      const limit = parseUnsignedIntegerInput(bLimit);
      await upsertBudget({
        category_id: bCatId,
        limit_amount: limit,
        period_type: bPeriod,
        period_key: bPeriod === 'monthly' ? getMonthKey() : getWeekKey(),
      });
      setBudgetModal(false);
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Periksa input anggaran.');
    }
  };

  const openAddGoal = (goal?: SavingsGoal) => {
    if (goal) {
      setEditingGoalId(goal.id);
      setGName(goal.name);
      setGTarget(String(goal.target_amount));
      setGCurrent(String(goal.current_amount));
      setGDate(goal.target_date ? goal.target_date.slice(0, 10) : '');
      setGWalletId(goal.wallet_id);
    } else {
      setEditingGoalId(null);
      setGName('');
      setGTarget('');
      setGCurrent('0');
      setGDate('');
      setGWalletId(null);
    }
    setGoalModal(true);
  };

  const handleSaveGoal = async () => {
    try {
      const targetDate = gDate.trim() ? `${gDate.trim()} 09:00:00` : null;
      await saveSavingsGoal({
        id: editingGoalId || undefined,
        name: gName,
        target_amount: parseUnsignedIntegerInput(gTarget),
        current_amount: parseUnsignedIntegerInput(gCurrent),
        target_date: targetDate,
        wallet_id: gWalletId,
      });
      setGoalModal(false);
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Periksa input target.');
    }
  };

  const handleContributeGoal = async () => {
    if (!contribGoal) return;
    try {
      const delta = parseUnsignedIntegerInput(contribRaw);
      if (delta <= 0) {
        Alert.alert('Nominal kosong', 'Masukkan jumlah setoran lebih dari Rp0.');
        return;
      }
      await contributeToSavingsGoal(contribGoal.id, delta);
      setContribGoal(null);
      setContribRaw('');
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Gagal menambah progres.');
    }
  };

  const openAddRecurring = () => {
    setRNote('');
    setRAmount('');
    setRType('expense');
    setRWalletId(activeWallets[0]?.id || '');
    setRCatId(expenseCategories[0]?.id || null);
    setRFreq('monthly');
    setRNextDate(toIsoDateTime());
    setRecModal(true);
  };

  const handleSaveRecurring = async () => {
    try {
      const tpl: RecurringTemplateTx = {
        type: rType,
        amount: parseUnsignedIntegerInput(rAmount),
        admin_fee: 0,
        wallet_id: rWalletId,
        to_wallet_id: null,
        category_id: rCatId,
        note: rNote.trim() || 'Tagihan rutin',
        tags: ['rutin'],
      };
      const saved = await saveRecurringRule({
        template_tx: tpl,
        frequency: rFreq,
        next_run_date: rNextDate.trim() || toIsoDateTime(),
        is_active: true,
      });
      await scheduleRecurringNotifications([...recurringRules, saved]);
      setRecModal(false);
      onRefresh();
    } catch (err) {
      Alert.alert('Gagal', err instanceof Error ? err.message : 'Periksa input transaksi rutin.');
    }
  };

  const renderAddAction = () => (
    <TouchableOpacity
      onPress={() => {
        if (subTab === 'budgets') openAddBudget();
        else if (subTab === 'goals') openAddGoal();
        else openAddRecurring();
      }}
      accessibilityLabel="Tambah baru"
      style={[styles.addBtn, { backgroundColor: theme.primary }]}
    >
      <Ionicons name="add" size={22} color={theme.onPrimary} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      >
        <ScreenHeader
          title="Anggaran & Rutin"
          subtitle="Kontrol batas belanja, target, dan tagihan"
          rightAction={renderAddAction()}
        />

        <View style={[styles.segment, { backgroundColor: theme.surfaceAlt }]}>
          {(
            [
              { id: 'budgets', label: 'Anggaran' },
              { id: 'goals', label: 'Target' },
              { id: 'recurring', label: 'Rutin' },
            ] as const
          ).map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => setSubTab(item.id)}
              style={[
                styles.segmentItem,
                subTab === item.id && { backgroundColor: theme.surface },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: subTab === item.id ? theme.text : theme.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {subTab === 'budgets' ? (
          budgets.length === 0 ? (
            <EmptyState
              icon="pie-chart-outline"
              title="Belum ada anggaran"
              message="Tetapkan batas mingguan atau bulanan per kategori untuk memantau pemakaian."
              actionLabel="Buat Anggaran"
              onAction={openAddBudget}
            />
          ) : (
            <View style={styles.list}>
              {budgets.map((b) => {
                const pct = Math.round(b.ratio * 100);
                const statusColor =
                  b.ratio >= 1
                    ? theme.expense
                    : b.ratio >= 0.8
                      ? theme.warning
                      : theme.income;
                const statusLabel =
                  b.ratio >= 1 ? 'Melebihi' : b.ratio >= 0.8 ? 'Hampir habis' : 'Aman';
                return (
                  <Card key={b.id} style={styles.itemCard}>
                    <View style={styles.itemHeader}>
                      <View style={styles.itemTitleRow}>
                        <Ionicons
                          name={(b.category_icon as keyof typeof Ionicons.glyphMap) || 'pricetag-outline'}
                          size={18}
                          color={b.category_color}
                        />
                        <View>
                          <Text style={[styles.itemTitle, { color: theme.text }]}>
                            {b.category_name}
                          </Text>
                          <Text style={[styles.itemMeta, { color: theme.textMuted }]}>
                            {b.period_type === 'monthly' ? 'Bulanan' : 'Mingguan'} · {b.period_key}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.rightMeta}>
                        <Text style={[styles.statusBadgeText, { color: statusColor }]}>
                          {statusLabel} ({pct}%)
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            Alert.alert('Hapus Anggaran', `Hapus anggaran ${b.category_name}?`, [
                              { text: 'Batal', style: 'cancel' },
                              {
                                text: 'Hapus',
                                style: 'destructive',
                                onPress: () => void deleteBudget(b.id).then(onRefresh),
                              },
                            ]);
                          }}
                          style={styles.iconTouch}
                        >
                          <Ionicons name="trash-outline" size={18} color={theme.textMuted} />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <ProgressBar ratio={b.ratio} color={statusColor} height={9} />
                    <View style={styles.itemFooter}>
                      <CurrencyText
                        value={`Terpakai ${formatRupiah(b.spent_amount)}`}
                        style={[styles.footerText, { color: theme.text }]}
                      />
                      <CurrencyText
                        value={`Batas ${formatRupiah(b.limit_amount)}`}
                        style={[styles.footerText, { color: theme.textSecondary }]}
                      />
                    </View>
                  </Card>
                );
              })}
            </View>
          )
        ) : null}

        {subTab === 'goals' ? (
          goals.length === 0 ? (
            <EmptyState
              icon="flag-outline"
              title="Belum ada target tabungan"
              message="Buat target seperti Dana Darurat atau Beli Laptop untuk melacak progres."
              actionLabel="Tambah Target"
              onAction={() => openAddGoal()}
            />
          ) : (
            <View style={styles.list}>
              {goals.map((g) => {
                const ratio = g.target_amount > 0 ? g.current_amount / g.target_amount : 0;
                const pct = Math.min(100, Math.round(ratio * 100));
                return (
                  <Card key={g.id} style={styles.itemCard}>
                    <View style={styles.itemHeader}>
                      <View style={styles.flexOne}>
                        <Text style={[styles.itemTitle, { color: theme.text }]}>{g.name}</Text>
                        <Text style={[styles.itemMeta, { color: theme.textMuted }]}>
                          {g.target_date
                            ? `Target: ${formatShortDate(g.target_date)}`
                            : 'Tanpa tenggat'}
                          {g.is_completed === 1 ? ' · Tercapai' : ''}
                        </Text>
                      </View>
                      <CurrencyText
                        value={`${pct}%`}
                        style={[
                          styles.statusBadgeText,
                          { color: g.is_completed === 1 ? theme.income : theme.primary },
                        ]}
                      />
                    </View>
                    <ProgressBar
                      ratio={ratio}
                      color={g.is_completed === 1 ? theme.income : theme.primary}
                      height={9}
                    />
                    <View style={styles.itemFooter}>
                      <CurrencyText
                        value={`${formatRupiah(g.current_amount)} / ${formatRupiah(g.target_amount)}`}
                        style={[styles.footerText, { color: theme.text }]}
                      />
                    </View>
                    <View style={styles.goalActions}>
                      <PrimaryButton
                        label="Tambah Dana"
                        variant="outline"
                        onPress={() => {
                          setContribGoal(g);
                          setContribRaw('');
                        }}
                        style={styles.goalActionBtn}
                      />
                      <TouchableOpacity
                        onPress={() => openAddGoal(g)}
                        style={[styles.smallIconBtn, { borderColor: theme.border }]}
                      >
                        <Ionicons name="create-outline" size={18} color={theme.text} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          Alert.alert('Hapus Target', `Hapus target "${g.name}"?`, [
                            { text: 'Batal', style: 'cancel' },
                            {
                              text: 'Hapus',
                              style: 'destructive',
                              onPress: () => void deleteSavingsGoal(g.id).then(onRefresh),
                            },
                          ]);
                        }}
                        style={[styles.smallIconBtn, { borderColor: theme.border }]}
                      >
                        <Ionicons name="trash-outline" size={18} color={theme.expense} />
                      </TouchableOpacity>
                    </View>
                  </Card>
                );
              })}
            </View>
          )
        ) : null}

        {subTab === 'recurring' ? (
          recurringRules.length === 0 ? (
            <EmptyState
              icon="repeat-outline"
              title="Belum ada transaksi rutin"
              message="Jadwalkan tagihan listrik, sewa, atau gaji agar muncul di Safe-to-Spend dan notifikasi lokal."
              actionLabel="Tambah Rutin"
              onAction={openAddRecurring}
            />
          ) : (
            <View style={styles.list}>
              {recurringRules.map((rule) => {
                let tpl: RecurringTemplateTx = {
                  type: 'expense',
                  amount: 0,
                  admin_fee: 0,
                  wallet_id: '',
                  to_wallet_id: null,
                  category_id: null,
                  note: 'Tagihan rutin',
                  tags: [],
                };
                try {
                  tpl = JSON.parse(rule.template_tx) as RecurringTemplateTx;
                } catch {
                  // fallback default above
                }
                const walletName =
                  wallets.find((w) => w.id === tpl.wallet_id)?.name || 'Dompet';
                return (
                  <Card key={rule.id} style={styles.itemCard}>
                    <View style={styles.itemHeader}>
                      <View style={styles.flexOne}>
                        <Text style={[styles.itemTitle, { color: theme.text }]}>
                          {tpl.note || 'Transaksi rutin'}
                        </Text>
                        <Text style={[styles.itemMeta, { color: theme.textMuted }]}>
                          {FREQUENCY_LABELS[rule.frequency]} · {walletName} · Jadwal:{' '}
                          {formatShortDate(rule.next_run_date)}
                        </Text>
                      </View>
                      <Switch
                        value={rule.is_active === 1}
                        onValueChange={(val) => {
                          void toggleRecurringRule(rule.id, val).then(() => {
                            void scheduleRecurringNotifications(recurringRules);
                            onRefresh();
                          });
                        }}
                        trackColor={{ true: theme.primary }}
                      />
                    </View>
                    <View style={styles.itemFooter}>
                      <CurrencyText
                        value={formatRupiah(tpl.amount)}
                        style={[
                          styles.footerAmount,
                          { color: tpl.type === 'income' ? theme.income : theme.expense },
                        ]}
                      />
                      <View style={styles.recActions}>
                        <TouchableOpacity
                          onPress={() => {
                            void executeRecurringRuleNow(rule).then(() => {
                              Alert.alert('Tercatat', 'Transaksi rutin berhasil dicatat.');
                              onRefresh();
                            });
                          }}
                          style={[styles.runNowBtn, { backgroundColor: theme.primarySoft }]}
                        >
                          <Text style={[styles.runNowText, { color: theme.primary }]}>
                            Catat Sekarang
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => {
                            Alert.alert('Hapus Rutin', 'Hapus jadwal transaksi ini?', [
                              { text: 'Batal', style: 'cancel' },
                              {
                                text: 'Hapus',
                                style: 'destructive',
                                onPress: () => void deleteRecurringRule(rule.id).then(onRefresh),
                              },
                            ]);
                          }}
                          style={styles.iconTouch}
                        >
                          <Ionicons name="trash-outline" size={18} color={theme.expense} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </Card>
                );
              })}
            </View>
          )
        ) : null}
      </ScrollView>

      {/* Budget Modal */}
      <BottomSheetModal
        visible={budgetModal}
        onClose={() => setBudgetModal(false)}
        title="Tambah Anggaran"
      >
        <Text style={[styles.label, { color: theme.textSecondary }]}>Periode</Text>
        <View style={styles.rowGap}>
          <Chip
            label="Bulanan"
            active={bPeriod === 'monthly'}
            onPress={() => setBPeriod('monthly')}
          />
          <Chip
            label="Mingguan"
            active={bPeriod === 'weekly'}
            onPress={() => setBPeriod('weekly')}
          />
        </View>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Kategori</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.rowGap}>
            {expenseCategories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                active={bCatId === c.id}
                color={c.color}
                onPress={() => setBCatId(c.id)}
              />
            ))}
          </View>
        </ScrollView>
        <Text style={[styles.label, { color: theme.textSecondary }]}>Batas Nominal (Rp)</Text>
        <TextInput
          value={bLimit}
          onChangeText={setBLimit}
          keyboardType="number-pad"
          placeholder="Contoh: 1500000"
          placeholderTextColor={theme.textMuted}
          style={[
            styles.input,
            { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
          ]}
        />
        <PrimaryButton label="Simpan Anggaran" onPress={() => void handleSaveBudget()} style={styles.modalBtn} />
      </BottomSheetModal>

      {/* Goal Modal */}
      <BottomSheetModal
        visible={goalModal}
        onClose={() => setGoalModal(false)}
        title={editingGoalId ? 'Edit Target Tabungan' : 'Target Tabungan Baru'}
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nama Target</Text>
          <TextInput
            value={gName}
            onChangeText={setGName}
            placeholder="Contoh: Dana Darurat"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nominal Target (Rp)</Text>
          <TextInput
            value={gTarget}
            onChangeText={setGTarget}
            keyboardType="number-pad"
            placeholder="10000000"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Terkumpul Saat Ini (Rp)</Text>
          <TextInput
            value={gCurrent}
            onChangeText={setGCurrent}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Tenggat (opsional, YYYY-MM-DD)
          </Text>
          <TextInput
            value={gDate}
            onChangeText={setGDate}
            placeholder="2026-12-31"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <PrimaryButton label="Simpan Target" onPress={() => void handleSaveGoal()} style={styles.modalBtn} />
        </ScrollView>
      </BottomSheetModal>

      {/* Contribute Goal Modal */}
      <BottomSheetModal
        visible={!!contribGoal}
        onClose={() => setContribGoal(null)}
        title={`Tambah Dana: ${contribGoal?.name || ''}`}
      >
        <Text style={[styles.label, { color: theme.textSecondary }]}>Nominal Setoran (Rp)</Text>
        <TextInput
          value={contribRaw}
          onChangeText={setContribRaw}
          keyboardType="number-pad"
          placeholder="250000"
          placeholderTextColor={theme.textMuted}
          autoFocus
          style={[
            styles.input,
            { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
          ]}
        />
        <PrimaryButton label="Tambahkan" onPress={() => void handleContributeGoal()} style={styles.modalBtn} />
      </BottomSheetModal>

      {/* Recurring Modal */}
      <BottomSheetModal
        visible={recModal}
        onClose={() => setRecModal(false)}
        title="Transaksi Berulang Baru"
      >
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={styles.rowGap}>
            <Chip
              label="Pengeluaran"
              active={rType === 'expense'}
              color={theme.expense}
              onPress={() => setRType('expense')}
            />
            <Chip
              label="Pemasukan"
              active={rType === 'income'}
              color={theme.income}
              onPress={() => setRType('income')}
            />
          </View>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nama Tagihan / Rutin</Text>
          <TextInput
            value={rNote}
            onChangeText={setRNote}
            placeholder="Contoh: Listrik PLN / Kos / Gaji"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Nominal (Rp)</Text>
          <TextInput
            value={rAmount}
            onChangeText={setRAmount}
            keyboardType="number-pad"
            placeholder="300000"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>Frekuensi</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rowGap}>
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((f) => (
                <Chip
                  key={f}
                  label={FREQUENCY_LABELS[f]}
                  active={rFreq === f}
                  onPress={() => setRFreq(f)}
                />
              ))}
            </View>
          </ScrollView>
          <Text style={[styles.label, { color: theme.textSecondary }]}>Dompet</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.rowGap}>
              {activeWallets.map((w) => (
                <Chip
                  key={w.id}
                  label={w.name}
                  active={rWalletId === w.id}
                  onPress={() => setRWalletId(w.id)}
                />
              ))}
            </View>
          </ScrollView>
          <Text style={[styles.label, { color: theme.textSecondary }]}>
            Jadwal Berikutnya (YYYY-MM-DD HH:MM:SS)
          </Text>
          <TextInput
            value={rNextDate}
            onChangeText={setRNextDate}
            style={[
              styles.input,
              { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
            ]}
          />
          <PrimaryButton
            label="Simpan Jadwal & Notifikasi"
            onPress={() => void handleSaveRecurring()}
            style={styles.modalBtn}
          />
        </ScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingBottom: 112,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: SPACING.lg,
    marginVertical: SPACING.md,
    padding: 4,
    borderRadius: RADIUS.md,
  },
  segmentItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
  },
  list: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  itemCard: {
    gap: SPACING.sm,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  itemMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconTouch: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
  footerAmount: {
    fontSize: 16,
    fontWeight: '700',
  },
  goalActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  goalActionBtn: {
    flex: 1,
    minHeight: 42,
  },
  smallIconBtn: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  runNowBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  runNowText: {
    fontSize: 12,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: SPACING.md,
    marginBottom: 6,
  },
  rowGap: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  input: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    minHeight: 46,
    fontSize: 14,
  },
  modalBtn: {
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
});
