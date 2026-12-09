import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import { buildCategoryBreakdown, computeSummary, evaluateBudget } from '../lib/calculations';
import { CURRENCIES } from '../lib/constants';
import { formatDateDisplay, formatMoney, fromMinorUnits, getDateRangeBounds } from '../lib/money';
import { buildExportRows, exportRowsToCsv, exportRowsToExcel } from '../services/exportService';

type ReportKind =
  | 'monthly'
  | 'annual'
  | 'income'
  | 'expense'
  | 'category'
  | 'budget'
  | 'account_statement';

export function ReportsPage() {
  const { accounts, categories, transactions, budgets, savingsGoals, profile } = useFinance();
  const [reportType, setReportType] = useState<ReportKind>('monthly');
  const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';
  const divisor = Math.pow(10, CURRENCIES[currency]?.decimals ?? 2);

  const bounds = useMemo(() => {
    if (reportType === 'annual') return getDateRangeBounds('this_year');
    return getDateRangeBounds('this_month');
  }, [reportType]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (t.transactionDate < bounds.startDate || t.transactionDate > bounds.endDate) return false;
      if (reportType === 'income') return t.type === 'income';
      if (reportType === 'expense') return t.type === 'expense';
      if (reportType === 'account_statement' && selectedAccountId) {
        return t.accountId === selectedAccountId || t.toAccountId === selectedAccountId;
      }
      return true;
    });
  }, [transactions, bounds, reportType, selectedAccountId]);

  const summary = useMemo(
    () =>
      computeSummary(
        accounts,
        transactions,
        savingsGoals,
        bounds.startDate,
        bounds.endDate,
        currency
      ),
    [accounts, transactions, savingsGoals, bounds, currency]
  );

  const categoryRows = useMemo(
    () =>
      buildCategoryBreakdown(
        transactions,
        categories,
        divisor,
        bounds.startDate,
        bounds.endDate,
        currency
      ),
    [transactions, categories, divisor, bounds, currency]
  );

  const budgetRows = useMemo(
    () => budgets.map((b) => evaluateBudget(b, transactions)),
    [budgets, transactions]
  );

  const handleExport = (format: 'csv' | 'xlsx') => {
    let rows: Record<string, string | number>[] = [];
    if (reportType === 'category') {
      rows = categoryRows.map((c) => ({
        Category: c.name,
        Amount: c.amount,
        SharePercent: `${c.percentage}%`,
        Currency: currency,
      }));
    } else if (reportType === 'budget') {
      rows = budgetRows.map((b) => ({
        Budget: b.budget.name,
        Period: b.budget.period,
        StartDate: b.budget.startDate,
        EndDate: b.budget.endDate,
        Limit: fromMinorUnits(b.budget.limitMinor, b.budget.currency),
        Spent: fromMinorUnits(b.spentMinor, b.budget.currency),
        Remaining: fromMinorUnits(b.remainingMinor, b.budget.currency),
        UsagePercent: `${b.percentUsed}%`,
        State: b.state,
      }));
    } else {
      rows = buildExportRows(filteredTx, accounts, categories);
    }

    const baseName = `groovysmart-${reportType}-report-${bounds.startDate}`;
    if (format === 'csv') exportRowsToCsv(rows, `${baseName}.csv`);
    else exportRowsToExcel(rows, reportType, `${baseName}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Financial Reports &amp; Export
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Generate statements and export to CSV, Excel (.xlsx), or browser print/PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <Download className="h-4 w-4 text-[#19A7FF]" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#00D6B3]" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="no-print flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'monthly', label: 'Monthly Report' },
            { id: 'annual', label: 'Annual Report' },
            { id: 'income', label: 'Income Report' },
            { id: 'expense', label: 'Expense Report' },
            { id: 'category', label: 'Category Report' },
            { id: 'budget', label: 'Budget Report' },
            { id: 'account_statement', label: 'Account Statement' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setReportType(item.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
              reportType === item.id
                ? 'bg-gradient-to-r from-[#19A7FF] to-[#635BFF] text-white shadow-sm'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1530] text-slate-700 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
            }`}
          >
            {item.label}
          </button>
        ))}

        {reportType === 'account_statement' && (
          <select
            value={selectedAccountId}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F7FF]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Printable Report Canvas */}
      <div className="gs-card rounded-2xl p-4 sm:p-6 space-y-6 print:bg-white print:text-slate-900 print:border-slate-300 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-4">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-[#F5F7FF] print:text-slate-900 capitalize">
              GroovySmart AI — {reportType.replace('_', ' ')} Report
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">
              Account Holder: {profile?.displayName || 'User'} · Period: {bounds.startDate} to {bounds.endDate}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs">
            <p className="text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">Net Worth</p>
            <p className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] print:text-slate-900 tabular-nums">
              {formatMoney(summary.netWorthMinor, currency, numFmt)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">Total Income</p>
            <p className="font-mono text-base font-bold text-emerald-600 dark:text-[#00D6B3] print:text-slate-900 tabular-nums mt-0.5">
              {formatMoney(summary.totalIncomeMinor, currency, numFmt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">Net Expenses</p>
            <p className="font-mono text-base font-bold text-rose-600 dark:text-[#FF5D83] print:text-slate-900 tabular-nums mt-0.5">
              {formatMoney(summary.netExpensesMinor, currency, numFmt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">Cash Flow</p>
            <p className="font-mono text-base font-bold text-[#19A7FF] print:text-slate-900 tabular-nums mt-0.5">
              {formatMoney(summary.cashFlowMinor, currency, numFmt)}
            </p>
          </div>
          <div>
            <p className="text-slate-500 dark:text-[#9AA9C8] print:text-slate-600">Savings Rate</p>
            <p className="font-mono text-base font-bold text-emerald-600 dark:text-[#00D6B3] print:text-slate-900 tabular-nums mt-0.5">
              {summary.savingsRatePercent}%
            </p>
          </div>
        </div>

        {reportType === 'category' ? (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#9AA9C8]">
              <tr>
                <th className="py-2.5">Category</th>
                <th className="py-2.5 text-right">Share</th>
                <th className="py-2.5 text-right">Total Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
              {categoryRows.map((c) => (
                <tr key={c.categoryId}>
                  <td className="py-2.5 font-medium text-slate-900 dark:text-[#F5F7FF] print:text-slate-900">{c.name}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">{c.percentage}%</td>
                  <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                    {formatMoney(c.amountMinor, currency, numFmt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : reportType === 'budget' ? (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#9AA9C8]">
              <tr>
                <th className="py-2.5">Budget</th>
                <th className="py-2.5">Period</th>
                <th className="py-2.5 text-right">Spent</th>
                <th className="py-2.5 text-right">Limit</th>
                <th className="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
              {budgetRows.map((b) => (
                <tr key={b.budget.id}>
                  <td className="py-2.5 font-medium text-slate-900 dark:text-[#F5F7FF] print:text-slate-900">{b.budget.name}</td>
                  <td className="py-2.5 capitalize">{b.budget.period}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatMoney(b.spentMinor, b.budget.currency, numFmt)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums">
                    {formatMoney(b.budget.limitMinor, b.budget.currency, numFmt)}
                  </td>
                  <td className="py-2.5 text-right capitalize font-semibold">
                    {b.state} ({b.percentUsed}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#9AA9C8]">
                <tr>
                  <th className="py-2.5">Date</th>
                  <th className="py-2.5">Title</th>
                  <th className="py-2.5">Type</th>
                  <th className="py-2.5">Method</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 dark:text-[#9AA9C8]">
                      No transactions in this report period.
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 font-mono text-slate-600 dark:text-[#9AA9C8] print:text-slate-700">
                        {formatDateDisplay(t.transactionDate, dateFmt)}
                      </td>
                      <td className="py-2 font-medium text-slate-900 dark:text-[#F5F7FF] print:text-slate-900">
                        {t.title}
                      </td>
                      <td className="py-2 capitalize text-slate-600 dark:text-[#9AA9C8] print:text-slate-700">
                        {t.type.replace('_', ' ')}
                      </td>
                      <td className="py-2 capitalize text-slate-600 dark:text-[#9AA9C8] print:text-slate-700">
                        {t.paymentMethod.replace('_', ' ')}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] print:text-slate-900 tabular-nums">
                        {formatMoney(t.amountMinor, t.currency, numFmt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
