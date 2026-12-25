import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as XLSX from 'xlsx';
import {
  type BackupPayload,
  type ImportPreviewSummary,
  type Transaction,
  type TransactionType,
} from '@/core/models';
import {
  exportAllTablesAsPayload,
  getBudgetsWithUsage,
  getExistingEntityIds,
  getMonthlyCashflowSeries,
  getSavingsGoals,
  getTransactionsDetailed,
  getWalletsWithBalance,
  importBackupPayload,
  setMeta,
} from '@/core/db/repositories';
import { safeParseTags, toDateOnly, toIsoDateTime } from '@/core/utils/format';
import { generateUUID } from '@/core/utils/id';

function backupFileName(ext: 'xlsx' | 'csv' | 'json'): string {
  return `cashflow_backup_${toDateOnly(new Date())}.${ext}`;
}

export async function exportBackup(format: 'xlsx' | 'csv' | 'json'): Promise<string> {
  const fileName = backupFileName(format);
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;

  if (format === 'json') {
    const payload = await exportAllTablesAsPayload();
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2), {
      encoding: FileSystem.EncodingType.UTF8,
    });
  } else if (format === 'csv') {
    const txs = await getTransactionsDetailed(undefined, 10000);
    const headers = [
      'id',
      'tanggal',
      'tipe',
      'dompet_asal',
      'dompet_tujuan',
      'kategori',
      'sub_kategori',
      'nominal',
      'biaya_admin',
      'tag',
      'catatan',
    ];
    const escapeCsv = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      if (/[",\n\r]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const lines = [headers.join(',')];
    for (const t of txs) {
      const cat = t.parent_category_name || t.category_name || '';
      const subCat = t.parent_category_name ? t.category_name || '' : '';
      lines.push(
        [
          t.id,
          t.date,
          t.type,
          t.wallet_name,
          t.to_wallet_name || '',
          cat,
          subCat,
          t.amount,
          t.admin_fee,
          safeParseTags(t.tags).join(';'),
          t.note,
        ]
          .map(escapeCsv)
          .join(',')
      );
    }
    // UTF-8 BOM for clean Excel opening on Windows
    const bom = '\uFEFF';
    await FileSystem.writeAsStringAsync(fileUri, bom + lines.join('\r\n'), {
      encoding: FileSystem.EncodingType.UTF8,
    });
  } else {
    const [txs, wallets, monthlySeries, budgets, goals, fullPayload] = await Promise.all([
      getTransactionsDetailed(undefined, 10000),
      getWalletsWithBalance(true),
      getMonthlyCashflowSeries(12),
      getBudgetsWithUsage(),
      getSavingsGoals(),
      exportAllTablesAsPayload(),
    ]);

    const wb = XLSX.utils.book_new();

    // Sheet 1: Transaksi (nominal as pure numbers!)
    const txSheetRows = txs.map((t) => ({
      id: t.id,
      tanggal: t.date,
      tipe: t.type,
      dompet_asal: t.wallet_name,
      dompet_tujuan: t.to_wallet_name || '',
      kategori: t.parent_category_name || t.category_name || '',
      sub_kategori: t.parent_category_name ? t.category_name || '' : '',
      nominal: Number(t.amount),
      biaya_admin: Number(t.admin_fee),
      tag: safeParseTags(t.tags).join(';'),
      catatan: t.note,
    }));
    const wsTx = XLSX.utils.json_to_sheet(txSheetRows);
    XLSX.utils.book_append_sheet(wb, wsTx, 'Transaksi');

    // Sheet 2: Ringkasan
    const summaryRows: Array<Record<string, string | number>> = monthlySeries.map((m) => ({
      bagian: 'Bulanan',
      label: m.monthKey,
      pemasukan: Number(m.income),
      pengeluaran: Number(m.expense),
      surplus_defisit: Number(m.surplus),
      saldo_akhir: '',
    }));
    for (const w of wallets) {
      summaryRows.push({
        bagian: 'Dompet',
        label: `${w.name} (${w.type})${w.is_archived ? ' [Arsip]' : ''}`,
        pemasukan: '',
        pengeluaran: '',
        surplus_defisit: '',
        saldo_akhir: Number(w.current_balance),
      });
    }
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');

    // Sheet 3: Anggaran_Target
    const budgetGoalRows: Array<Record<string, string | number>> = budgets.map((b) => ({
      jenis: 'Anggaran',
      nama: b.category_name,
      periode: `${b.period_type} (${b.period_key})`,
      tercapai_terpakai: Number(b.spent_amount),
      target_batas: Number(b.limit_amount),
      status: b.ratio >= 1 ? 'Melebihi' : b.ratio >= 0.8 ? 'Peringatan' : 'Aman',
    }));
    for (const g of goals) {
      budgetGoalRows.push({
        jenis: 'Target Tabungan',
        nama: g.name,
        periode: g.target_date ? g.target_date.slice(0, 10) : 'Tanpa tenggat',
        tercapai_terpakai: Number(g.current_amount),
        target_batas: Number(g.target_amount),
        status: g.is_completed === 1 ? 'Tercapai' : 'Berjalan',
      });
    }
    const wsBG = XLSX.utils.json_to_sheet(budgetGoalRows);
    XLSX.utils.book_append_sheet(wb, wsBG, 'Anggaran_Target');

    // Sheet 4: Master_Data
    const masterRows: Array<Record<string, string | number>> = fullPayload.wallets.map((w) => ({
      tabel: 'wallet',
      id: w.id,
      nama: w.name,
      tipe: w.type,
      saldo_awal_warna: Number(w.initial_balance),
      induk_atau_safe: w.include_in_safe_to_spend,
      arsip: w.is_archived,
    }));
    for (const c of fullPayload.categories) {
      masterRows.push({
        tabel: 'category',
        id: c.id,
        nama: c.name,
        tipe: c.type,
        saldo_awal_warna: c.color,
        induk_atau_safe: c.parent_id || '',
        arsip: c.is_archived,
      });
    }
    const wsMaster = XLSX.utils.json_to_sheet(masterRows);
    XLSX.utils.book_append_sheet(wb, wsMaster, 'Master_Data');

    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
    await FileSystem.writeAsStringAsync(fileUri, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  }

  await setMeta('last_backup_at', toIsoDateTime());

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(fileUri, {
      dialogTitle: `Bagikan ${fileName}`,
      mimeType:
        format === 'xlsx'
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          : format === 'csv'
            ? 'text/csv'
            : 'application/json',
    });
  }

  return fileName;
}

export async function pickAndPreviewBackup(): Promise<ImportPreviewSummary | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    type: [
      'application/json',
      'text/csv',
      'text/comma-separated-values',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      '*/*',
    ],
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const nameLower = asset.name.toLowerCase();
  const existingIds = await getExistingEntityIds();
  const currentPayload = await exportAllTablesAsPayload();

  let parsedPayload: BackupPayload;
  let sourceFormat: 'xlsx' | 'csv' | 'json' = 'json';

  if (nameLower.endsWith('.json')) {
    sourceFormat = 'json';
    const raw = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    const json = JSON.parse(raw) as BackupPayload;
    if (!json || !Array.isArray(json.transactions)) {
      throw new Error('Format file JSON tidak valid.');
    }
    parsedPayload = json;
  } else if (nameLower.endsWith('.csv') || nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
    sourceFormat = nameLower.endsWith('.csv') ? 'csv' : 'xlsx';
    let wb: XLSX.WorkBook;
    if (sourceFormat === 'csv') {
      const raw = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      wb = XLSX.read(raw.replace(/^\uFEFF/, ''), { type: 'string' });
    } else {
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      wb = XLSX.read(base64, { type: 'base64' });
    }

    const txSheetName = wb.SheetNames.includes('Transaksi') ? 'Transaksi' : wb.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[txSheetName]);

    const walletByName = new Map(
      currentPayload.wallets.map((w) => [w.name.toLowerCase(), w.id])
    );
    const catByName = new Map(
      currentPayload.categories.map((c) => [c.name.toLowerCase(), c.id])
    );
    const fallbackWalletId = currentPayload.wallets[0]?.id;
    if (!fallbackWalletId) {
      throw new Error('Tidak ada dompet default untuk impor.');
    }

    const mappedTxs: Transaction[] = rows
      .filter((r) => r.nominal !== undefined && r.nominal !== '')
      .map((r) => {
        const typeStr = String(r.tipe || 'expense').toLowerCase();
        const type: TransactionType =
          typeStr === 'income' || typeStr === 'transfer' || typeStr === 'adjustment'
            ? typeStr
            : 'expense';
        const wName = String(r.dompet_asal || '').toLowerCase();
        const twName = String(r.dompet_tujuan || '').toLowerCase();
        const catName = String(r.sub_kategori || r.kategori || '').toLowerCase();
        const tagsStr = String(r.tag || '');

        return {
          id: r.id ? String(r.id) : generateUUID(),
          type,
          amount: Math.round(Number(r.nominal) || 0),
          admin_fee: Math.round(Number(r.biaya_admin) || 0),
          wallet_id: walletByName.get(wName) || fallbackWalletId,
          to_wallet_id: type === 'transfer' ? walletByName.get(twName) || null : null,
          category_id: catByName.get(catName) || null,
          date: r.tanggal ? String(r.tanggal) : toIsoDateTime(),
          note: String(r.catatan || ''),
          tags: JSON.stringify(
            tagsStr
              .split(';')
              .map((s) => s.trim())
              .filter(Boolean)
          ),
        };
      });

    parsedPayload = {
      version: 1,
      exported_at: toIsoDateTime(),
      wallets: [],
      categories: [],
      transactions: mappedTxs,
      recurring_rules: [],
      budgets: [],
      savings_goals: [],
      app_meta: [],
    };
  } else {
    throw new Error('Format file belum didukung. Gunakan .xlsx, .csv, atau .json.');
  }

  let duplicateTransactions = 0;
  let newTransactions = 0;
  for (const t of parsedPayload.transactions || []) {
    if (existingIds.transactions.has(t.id)) duplicateTransactions += 1;
    else newTransactions += 1;
  }

  return {
    sourceFormat,
    fileName: asset.name,
    payload: parsedPayload,
    newWallets: (parsedPayload.wallets || []).filter((w) => !existingIds.wallets.has(w.id)).length,
    newCategories: (parsedPayload.categories || []).filter((c) => !existingIds.categories.has(c.id))
      .length,
    newTransactions,
    duplicateTransactions,
    newBudgets: (parsedPayload.budgets || []).filter((b) => !existingIds.budgets.has(b.id)).length,
    newGoals: (parsedPayload.savings_goals || []).filter((g) => !existingIds.goals.has(g.id)).length,
    newRecurring: (parsedPayload.recurring_rules || []).filter((r) => !existingIds.recurring.has(r.id))
      .length,
  };
}

export async function confirmImportBackup(summary: ImportPreviewSummary): Promise<{
  insertedTransactions: number;
  skippedTransactions: number;
}> {
  return importBackupPayload(summary.payload);
}
