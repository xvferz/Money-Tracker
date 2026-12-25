import type { Category, TransactionType, Wallet } from '@/core/models';

export interface ParsedQuickEntry {
  type: Exclude<TransactionType, 'adjustment'>;
  amount: number;
  adminFee: number;
  walletId: string | null;
  toWalletId: string | null;
  categoryId: string | null;
  note: string;
  tags: string[];
  confidence: 'high' | 'medium' | 'low';
  matchedTokens: string[];
}

const KEYWORD_CATEGORY_MAP: Array<{ keywords: string[]; categoryName: string; type: 'income' | 'expense' }> = [
  { keywords: ['gaji', 'salary', 'upah', 'honor', 'pendapatan', 'freelance', 'proyek'], categoryName: 'Gaji', type: 'income' },
  { keywords: ['bonus', 'thr', 'dividen', 'cashback', 'komisi', 'hadiah', 'reimburse'], categoryName: 'Bonus', type: 'income' },
  { keywords: ['kopi', 'makan', 'sarapan', 'siang', 'malam', 'bakso', 'nasi', 'mie', 'warteg', 'sate', 'jajan', 'cafe', 'resto', 'minum', 'snack', 'boba', 'roti'], categoryName: 'Makan', type: 'expense' },
  { keywords: ['ojek', 'gojek', 'grab', 'goride', 'gocar', 'bensin', 'pertamax', 'pertalite', 'parkir', 'tol', 'krl', 'mrt', 'transjakarta', 'bus', 'tiket', 'kereta', 'angkot', 'taxi'], categoryName: 'Transportasi', type: 'expense' },
  { keywords: ['listrik', 'pln', 'air', 'pdam', 'wifi', 'indihome', 'internet', 'pulsa', 'kuota', 'paket', 'bpjs', 'sewa', 'kos', 'kontrakan', 'cicilan', 'pajak', 'tagihan', 'langganan'], categoryName: 'Tagihan', type: 'expense' },
  { keywords: ['admin', 'biaya', 'fee', 'transfer fee', 'potongan'], categoryName: 'Biaya Admin', type: 'expense' },
  { keywords: ['belanja', 'supermarket', 'indomaret', 'alfamart', 'shopee', 'tokped', 'tokopedia', 'lazada', 'baju', 'sepatu', 'skincare', 'sabun', 'groceries', 'pasar'], categoryName: 'Belanja', type: 'expense' },
  { keywords: ['nonton', 'bioskop', 'netflix', 'spotify', 'game', 'topup', 'hiburan', 'konser', 'liburan', 'hotel', 'jalan'], categoryName: 'Hiburan', type: 'expense' },
];

function parseAmountToken(raw: string): number {
  const lower = raw.toLowerCase().trim();
  const match = /^(\d+(?:[.,]\d+)?)\s*(jt|juta|m|rb|ribu|k)?$/i.exec(lower);
  if (!match) return 0;

  let numStr = match[1];
  const suffix = (match[2] || '').toLowerCase();

  if (suffix) {
    numStr = numStr.replace(',', '.');
    const val = Number.parseFloat(numStr);
    if (!Number.isFinite(val)) return 0;
    if (suffix === 'jt' || suffix === 'juta' || suffix === 'm') {
      return Math.round(val * 1_000_000);
    }
    if (suffix === 'rb' || suffix === 'ribu' || suffix === 'k') {
      return Math.round(val * 1_000);
    }
  }

  // Handle thousand separators like 25.000 or 1,500,000
  if (/^\d{1,3}([.,]\d{3})+$/.test(numStr)) {
    return Number.parseInt(numStr.replace(/[.,]/g, ''), 10) || 0;
  }

  return Number.parseInt(numStr.replace(/[^\d]/g, ''), 10) || 0;
}

/**
 * Parses Indonesian quick-entry text completely offline using regex.
 * Examples:
 *  - "kopi 25rb gopay"
 *  - "gaji 5.5jt bca #kerja"
 *  - "transfer 200rb bca ke gopay admin 2500"
 */
