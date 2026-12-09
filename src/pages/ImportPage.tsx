import { useMemo, useState, type ChangeEvent } from 'react';
import { CheckCircle2, FileSpreadsheet, ScanLine, Upload } from 'lucide-react';
import { ReceiptScannerModal } from '../components/transactions/ReceiptScannerModal';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { formatMoney } from '../lib/money';
import { commitImportBatch, makeId } from '../services/financeService';
import {
  autoDetectColumns,
  parseStatementFile,
  validateAndStageRows,
  type ColumnMapping,
  type StagedImportRow,
} from '../services/importService';
import type { Transaction } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function ImportPage() {
  const { user, isDemoMode } = useAuth();
  const { accounts, categories, transactions, importBatches, profile, refreshAll, setDemoState } =
    useFinance();
  const { showToast } = useToast();

  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({
    date: '',
    description: '',
    amount: '',
    debit: '',
    credit: '',
    category: '',
    merchant: '',
    account: '',
  });
  const [targetAccountId, setTargetAccountId] = useState(
    accounts.find((a) => !a.isArchived)?.id || ''
  );
  const [defaultCategoryId, setDefaultCategoryId] = useState(
    categories.find((c) => c.kind === 'expense')?.id || categories[0]?.id || ''
  );
  const [staged, setStaged] = useState<StagedImportRow[]>([]);
  const [step, setStep] = useState<'upload' | 'map' | 'preview' | 'done'>('upload');
  const [committing, setCommitting] = useState(false);
  const [summary, setSummary] = useState<{
    total: number;
    imported: number;
    skipped: number;
    invalid: number;
    duplicates: number;
  } | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [ocrPrefill, setOcrPrefill] = useState<{
    title: string;
    merchant: string;
    amount: string;
    transactionDate: string;
    receiptSummary: string;
  } | null>(null);

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseStatementFile(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        showToast('Empty file', 'error', 'No rows were found in the uploaded file.');
        return;
      }
      setFileName(file.name);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoDetectColumns(parsed.headers));
      setStep('map');
    } catch (err) {
      showToast('Parse error', 'error', err instanceof Error ? err.message : 'Unable to parse file.');
    }
  };

  const handleStage = () => {
    if (!mapping.date || (!mapping.amount && !mapping.debit && !mapping.credit)) {
      showToast(
        'Required columns missing',
        'error',
        'Map at least Date and either Amount or Debit/Credit columns.'
      );
      return;
    }
    const rows = validateAndStageRows(rawRows, mapping, currency, transactions);
    setStaged(rows);
    setStep('preview');
  };

  const counts = useMemo(() => {
    const total = staged.length;
    const selected = staged.filter((r) => r.selected && r.status !== 'invalid').length;
    const duplicates = staged.filter((r) => r.status === 'duplicate').length;
    const invalid = staged.filter((r) => r.status === 'invalid').length;
    return { total, selected, duplicates, invalid };
  }, [staged]);

  const handleConfirmImport = async () => {
    const accId = targetAccountId || activeAccounts[0]?.id;
    const catId = defaultCategoryId || categories[0]?.id;
    if (!accId || !catId) {
      showToast('Account & Category required', 'error', 'Create an account before importing.');
      return;
    }

    const toImport = staged.filter((r) => r.selected && r.status !== 'invalid');
    const batchId = makeId('imp');

    const newTransactions: Omit<Transaction, 'createdAt' | 'updatedAt'>[] = toImport.map((r) => {
      const matchedCat = r.categoryName
        ? categories.find((c) => c.name.toLowerCase() === r.categoryName.toLowerCase())?.id
        : undefined;
      const matchedAcc = r.accountName
        ? activeAccounts.find((a) => a.name.toLowerCase() === r.accountName.toLowerCase())?.id
        : undefined;

      return {
        id: makeId('tx'),
        uid: user?.uid || 'demo_sandbox_user',
        title: r.title,
        amountMinor: r.amountMinor,
        currency,
        type: r.type,
        categoryId: matchedCat || catId,
        accountId: matchedAcc || accId,
        transactionDate: r.transactionDate,
        paymentMethod: r.paymentMethod,
        merchant: r.merchant,
        description: `Imported from ${fileName}`,
        source: 'csv_import',
        importBatchId: batchId,
        isReviewed: true,
      };
    });

    const skippedCount = counts.total - toImport.length - counts.invalid;
    const batchSummary = {
      id: batchId,
      uid: user?.uid || 'demo_sandbox_user',
      fileName: fileName.slice(0, 120),
      totalRows: counts.total,
      importedRows: newTransactions.length,
      skippedRows: Math.max(0, skippedCount),
      duplicateRows: counts.duplicates,
      invalidRows: counts.invalid,
    };

    setCommitting(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          transactions: [...newTransactions, ...prev.transactions],
        }));
      } else if (user) {
        await commitImportBatch(user.uid, batchSummary, newTransactions);
        await refreshAll();
      }
      setSummary({
        total: counts.total,
        imported: newTransactions.length,
        skipped: Math.max(0, skippedCount),
        invalid: counts.invalid,
        duplicates: counts.duplicates,
      });
      setStep('done');
      showToast(`Imported ${newTransactions.length} transactions`, 'success');
    } catch (err) {
      showToast('Import failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Import Transactions &amp; Receipt OCR
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Parse CSV/Excel bank statements or scan paper receipts 100% locally in your browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#635BFF] to-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-[#635BFF]/20 hover:opacity-95 transition-opacity self-start sm:self-auto"
        >
          <ScanLine className="h-4 w-4" />
          Open Receipt OCR Scanner
        </button>
      </div>

      {/* Step Indicator */}
      <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold mb-6 pb-4 border-b border-slate-200/70 dark:border-white/10">
          {[
            { id: 'upload', label: '1. Upload CSV / Excel' },
            { id: 'map', label: '2. Map Columns' },
            { id: 'preview', label: '3. Validate & Deduplicate' },
            { id: 'done', label: '4. Import Summary' },
          ].map((s) => (
            <span
              key={s.id}
              className={
                step === s.id ? 'text-[#00D6B3]' : 'text-slate-400 dark:text-[#9AA9C8]/60'
              }
            >
              {s.label}
            </span>
          ))}
        </div>

        {step === 'upload' && (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-[#19A7FF]/15 text-[#19A7FF] flex items-center justify-center">
              <FileSpreadsheet className="h-7 w-7" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                Upload Bank Statement (.csv, .xlsx, .xls)
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#9AA9C8] mt-1 max-w-md mx-auto">
                Files are parsed inside your browser using PapaParse and SheetJS. Nothing is imported until you review and confirm.
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity">
              <Upload className="h-4 w-4" />
              <span>Select CSV or Excel File</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        )}

        {step === 'map' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] break-all">
                File: {fileName} ({rawRows.length} rows detected)
              </p>
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="text-xs text-[#19A7FF] hover:text-[#00D6B3] shrink-0"
              >
                Choose another file
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(
                [
                  { key: 'date', label: 'Date Column *' },
                  { key: 'description', label: 'Description / Title' },
                  { key: 'amount', label: 'Amount (Single Column)' },
                  { key: 'debit', label: 'Debit / Withdrawal' },
                  { key: 'credit', label: 'Credit / Deposit' },
                  { key: 'category', label: 'Category (Optional)' },
                  { key: 'merchant', label: 'Merchant (Optional)' },
                  { key: 'account', label: 'Account Name (Optional)' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    {field.label}
                  </label>
                  <select
                    value={mapping[field.key]}
                    onChange={(e) => setMapping((m) => ({ ...m, [field.key]: e.target.value }))}
                    className={fieldCls}
                  >
                    <option value="">-- Not mapped --</option>
                    {headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Fallback Destination Account
                </label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className={fieldCls}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Fallback Category
                </label>
                <select
                  value={defaultCategoryId}
                  onChange={(e) => setDefaultCategoryId(e.target.value)}
                  className={fieldCls}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={handleStage}
                className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95"
              >
                Validate &amp; Preview Rows
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-[#F5F7FF]">
                <span>Total: <strong>{counts.total}</strong></span>
                <span className="text-emerald-600 dark:text-[#00D6B3]">Selected: <strong>{counts.selected}</strong></span>
                <span className="text-amber-600 dark:text-[#FFB547]">Possible Duplicates: <strong>{counts.duplicates}</strong></span>
                <span className="text-rose-600 dark:text-[#FF5D83]">Invalid: <strong>{counts.invalid}</strong></span>
              </div>
              <button
                type="button"
                onClick={() => setStep('map')}
                className="text-xs text-[#19A7FF] hover:text-[#00D6B3]"
              >
                Adjust Mapping
              </button>
            </div>

            <div className="max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#0D1530] border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#9AA9C8] sticky top-0">
                  <tr>
                    <th className="p-3">Import</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Title</th>
                    <th className="p-3">Type</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                  {staged.map((row) => (
                    <tr key={row.rowIndex}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          disabled={row.status === 'invalid'}
                          checked={row.selected}
                          onChange={(e) =>
                            setStaged((prev) =>
                              prev.map((r) =>
                                r.rowIndex === row.rowIndex ? { ...r, selected: e.target.checked } : r
                              )
                            )
                          }
                          className="accent-[#00D6B3]"
                        />
                      </td>
                      <td className="p-3 font-mono text-slate-600 dark:text-[#9AA9C8]">{row.transactionDate}</td>
                      <td className="p-3 max-w-xs truncate text-slate-900 dark:text-[#F5F7FF]">{row.title}</td>
                      <td className="p-3 capitalize text-slate-600 dark:text-[#9AA9C8]">{row.type}</td>
                      <td className="p-3 text-right font-mono text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                        {formatMoney(row.amountMinor, currency, numFmt)}
                      </td>
                      <td className="p-3">
                        <span
                          className={
                            row.status === 'invalid'
                              ? 'text-rose-600 dark:text-[#FF5D83] font-semibold'
                              : row.status === 'duplicate'
                              ? 'text-amber-600 dark:text-[#FFB547] font-semibold'
                              : 'text-emerald-600 dark:text-[#00D6B3] font-semibold'
                          }
                        >
                          {row.status === 'valid' ? 'Ready' : row.errorReason}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={committing || counts.selected === 0}
                onClick={handleConfirmImport}
                className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
              >
                {committing ? 'Importing...' : `Confirm Import (${counts.selected} rows)`}
              </button>
            </div>
          </div>
        )}

        {step === 'done' && summary && (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="h-10 w-10 text-[#00D6B3] mx-auto" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-[#F5F7FF]">
              Import Complete
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 max-w-2xl mx-auto text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-3">
                <p className="text-slate-500 dark:text-[#9AA9C8]">Total Rows</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] mt-1">{summary.total}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-3">
                <p className="text-emerald-600 dark:text-[#00D6B3]">Imported</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] mt-1">{summary.imported}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-3">
                <p className="text-slate-500 dark:text-[#9AA9C8]">Skipped</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] mt-1">{summary.skipped}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-3">
                <p className="text-amber-600 dark:text-[#FFB547]">Duplicates</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] mt-1">{summary.duplicates}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-3">
                <p className="text-rose-600 dark:text-[#FF5D83]">Invalid</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] mt-1">{summary.invalid}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStep('upload');
                setStaged([]);
                setRawRows([]);
              }}
              className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95"
            >
              Import Another Statement
            </button>
          </div>
        )}
      </div>

      {importBatches.length > 0 && (
        <div className="gs-card rounded-2xl p-4 sm:p-5 min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-3">
            Recent Import Batches
          </h3>
          <div className="divide-y divide-slate-200/70 dark:divide-white/5 text-xs">
            {importBatches.map((b) => (
              <div key={b.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <span className="font-medium text-slate-900 dark:text-[#F5F7FF]">{b.fileName}</span>
                <span className="font-mono text-slate-500 dark:text-[#9AA9C8] tabular-nums">
                  Imported {b.importedRows}/{b.totalRows} · Duplicates: {b.duplicateRows} · Invalid: {b.invalidRows}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onUseResult={(res) => {
          setOcrPrefill(res);
          setTxModalOpen(true);
        }}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setOcrPrefill(null);
        }}
        prefillFromOcr={ocrPrefill}
      />
    </div>
  );
}
