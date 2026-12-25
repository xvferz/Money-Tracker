const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAY_NAMES_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function formatRupiah(amount: number, showSign = false): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (rounded < 0) {
    return `-Rp${formatted}`;
  }
  if (showSign && rounded > 0) {
    return `+Rp${formatted}`;
  }
  return `Rp${formatted}`;
}

export function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}${Math.round(abs)}`;
}

export function parseIntegerInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9-]/g, '');
  if (!cleaned || cleaned === '-') return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseUnsignedIntegerInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Formats numeric string input with Indonesian thousand separator dots as the user types.
 * Example: "2000" -> "2.000", "25000" -> "25.000", "1500000" -> "1.500.000".
 */
export function formatThousandInput(raw: string, allowNegative = false): string {
  const trimmed = raw.trim();
  const isNegative = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return isNegative ? '-' : '';
  const strippedLeadingZeros = digits.replace(/^0+(?=\d)/, '');
  const formatted = strippedLeadingZeros.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-${formatted}` : formatted;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDateTime(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function toDateOnly(isoOrDate: string | Date): string {
  if (isoOrDate instanceof Date) {
    return `${isoOrDate.getFullYear()}-${pad2(isoOrDate.getMonth() + 1)}-${pad2(
      isoOrDate.getDate()
    )}`;
  }
  return isoOrDate.slice(0, 10);
}

export function parseIsoDateTime(iso: string): Date {
  const normalized = iso.trim().replace(' ', 'T');
  const [datePart, timePart = '00:00:00'] = normalized.split('T');
  const [y, m, d] = datePart.split('-').map((v) => Number.parseInt(v, 10));
  const [hh, mm, ss] = timePart.split(':').map((v) => Number.parseInt(v, 10));
  return new Date(y || 2025, (m || 1) - 1, d || 1, hh || 0, mm || 0, ss || 0);
}

export function getMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function getMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map((v) => Number.parseInt(v, 10));
  const name = MONTH_NAMES_ID[(month || 1) - 1] || '';
  return `${name} ${year}`;
}

export function getShortMonthLabel(monthKey: string): string {
  const [, month] = monthKey.split('-').map((v) => Number.parseInt(v, 10));
  return MONTH_NAMES_ID[(month || 1) - 1] || monthKey;
}

/**
 * Returns ISO week key format: YYYY-Www (Monday start).
 */
export function getWeekKey(date: Date = new Date()): string {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNr = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const diff = target.getTime() - firstThursday.getTime();
  const week = 1 + Math.round(diff / (7 * 24 * 60 * 60 * 1000));
  return `${target.getFullYear()}-W${pad2(week)}`;
}

export function getWeekStartEnd(weekKey: string): { start: string; end: string } {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) {
    const now = new Date();
    const d = toDateOnly(now);
    return { start: d, end: d };
  }
  const year = Number.parseInt(match[1], 10);
  const week = Number.parseInt(match[2], 10);
  const jan4 = new Date(year, 0, 4);
  const dayNr = (jan4.getDay() + 6) % 7;
  const monday = new Date(year, 0, 4 - dayNr + (week - 1) * 7);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return {
    start: `${toDateOnly(monday)} 00:00:00`,
    end: `${toDateOnly(sunday)} 23:59:59`,
  };
}

export function getMonthStartEnd(monthKey: string): { start: string; end: string } {
  const [y, m] = monthKey.split('-').map((v) => Number.parseInt(v, 10));
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${pad2(m)}-01 00:00:00`,
    end: `${y}-${pad2(m)}-${pad2(lastDay)} 23:59:59`,
  };
}

export function getRemainingDaysInMonth(now: Date = new Date()): number {
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const remaining = lastDay - now.getDate() + 1; // inclusive of today
  return Math.max(1, remaining);
}

export function getRecentMonthKeys(count: number, now: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(getMonthKey(d));
  }
  return keys;
}

export function formatDateHeader(dateStr: string): string {
  const today = toDateOnly(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = toDateOnly(yesterdayDate);
  const onlyDate = dateStr.slice(0, 10);

  const d = parseIsoDateTime(`${onlyDate} 12:00:00`);
  const readable = `${DAY_NAMES_ID[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
  if (onlyDate === today) return `Hari ini, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]}`;
  if (onlyDate === yesterday) return `Kemarin, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]}`;
  return readable;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '-';
  const d = parseIsoDateTime(dateStr);
  return `${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export function addFrequency(
  isoDate: string,
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'
): string {
  const d = parseIsoDateTime(isoDate);
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'weekly') d.setDate(d.getDate() + 7);
  else if (frequency === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (frequency === 'yearly') d.setFullYear(d.getFullYear() + 1);
  return toIsoDateTime(d);
}

export function daysSince(isoDate: string | null | undefined, now: Date = new Date()): number | null {
  if (!isoDate) return null;
  const parsed = parseIsoDateTime(isoDate);
  const diffMs = now.getTime() - parsed.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

export function safeParseTags(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) return raw.filter((x) => typeof x === 'string' && x.trim().length > 0);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x) => typeof x === 'string' && x.trim().length > 0);
    }
    return [];
  } catch {
    return [];
  }
}
