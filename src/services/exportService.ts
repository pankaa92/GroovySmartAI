import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { fromMinorUnits } from '../lib/money';
import type { Account, Category, Transaction } from '../types/finance';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildExportRows(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): Record<string, string | number>[] {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  return transactions.map((t) => ({
    Date: t.transactionDate,
    Title: t.title,
    Type: t.type,
    Category: catMap.get(t.categoryId) ?? t.categoryId,
    Account: accMap.get(t.accountId) ?? t.accountId,
    ToAccount: t.toAccountId ? accMap.get(t.toAccountId) ?? t.toAccountId : '',
    Amount: fromMinorUnits(t.amountMinor, t.currency),
    Currency: t.currency,
    PaymentMethod: t.paymentMethod,
    Merchant: t.merchant,
    Description: t.description,
    Source: t.source,
  }));
}

export function exportRowsToCsv(rows: Record<string, string | number>[], filename: string): void {
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

export function exportRowsToExcel(
  rows: Record<string, string | number>[],
  sheetName: string,
  filename: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const out = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportJsonBackup(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.json') ? filename : `${filename}.json`);
}
