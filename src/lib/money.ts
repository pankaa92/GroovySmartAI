import { CURRENCIES } from './constants';
import type { CurrencyCode, DateFormatPreference, DateRangePreset, NumberFormatPreference } from '../types/finance';

export function toMinorUnits(amount: number | string, currency: CurrencyCode = 'INR'): number {
  const parsed = typeof amount === 'number' ? amount : Number(String(amount).replace(/[^0-9.-]/g, ''));
  if (!Number.isFinite(parsed)) return 0;
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round(parsed * factor);
}

export function fromMinorUnits(minor: number, currency: CurrencyCode = 'INR'): number {
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return minor / factor;
}

export function formatMoney(
  minor: number,
  currency: CurrencyCode = 'INR',
  numberFormat: NumberFormatPreference = 'en-IN',
  compact = false
): string {
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const value = fromMinorUnits(minor, currency);
  try {
    return new Intl.NumberFormat(numberFormat, {
      style: 'currency',
      currency,
      minimumFractionDigits: compact ? 0 : decimals,
      maximumFractionDigits: compact ? 1 : decimals,
      notation: compact ? 'compact' : 'standard',
    }).format(value);
  } catch {
    const symbol = CURRENCIES[currency]?.symbol ?? currency;
    return `${symbol}${value.toFixed(decimals)}`;
  }
}

export function todayIsoDate(): string {
  const now = new Date();
  return toIsoDate(now);
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateDisplay(iso: string, format: DateFormatPreference = 'DD/MM/YYYY'): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (format === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  return `${d}/${m}/${y}`;
}

export function getDateRangeBounds(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string,
  referenceDate = new Date()
): { startDate: string; endDate: string; label: string } {
  const ref = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const y = ref.getFullYear();
  const m = ref.getMonth();

  switch (preset) {
    case 'this_week': {
      const day = ref.getDay();
      const diffToMonday = day === 0 ? -6 : 1 - day;
      const start = new Date(ref);
      start.setDate(ref.getDate() + diffToMonday);
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(ref),
        label: 'This week',
      };
    }
    case 'this_month': {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: 'This month',
      };
    }
    case 'last_month': {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: 'Last month',
      };
    }
    case 'last_3_months': {
      const start = new Date(y, m - 2, 1);
      const end = new Date(y, m + 1, 0);
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: 'Last 3 months',
      };
    }
    case 'this_year': {
      const start = new Date(y, 0, 1);
      const end = new Date(y, 11, 31);
      return {
        startDate: toIsoDate(start),
        endDate: toIsoDate(end),
        label: 'This year',
      };
    }
    case 'custom': {
      const s = customStart || toIsoDate(new Date(y, m, 1));
      const e = customEnd || toIsoDate(ref);
      return {
        startDate: s <= e ? s : e,
        endDate: s <= e ? e : s,
        label: `${s} to ${e}`,
      };
    }
  }
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

export function advanceRecurringDueDate(
  dueDate: string,
  frequency: 'weekly' | 'monthly' | 'quarterly' | 'yearly'
): string {
  const [y, m, d] = dueDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  if (frequency === 'weekly') dt.setDate(dt.getDate() + 7);
  else if (frequency === 'monthly') dt.setMonth(dt.getMonth() + 1);
  else if (frequency === 'quarterly') dt.setMonth(dt.getMonth() + 3);
  else dt.setFullYear(dt.getFullYear() + 1);
  return toIsoDate(dt);
}