export function parseQuickEntry(
  input: string,
  wallets: Wallet[],
  categories: Category[]
): ParsedQuickEntry {
  const activeWallets = wallets.filter((w) => w.is_archived === 0);
  const activeCategories = categories.filter((c) => c.is_archived === 0);
  const matchedTokens: string[] = [];

  const text = input.trim();
  if (!text) {
    return {
      type: 'expense',
      amount: 0,
      adminFee: 0,
      walletId: activeWallets[0]?.id ?? null,
      toWalletId: null,
      categoryId: null,
      note: '',
      tags: [],
      confidence: 'low',
      matchedTokens,
    };
  }

  const lower = text.toLowerCase();

  // Extract hashtags
  const tags: string[] = [];
  const tagMatches = text.match(/#([a-zA-Z0-9_-]+)/g);
  if (tagMatches) {
    for (const tag of tagMatches) {
      tags.push(tag.slice(1).toLowerCase());
    }
  }

  let working = lower.replace(/#[a-zA-Z0-9_-]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Extract admin fee first if present
  let adminFee = 0;
  const adminMatch = /\b(?:admin|fee|biaya)\s+(?:rp\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:jt|juta|m|rb|ribu|k)?)\b/i.exec(working);
  if (adminMatch) {
    adminFee = parseAmountToken(adminMatch[1]);
    matchedTokens.push(`admin:${adminFee}`);
    working = working.replace(adminMatch[0], ' ');
  }

  // Detect transfer syntax
  const isTransfer = /\b(transfer|tf|kirim|pindah)\b/i.test(working);
  let type: Exclude<TransactionType, 'adjustment'> = isTransfer ? 'transfer' : 'expense';

  // Extract primary amount
  let amount = 0;
  const amountRegex = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?\s*(?:jt|juta|m|rb|ribu|k)?)\b/gi;
  let amountMatch: RegExpExecArray | null;
  while ((amountMatch = amountRegex.exec(working)) !== null) {
    const candidate = parseAmountToken(amountMatch[1]);
    if (candidate > 0) {
      amount = candidate;
      matchedTokens.push(`nominal:${candidate}`);
      working = working.replace(amountMatch[0], ' ');
      break;
    }
  }

  // Sort wallets by name length desc so specific names match first
  const sortedWallets = [...activeWallets].sort((a, b) => b.name.length - a.name.length);
  let walletId: string | null = null;
  let toWalletId: string | null = null;

  if (isTransfer) {
    const toMatch = /\bke\s+([a-z0-9\s-]+)/i.exec(working);
    if (toMatch) {
      const targetSlice = toMatch[1].trim();
      const targetWallet = sortedWallets.find((w) => targetSlice.startsWith(w.name.toLowerCase()));
      if (targetWallet) {
        toWalletId = targetWallet.id;
        matchedTokens.push(`ke:${targetWallet.name}`);
      }
    }
    const remainingWithoutKe = working.replace(/\bke\s+[a-z0-9_-]+/i, ' ');
    const srcWallet = sortedWallets.find((w) => {
      const escaped = w.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`\\b${escaped}\\b`, 'i').test(remainingWithoutKe) && w.id !== toWalletId;
    });
    if (srcWallet) {
      walletId = srcWallet.id;
      matchedTokens.push(`dari:${srcWallet.name}`);
    }
  } else {
    for (const w of sortedWallets) {
      const escaped = w.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(working)) {
        walletId = w.id;
        matchedTokens.push(`dompet:${w.name}`);
        working = working.replace(regex, ' ');
        break;
      }
    }
  }

  // Detect category by exact category name match first, then keyword dictionary
  let categoryId: string | null = null;
  if (!isTransfer) {
    const exactCat = [...activeCategories]
      .sort((a, b) => b.name.length - a.name.length)
      .find((c) => {
        const escaped = c.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`, 'i').test(working);
      });

    if (exactCat) {
      categoryId = exactCat.id;
      type = exactCat.type;
      matchedTokens.push(`kategori:${exactCat.name}`);
    } else {
      for (const rule of KEYWORD_CATEGORY_MAP) {
        const hit = rule.keywords.find((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(working));
        if (hit) {
          const cat = activeCategories.find(
            (c) => c.name.toLowerCase() === rule.categoryName.toLowerCase() && c.type === rule.type
          );
          if (cat) {
            categoryId = cat.id;
            type = rule.type;
            matchedTokens.push(`kategori:${cat.name}`);
            break;
          }
        }
      }
    }
  }

  // Explicit income keywords override
  if (!isTransfer && /\b(masuk|terima|dapat|pemasukan|income)\b/i.test(lower)) {
    type = 'income';
  }

  if (!walletId && activeWallets.length > 0) {
    walletId = activeWallets[0].id;
  }

  const cleanedNote = text
    .replace(/#[a-zA-Z0-9_-]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (amount > 0 && (categoryId || (isTransfer && toWalletId && walletId))) {
    confidence = 'high';
  } else if (amount > 0) {
    confidence = 'medium';
  }

  return {
    type,
    amount,
    adminFee,
    walletId,
    toWalletId,
    categoryId,
    note: cleanedNote,
    tags,
    confidence,
    matchedTokens,
  };
}
