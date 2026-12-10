import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/shared/EmptyState';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { useFinance } from '../contexts/FinanceContext';
import {
  buildCategoryBreakdown,
  computeSummary,
  evaluateBudget,
} from '../lib/calculations';
import { CURRENCIES } from '../lib/constants';
import { formatDateDisplay, formatMoney, todayIsoDate } from '../lib/money';
import type { Transaction } from '../types/finance';

const DONUT_PALETTE = ['#FFB547', '#19A7FF', '#00D6B3', '#635BFF', '#FF5D83', '#64748B'];

function shiftYearMonth(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + delta, 1);
  const yy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

function getMonthDetails(ym: string) {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  const ddLast = String(lastDay).padStart(2, '0');
  const dateObj = new Date(y, m - 1, 1);

  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${ddLast}`,
    daysInMonth: lastDay,
    label: dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    shortLabel: dateObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
  };
}

function formatDeltaBadge(current: number, previous: number, prevShortLabel: string): {
  text: string;
  direction: 'up' | 'down' | 'flat';
} {
  if (previous === 0 && current === 0) {
    return { text: `No change vs ${prevShortLabel}`, direction: 'flat' };
  }
  if (previous === 0) {
    return { text: `New activity vs ${prevShortLabel}`, direction: 'up' };
  }
  const pct = Math.round(((current - previous) / Math.abs(previous)) * 100);
  if (pct === 0) {
    return { text: `0% vs ${prevShortLabel}`, direction: 'flat' };
  }
  return {
    text: `${pct > 0 ? '+' : ''}${pct}% vs ${prevShortLabel}`,
    direction: pct > 0 ? 'up' : 'down',
  };
}

function WaveSparkline({ id, color, points }: { id: string; color: string; points: string }) {
  return (
    <svg viewBox="0 0 180 34" className="w-full h-8 overflow-visible" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={`${points} L 180 34 L 0 34 Z`} fill={`url(#${id})`} />
      <path d={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

function MonthlyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0D1530]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      {label && <p className="font-semibold text-slate-900 dark:text-[#F5F7FF] mb-1">{label}</p>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 text-slate-600 dark:text-[#9AA9C8]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color || '#19A7FF' }} />
            {entry.name}
          </span>
          <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MonthlyDashboardPage() {
  const {
    loading,
    profile,
    accounts,
    categories,
    transactions,
    budgets,
    savingsGoals,
    recurringPayments,
  } = useFinance();

  const [searchParams, setSearchParams] = useSearchParams();
  const currentMonth = useMemo(() => todayIsoDate().slice(0, 7), []);
  const urlMonth = searchParams.get('month');
  const selectedMonth = urlMonth && /^\d{4}-\d{2}$/.test(urlMonth) ? urlMonth : currentMonth;
  const setSelectedMonth = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === 'function' ? next(selectedMonth) : next;
    setSearchParams({ month: resolved }, { replace: true });
  };
  const [txFilter, setTxFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const currency = profile?.currency || accounts[0]?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';
  const divisor = Math.pow(10, CURRENCIES[currency]?.decimals ?? 2);

  const monthDetails = useMemo(() => getMonthDetails(selectedMonth), [selectedMonth]);
  const prevMonth = useMemo(() => shiftYearMonth(selectedMonth, -1), [selectedMonth]);
  const prevDetails = useMemo(() => getMonthDetails(prevMonth), [prevMonth]);

  const summary = useMemo(
    () =>
      computeSummary(
        accounts,
        transactions,
        savingsGoals,
        monthDetails.startDate,
        monthDetails.endDate,
        currency
      ),
    [accounts, transactions, savingsGoals, monthDetails, currency]
  );

  const prevSummary = useMemo(
    () =>
      computeSummary(
        accounts,
        transactions,
        savingsGoals,
        prevDetails.startDate,
        prevDetails.endDate,
        currency
      ),
    [accounts, transactions, savingsGoals, prevDetails, currency]
  );

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.currency === currency &&
            t.transactionDate >= monthDetails.startDate &&
            t.transactionDate <= monthDetails.endDate
        )
        .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate)),
    [transactions, currency, monthDetails]
  );

  const filteredMonthTransactions = useMemo(() => {
    if (txFilter === 'all') return monthTransactions;
    if (txFilter === 'income') {
      return monthTransactions.filter((t) => t.type === 'income' || t.type === 'refund');
    }
    return monthTransactions.filter((t) => t.type === 'expense');
  }, [monthTransactions, txFilter]);

  const dailySeries = useMemo(() => {
    const days = Array.from({ length: monthDetails.daysInMonth }, (_, idx) => {
      const dayNum = idx + 1;
      const dayIso = `${selectedMonth}-${String(dayNum).padStart(2, '0')}`;
      return {
        date: dayIso,
        label: String(dayNum),
        incomeMinor: 0,
        expenseMinor: 0,
        refundMinor: 0,
      };
    });

    const byDate = new Map(days.map((d) => [d.date, d]));
    for (const tx of monthTransactions) {
      const bucket = byDate.get(tx.transactionDate);
      if (!bucket) continue;
      if (tx.type === 'income') bucket.incomeMinor += tx.amountMinor;
      else if (tx.type === 'expense') bucket.expenseMinor += tx.amountMinor;
      else if (tx.type === 'refund') bucket.refundMinor += tx.amountMinor;
    }

    return days.map((d) => {
      const netExpenseMinor = Math.max(0, d.expenseMinor - d.refundMinor);
      return {
        label: d.label,
        dateLabel: `${monthDetails.shortLabel.split(' ')[0]} ${d.label}`,
        income: Math.round((d.incomeMinor / divisor) * 100) / 100,
        expenses: Math.round((netExpenseMinor / divisor) * 100) / 100,
      };
    });
  }, [monthDetails, selectedMonth, monthTransactions, divisor]);

  const categoryBreakdown = useMemo(
    () =>
      buildCategoryBreakdown(
        transactions,
        categories,
        divisor,
        monthDetails.startDate,
        monthDetails.endDate,
        currency
      ),
    [transactions, categories, divisor, monthDetails, currency]
  );

  const monthBudgets = useMemo(
    () =>
      budgets
        .filter((b) => b.startDate <= monthDetails.endDate && b.endDate >= monthDetails.startDate)
        .map((b) => evaluateBudget(b, transactions)),
    [budgets, transactions, monthDetails]
  );

  const monthBills = useMemo(
    () =>
      recurringPayments
        .filter((r) => r.dueDate >= monthDetails.startDate && r.dueDate <= monthDetails.endDate)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [recurringPayments, monthDetails]
  );

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const activeAccountsCount = useMemo(() => accounts.filter((a) => !a.isArchived).length, [accounts]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 rounded-2xl bg-slate-200 dark:bg-[#151D3D]/70" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-slate-200 dark:bg-[#151D3D]/70" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-slate-200 dark:bg-[#151D3D]/70" />
      </div>
    );
  }

  const incomeDelta = formatDeltaBadge(summary.totalIncomeMinor, prevSummary.totalIncomeMinor, prevDetails.shortLabel);
  const expenseDelta = formatDeltaBadge(summary.netExpensesMinor, prevSummary.netExpensesMinor, prevDetails.shortLabel);
  const savingsDelta = formatDeltaBadge(summary.netSavingsMinor, prevSummary.netSavingsMinor, prevDetails.shortLabel);

  const kpiCards = [
    {
      id: 'income',
      label: 'Total Income',
      value: formatMoney(summary.totalIncomeMinor, currency, numFmt),
      sub: incomeDelta.text,
      accent: '#00D6B3',
      cardSurface:
        'bg-gradient-to-br from-emerald-50 via-white to-teal-100/70 dark:from-[#0A303E]/95 dark:via-[#151D3D]/95 dark:to-[#0A2433]/95 border-emerald-200/80 dark:border-[#00D6B3]/25',
      iconTile: 'bg-[#00D6B3]/15 text-[#00D6B3] ring-1 ring-[#00D6B3]/30',
      subTone: 'text-emerald-700 dark:text-[#00D6B3]',
      icon: ArrowDownLeft,
      wave: 'M 0 26 Q 35 18, 70 22 T 130 14 T 180 7',
    },
    {
      id: 'balance',
      label: 'Total Balance',
      value: formatMoney(summary.totalBalanceMinor, currency, numFmt),
      sub: `${activeAccountsCount} active accounts · Net ${formatMoney(summary.cashFlowMinor, currency, numFmt)}`,
      accent: '#19A7FF',
      cardSurface:
        'bg-gradient-to-br from-sky-50 via-white to-sky-100/70 dark:from-[#0E2754]/95 dark:via-[#151D3D]/95 dark:to-[#0C1838]/95 border-sky-200/80 dark:border-[#19A7FF]/25',
      iconTile: 'bg-[#19A7FF]/15 text-[#19A7FF] ring-1 ring-[#19A7FF]/30',
      subTone: 'text-sky-700 dark:text-[#19A7FF]',
      icon: Wallet,
      wave: 'M 0 28 Q 30 22, 60 25 T 115 16 T 180 6',
    },
    {
      id: 'expenses',
      label: 'Total Expenses',
      value: formatMoney(summary.netExpensesMinor, currency, numFmt),
      sub: expenseDelta.text,
      accent: '#FF5D83',
      cardSurface:
        'bg-gradient-to-br from-rose-50 via-white to-rose-100/70 dark:from-[#381739]/95 dark:via-[#151D3D]/95 dark:to-[#241335]/95 border-rose-200/80 dark:border-[#FF5D83]/25',
      iconTile: 'bg-[#FF5D83]/15 text-[#FF5D83] ring-1 ring-[#FF5D83]/30',
      subTone: 'text-rose-700 dark:text-[#FF8FA8]',
      icon: ArrowUpRight,
      wave: 'M 0 29 Q 40 26, 80 18 T 135 21 T 180 9',
    },
    {
      id: 'savings',
      label: 'Total Savings',
      value: formatMoney(summary.netSavingsMinor, currency, numFmt),
      sub: `${summary.savingsRatePercent}% rate · ${savingsDelta.text}`,
      accent: '#635BFF',
      cardSurface:
        'bg-gradient-to-br from-indigo-50 via-white to-violet-100/70 dark:from-[#211B54]/95 dark:via-[#151D3D]/95 dark:to-[#181542]/95 border-indigo-200/80 dark:border-[#635BFF]/30',
      iconTile: 'bg-[#635BFF]/15 text-[#635BFF] dark:text-[#A78BFA] ring-1 ring-[#635BFF]/30',
      subTone: 'text-indigo-700 dark:text-[#00D6B3]',
      icon: PiggyBank,
      wave: 'M 0 29 Q 35 21, 75 24 T 130 15 T 180 5',
    },
  ];

  const comparisonRows = [
    {
      label: 'Total Income',
      current: summary.totalIncomeMinor,
      previous: prevSummary.totalIncomeMinor,
      favorableUp: true,
    },
    {
      label: 'Net Expenses',
      current: summary.netExpensesMinor,
      previous: prevSummary.netExpensesMinor,
      favorableUp: false,
    },
    {
      label: 'Net Savings',
      current: summary.netSavingsMinor,
      previous: prevSummary.netSavingsMinor,
      favorableUp: true,
    },
    {
      label: 'Investments Contributed',
      current: summary.investmentsMinor,
      previous: prevSummary.investmentsMinor,
      favorableUp: true,
    },
    {
      label: 'Loan Repayments',
      current: summary.loanRepaymentMinor,
      previous: prevSummary.loanRepaymentMinor,
      favorableUp: false,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-[#9AA9C8]">
            <CalendarDays className="h-3.5 w-3.5 text-[#19A7FF]" />
            <span>Monthly Snapshot</span>
            <span aria-hidden>·</span>
            <span>Compared against {prevDetails.shortLabel}</span>
          </div>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
            {monthDetails.label}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="inline-flex items-center justify-between sm:justify-start rounded-xl border border-slate-200 dark:border-white/10 bg-white/85 dark:bg-[#0D1530]/90 p-1 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftYearMonth(m, -1))}
              aria-label="Previous month"
              className="rounded-lg p-2.5 text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              aria-label="Select month"
              className="bg-transparent px-2 sm:px-3 py-1.5 text-sm sm:text-xs font-semibold text-slate-900 dark:text-[#F5F7FF] focus:outline-none tabular-nums min-w-0 flex-1 sm:flex-initial sm:min-w-[160px] text-center"
            />
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftYearMonth(m, 1))}
              aria-label="Next month"
              className="rounded-lg p-2.5 text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF] hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {selectedMonth !== currentMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonth)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151D3D]/80 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] hover:border-[#19A7FF]/40 transition-colors whitespace-nowrap shrink-0"
            >
              This Month
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Cashflow
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className={`min-w-0 rounded-2xl border p-4 sm:p-5 gs-card-hover relative overflow-hidden ${card.cardSurface}`}
            >
              <div className="flex items-start gap-3.5">
                <div className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconTile}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-600 dark:text-[#9AA9C8]">{card.label}</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums truncate">
                    {card.value}
                  </p>
                  <p className={`mt-1 text-[11px] font-medium truncate ${card.subTone}`}>{card.sub}</p>
                </div>
              </div>
              <div className="mt-3 -mx-1">
                <WaveSparkline id={`monthly-wave-${card.id}`} color={card.accent} points={card.wave} />
              </div>
            </div>
          );
        })}
      </div>

      {monthTransactions.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title={`No cashflow recorded in ${monthDetails.label}`}
          description="Select another month above or add income and expenses to populate daily activity and category charts for this month."
          actionLabel="+ Add Cashflow"
          onAction={() => {
            setEditingTx(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 min-w-0 gs-card rounded-2xl p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-[#19A7FF]/15 text-[#19A7FF] flex items-center justify-center">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                      Daily Income vs Expenses
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                      Day-by-day activity across {monthDetails.label}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-[#9AA9C8]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#00D6B3]" />
                    Income
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#635BFF]" />
                    Expenses
                  </span>
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySeries} barGap={2}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#9AA9C8' }}
                      axisLine={false}
                      tickLine={false}
                      interval={2}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#9AA9C8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<MonthlyTooltip />}
                      labelFormatter={(_label, payload) => payload?.[0]?.payload?.dateLabel || ''}
                      cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                    />
                    <Bar dataKey="income" name="Income" fill="#00D6B3" radius={[4, 4, 0, 0]} maxBarSize={14} />
                    <Bar dataKey="expenses" name="Net Expenses" fill="#635BFF" radius={[4, 4, 0, 0]} maxBarSize={14} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 min-w-0 gs-card rounded-2xl p-4 sm:p-6">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="h-9 w-9 rounded-xl bg-[#635BFF]/15 text-[#635BFF] dark:text-[#A78BFA] flex items-center justify-center">
                  <Landmark className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                    Category Breakdown
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">{monthDetails.label}</p>
                </div>
              </div>

              {categoryBreakdown.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-[#9AA9C8]">
                  No expenses recorded in {monthDetails.shortLabel}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="relative h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryBreakdown.slice(0, 6)}
                          dataKey="amount"
                          nameKey="name"
                          innerRadius={58}
                          outerRadius={84}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {categoryBreakdown.slice(0, 6).map((item, idx) => (
                            <Cell
                              key={item.categoryId}
                              fill={DONUT_PALETTE[idx % DONUT_PALETTE.length] || item.color}
                            />
                          ))}
                        </Pie>
                        <Tooltip content={<MonthlyTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                      <span className="font-mono text-base font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums leading-tight">
                        {formatMoney(summary.netExpensesMinor, currency, numFmt)}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#9AA9C8] mt-0.5">
                        Total Spent
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs">
                    {categoryBreakdown.slice(0, 5).map((item, idx) => (
                      <div key={item.categoryId} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: DONUT_PALETTE[idx % DONUT_PALETTE.length] || item.color }}
                          />
                          <span className="truncate text-slate-700 dark:text-[#F5F7FF]">{item.name}</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums shrink-0">
                          {item.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                  Month-over-Month
                </h2>
                <span className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                  vs {prevDetails.shortLabel}
                </span>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-white/5 text-xs">
                {comparisonRows.map((row) => {
                  const diff = row.current - row.previous;
                  const isGood = row.favorableUp ? diff >= 0 : diff <= 0;
                  return (
                    <div key={row.label} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 dark:text-[#F5F7FF]">{row.label}</p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-[#9AA9C8] tabular-nums">
                          Prev: {formatMoney(row.previous, currency, numFmt)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                          {formatMoney(row.current, currency, numFmt)}
                        </p>
                        <p
                          className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums ${
                            diff === 0
                              ? 'text-slate-500 dark:text-[#9AA9C8]'
                              : isGood
                                ? 'text-emerald-600 dark:text-[#00D6B3]'
                                : 'text-rose-600 dark:text-[#FF5D83]'
                          }`}
                        >
                          {diff > 0 ? (
                            <TrendingUp className="h-3 w-3" />
                          ) : diff < 0 ? (
                            <TrendingDown className="h-3 w-3" />
                          ) : null}
                          {diff > 0 ? '+' : ''}
                          {formatMoney(diff, currency, numFmt)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                  <PiggyBank className="h-4 w-4 text-[#19A7FF]" />
                  Monthly Budgets
                </span>
                <Link
                  to="/app/budgets"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3]"
                >
                  Manage <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {monthBudgets.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-8 text-center">
                  No budgets active during {monthDetails.shortLabel}.
                </p>
              ) : (
                <div className="space-y-4">
                  {monthBudgets.slice(0, 4).map((b) => (
                    <div key={b.budget.id}>
                      <div className="flex justify-between text-xs mb-1.5 gap-2">
                        <span className="font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                          {b.budget.name}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums shrink-0 ${
                            b.state === 'exceeded'
                              ? 'text-rose-600 dark:text-[#FF5D83]'
                              : b.state === 'warning'
                                ? 'text-amber-600 dark:text-[#FFB547]'
                                : 'text-emerald-600 dark:text-[#00D6B3]'
                          }`}
                        >
                          {b.state.toUpperCase()} · {b.percentUsed}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200/80 dark:bg-[#080D24] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            b.state === 'exceeded'
                              ? 'bg-[#FF5D83]'
                              : b.state === 'warning'
                                ? 'bg-[#FFB547]'
                                : 'bg-gradient-to-r from-[#19A7FF] to-[#00D6B3]'
                          }`}
                          style={{ width: `${Math.min(100, b.percentUsed)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-[#9AA9C8] tabular-nums">
                        {formatMoney(b.spentMinor, b.budget.currency, numFmt)} / {formatMoney(b.budget.limitMinor, b.budget.currency, numFmt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-4">
                <span className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                  <CalendarClock className="h-4 w-4 text-[#00D6B3]" />
                  Bills in {monthDetails.shortLabel}
                </span>
                <Link
                  to="/app/bills"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3]"
                >
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {monthBills.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-8 text-center">
                  No recurring bills scheduled in {monthDetails.shortLabel}.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/5 text-xs">
                  {monthBills.slice(0, 5).map((bill) => (
                    <div key={bill.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                          {bill.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#9AA9C8]">
                          {bill.status === 'paid' ? 'Paid' : bill.status === 'overdue' ? 'Overdue' : 'Due'} ·{' '}
                          {formatDateDisplay(bill.dueDate, dateFmt)}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums shrink-0">
                        {formatMoney(bill.amountMinor, bill.currency, numFmt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                  {monthDetails.label} Ledger
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                  {filteredMonthTransactions.length} entries · Click any row to edit
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] p-1">
                {(['all', 'income', 'expense'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTxFilter(tab)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                      txFilter === tab
                        ? 'bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] text-[#080D24]'
                        : 'text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredMonthTransactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-[#9AA9C8]">
                No {txFilter} entries in {monthDetails.shortLabel}.
              </p>
            ) : (
              <>
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-slate-200/70 dark:divide-white/5">
                  {filteredMonthTransactions.map((tx) => {
                    const cat = catMap.get(tx.categoryId);
                    const acc = accMap.get(tx.accountId);
                    const isPlus = tx.type === 'income' || tx.type === 'refund';
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => {
                          setEditingTx(tx);
                          setModalOpen(true);
                        }}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                            {tx.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#9AA9C8] truncate">
                            {formatDateDisplay(tx.transactionDate, dateFmt)} · {cat?.name || tx.type} · {acc?.name || 'Account'}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                            tx.type === 'transfer'
                              ? 'text-slate-600 dark:text-[#9AA9C8]'
                              : isPlus
                                ? 'text-emerald-600 dark:text-[#00D6B3]'
                                : 'text-rose-600 dark:text-[#FF5D83]'
                          }`}
                        >
                          {tx.type === 'transfer' ? '⇄ ' : isPlus ? '+' : '-'}
                          {formatMoney(tx.amountMinor, tx.currency, numFmt)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Table — preserved unchanged */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#9AA9C8]">
                      <tr>
                        <th className="py-2.5 pr-4 font-semibold">Date</th>
                        <th className="py-2.5 pr-4 font-semibold">Title</th>
                        <th className="py-2.5 pr-4 font-semibold">Category</th>
                        <th className="py-2.5 pr-4 font-semibold">Account</th>
                        <th className="py-2.5 text-right font-semibold">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                      {filteredMonthTransactions.map((tx) => {
                        const cat = catMap.get(tx.categoryId);
                        const acc = accMap.get(tx.accountId);
                        const isPlus = tx.type === 'income' || tx.type === 'refund';
                        return (
                          <tr
                            key={tx.id}
                            onClick={() => {
                              setEditingTx(tx);
                              setModalOpen(true);
                            }}
                            className="cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td className="py-3 pr-4 font-mono text-slate-500 dark:text-[#9AA9C8] whitespace-nowrap tabular-nums">
                              {formatDateDisplay(tx.transactionDate, dateFmt)}
                            </td>
                            <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-[#F5F7FF]">
                              {tx.title}
                            </td>
                            <td className="py-3 pr-4 text-slate-600 dark:text-[#9AA9C8]">
                              {cat?.name || tx.type}
                            </td>
                            <td className="py-3 pr-4 text-slate-600 dark:text-[#9AA9C8]">
                              {acc?.name || 'Account'}
                            </td>
                            <td
                              className={`py-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                                tx.type === 'transfer'
                                  ? 'text-slate-600 dark:text-[#9AA9C8]'
                                  : isPlus
                                    ? 'text-emerald-600 dark:text-[#00D6B3]'
                                    : 'text-rose-600 dark:text-[#FF5D83]'
                              }`}
                            >
                              {tx.type === 'transfer' ? '⇄ ' : isPlus ? '+' : '-'}
                              {formatMoney(tx.amountMinor, tx.currency, numFmt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      <TransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        editingTx={editingTx}
        defaultDate={selectedMonth === currentMonth ? todayIsoDate() : monthDetails.startDate}
      />
    </div>
  );
}
