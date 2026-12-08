import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { toMinorUnits } from '../lib/money';
import type { CurrencyCode, PaymentMethod, Transaction, TransactionType } from '../types/finance';

export interface ParsedFileResult {
  headers: string[];
  rows: Record<string, string>[];
}

export interface ColumnMapping {
  date: string;
  description: string;
  amount: string;
  debit: string;
  credit: string;
  category: string;
  merchant: string;
  account: string;
}

export interface StagedImportRow {
  rowIndex: number;
  title: string;
  transactionDate: string;
  amountMinor: number;
  type: TransactionType;
  merchant: string;
  categoryName: string;
  accountName: string;
  paymentMethod: PaymentMethod;
  status: 'valid' | 'duplicate' | 'invalid';
  errorReason?: string;
  selected: boolean;
}

export function normalizeImportDate(raw: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;

  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)) return s;

  // Excel serial number
  if (/^[0-9]{5}$/.test(s)) {
    const serial = Number(s);
    const utcDays = Math.floor(serial - 25569);
    const dt = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^([0-9]{1,2})[-/]([0-9]{1,2})[-/]([0-9]{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    if (d >= 1 && d <= 12 && m >= 1 && m <= 31) {
      return `${y}-${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

export async function parseStatementFile(file: File): Promise<ParsedFileResult> {
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'csv' || ext === 'txt') {
    return new Promise((resolve, reject) => {
      Papa.parse<Record<string, unknown>>(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const headers = results.meta.fields || [];
          const rows = results.data.map((r) => {
            const out: Record<string, string> = {};
            for (const h of headers) {
              out[h] = r[h] !== undefined && r[h] !== null ? String(r[h]).trim() : '';
            }
            return out;
          });
          resolve({ headers, rows });
        },
        error: (err) => reject(err),
      });
    });
  }

  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return { headers: [], rows: [] };
    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
    const rows = rawRows.map((r) => {
      const out: Record<string, string> = {};
      for (const h of headers) {
        out[h] = r[h] !== undefined && r[h] !== null ? String(r[h]).trim() : '';
      }
      return out;
    });
    return { headers, rows };
  }

  throw new Error('Unsupported file format. Please upload a .csv, .xlsx, or .xls file.');
}

export function autoDetectColumns(headers: string[]): ColumnMapping {
  const find = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((p) => p.test(h.toLowerCase()))) || '';

  return {
    date: find([/^date$/, /transaction.?date/, /posting.?date/, /date/]),
    description: find([/description/, /narration/, /particulars/, /title/, /memo/, /details/]),
    amount: find([/^amount$/, /amt/, /value/]),
    debit: find([/debit/, /withdrawal/, /dr\b/]),
    credit: find([/credit/, /deposit/, /cr\b/]),
    category: find([/category/, /group/, /tag/]),
    merchant: find([/merchant/, /payee/, /vendor/]),
    account: find([/account/, /bank/]),
  };
}

export function validateAndStageRows(
  rawRows: Record<string, string>[],
  mapping: ColumnMapping,
  currency: CurrencyCode,
  existingTransactions: Transaction[]
): StagedImportRow[] {
  const existingKeys = new Set(
    existingTransactions.map(
      (t) => `${t.transactionDate}|${t.amountMinor}|${t.title.trim().toLowerCase()}`
    )
  );
  const seenInBatch = new Set<string>();

  return rawRows.map((raw, idx) => {
    const rawDate = mapping.date ? raw[mapping.date] || '' : '';
    const isoDate = normalizeImportDate(rawDate);

    const title =
      (mapping.description ? raw[mapping.description] : '') ||
      (mapping.merchant ? raw[mapping.merchant] : '') ||
      'Imported Transaction';
    const merchant = mapping.merchant ? raw[mapping.merchant] || '' : '';
    const categoryName = mapping.category ? raw[mapping.category] || '' : '';
    const accountName = mapping.account ? raw[mapping.account] || '' : '';

    let signedMinor = 0;
    let txType: TransactionType = 'expense';

    if (mapping.debit || mapping.credit) {
      const dr = mapping.debit ? toMinorUnits(raw[mapping.debit] || '0', currency) : 0;
      const cr = mapping.credit ? toMinorUnits(raw[mapping.credit] || '0', currency) : 0;
      if (cr > 0 && dr === 0) {
        signedMinor = cr;
        txType = 'income';
      } else if (dr > 0) {
        signedMinor = Math.abs(dr);
        txType = 'expense';
      }
    }

    if (signedMinor === 0 && mapping.amount) {
      const rawAmt = raw[mapping.amount] || '';
      const parsed = Number(rawAmt.replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(parsed) && parsed !== 0) {
        if (parsed < 0) {
          signedMinor = toMinorUnits(Math.abs(parsed), currency);
          txType = 'expense';
        } else {
          // Positive amount: check if credit/income keyword in description or default expense if ambiguous
          const lower = title.toLowerCase();
          if (lower.includes('salary') || lower.includes('credit') || lower.includes('refund') || lower.includes('deposit')) {
            txType = lower.includes('refund') ? 'refund' : 'income';
          } else {
            txType = 'expense';
          }
          signedMinor = toMinorUnits(parsed, currency);
        }
      }
    }

    if (!isoDate) {
      return {
        rowIndex: idx + 1,
        title: title.slice(0, 120),
        transactionDate: rawDate,
        amountMinor: signedMinor,
        type: txType,
        merchant: merchant.slice(0, 80),
        categoryName,
        accountName,
        paymentMethod: 'bank_transfer',
        status: 'invalid',
        errorReason: 'Invalid or missing date',
        selected: false,
      };
    }

    if (signedMinor <= 0) {
      return {
        rowIndex: idx + 1,
        title: title.slice(0, 120),
        transactionDate: isoDate,
        amountMinor: 0,
        type: txType,
        merchant: merchant.slice(0, 80),
        categoryName,
        accountName,
        paymentMethod: 'bank_transfer',
        status: 'invalid',
        errorReason: 'Amount must be non-zero',
        selected: false,
      };
    }

    const dedupeKey = `${isoDate}|${signedMinor}|${title.trim().toLowerCase()}`;
    const isDup = existingKeys.has(dedupeKey) || seenInBatch.has(dedupeKey);
    seenInBatch.add(dedupeKey);

    return {
      rowIndex: idx + 1,
      title: title.slice(0, 120),
      transactionDate: isoDate,
      amountMinor: signedMinor,
      type: txType,
      merchant: merchant.slice(0, 80),
      categoryName,
      accountName,
      paymentMethod: 'bank_transfer',
      status: isDup ? 'duplicate' : 'valid',
      errorReason: isDup ? 'Possible duplicate of existing transaction' : undefined,
      selected: !isDup,
    };
  });
}
