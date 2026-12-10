import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Info,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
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
  buildMonthlySeries,
  computeSummary,
  evaluateBudget,
} from '../lib/calculations';
import { CURRENCIES } from '../lib/constants';
import { formatDateDisplay, formatMoney, getDateRangeBounds, todayIsoDate } from '../lib/money';
import type { DateRangePreset } from '../types/finance';

const PRESETS: { id: DateRangePreset; label: string }[] = [
  { id: 'this_week', label: 'This week' },
  { id: 'this_month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'last_3_months', label: 'Last 3 months' },
  { id: 'this_year', label: 'This year' },
  { id: 'custom', label: 'Custom' },
];

const DONUT_PALETTE = ['#FFB547', '#19A7FF', '#00D6B3', '#635BFF', '#FF5D83', '#64748B'];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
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

function DashboardTooltip({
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

export function DashboardPage() {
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

  const [preset, setPreset] = useState<DateRangePreset>('this_month');
  const [customStart, setCustomStart] = useState(() => getDateRangeBounds('this_month').startDate);
  const [customEnd, setCustomEnd] = useState(() => todayIsoDate());
  const [addTxOpen, setAddTxOpen] = useState(false);

  const currency = profile?.currency || accounts[0]?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';
  const divisor = Math.pow(10, CURRENCIES[currency]?.decimals ?? 2);
  const firstName = profile?.displayName?.trim().split(/\s+/)[0] || 'there';

  const bounds = useMemo(
    () => getDateRangeBounds(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const summary = useMemo(
    () => computeSummary(accounts, transactions, savingsGoals, bounds.startDate, bounds.endDate, currency),
    [accounts, transactions, savingsGoals, bounds.startDate, bounds.endDate, currency]
  );

  const monthlySeries = useMemo(
    () => buildMonthlySeries(transactions, divisor, bounds.startDate, bounds.endDate, currency),
    [transactions, divisor, bounds.startDate, bounds.endDate, currency]
  );

  const categoryBreakdown = useMemo(
    () => buildCategoryBreakdown(transactions, categories, divisor, bounds.startDate, bounds.endDate, currency),
    [transactions, categories, divisor, bounds.startDate, bounds.endDate, currency]
  );

  const budgetStatuses = useMemo(
    () => budgets.map((b) => evaluateBudget(b, transactions)),
    [budgets, transactions]
  );

  const budgetChartData = useMemo(
    () =>
      budgetStatuses.map((b) => ({
        name: b.budget.name.length > 14 ? `${b.budget.name.slice(0, 14)}…` : b.budget.name,
        spent: Math.round((b.spentMinor / divisor) * 100) / 100,
        limit: Math.round((b.budget.limitMinor / divisor) * 100) / 100,
      })),
    [budgetStatuses, divisor]
  );

  const recentTransactions = useMemo(() => transactions.slice(0, 6), [transactions]);

  const upcomingBills = useMemo(
    () =>
      recurringPayments
        .filter((r) => r.status !== 'paid')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [recurringPayments]
  );

  const insights = useMemo(() => {
    const list: { tone: 'mint' | 'amber' | 'blue'; text: string }[] = [];
    if (summary.totalIncomeMinor > 0) {
      list.push({
        tone: 'mint',
        text: `Your savings rate for ${bounds.label.toLowerCase()} is ${summary.savingsRatePercent}%, leaving ${formatMoney(summary.cashFlowMinor, currency, numFmt)} in net cash flow.`,
      });
    }
    if (categoryBreakdown[0]) {
      list.push({
        tone: 'blue',
        text: `${categoryBreakdown[0].name} is your largest expense category at ${formatMoney(categoryBreakdown[0].amountMinor, currency, numFmt)} (${categoryBreakdown[0].percentage}%).`,
      });
    }
    const alertBudget = budgetStatuses.find((b) => b.state !== 'normal');
    if (alertBudget) {
      list.push({
        tone: 'amber',
        text: `You have used ${alertBudget.percentUsed}% of your "${alertBudget.budget.name}" budget.`,
      });
    }
    if (summary.refundsMinor > 0) {
      list.push({
        tone: 'mint',
        text: `${formatMoney(summary.refundsMinor, currency, numFmt)} in refunds was deducted from gross expenses rather than counted as income.`,
      });
    }
    if (list.length === 0) {
      list.push({
        tone: 'blue',
        text: 'Record income, expenses, or budgets to generate deterministic insights from your actual data.',
      });
    }
    return list;
  }, [summary, bounds.label, categoryBreakdown, budgetStatuses, currency, numFmt]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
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

  const kpiCards = [
    {
      id: 'income',
      label: 'Total Income',
      value: formatMoney(summary.totalIncomeMinor, currency, numFmt),
      sub: bounds.label,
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
      sub: `${activeAccountsCount} active accounts`,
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
      sub:
        summary.refundsMinor > 0
          ? `Net of ${formatMoney(summary.refundsMinor, currency, numFmt)} refunds`
          : bounds.label,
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
      sub:
        savingsGoals.length > 0
          ? `${summary.savingsRatePercent}% rate · ${formatMoney(summary.totalSavingsGoalsMinor, currency, numFmt)} in goals`
          : `${summary.savingsRatePercent}% savings rate · ${bounds.label}`,
      accent: '#635BFF',
      cardSurface:
        'bg-gradient-to-br from-indigo-50 via-white to-violet-100/70 dark:from-[#211B54]/95 dark:via-[#151D3D]/95 dark:to-[#181542]/95 border-indigo-200/80 dark:border-[#635BFF]/30',
      iconTile: 'bg-[#635BFF]/15 text-[#635BFF] dark:text-[#A78BFA] ring-1 ring-[#635BFF]/30',
      subTone: 'text-indigo-700 dark:text-[#00D6B3]',
      icon: PiggyBank,
      wave: 'M 0 29 Q 35 21, 75 24 T 130 15 T 180 5',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header & Period Controls */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
            {getGreeting()}, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-[#9AA9C8]">
            Here&apos;s your financial overview for {bounds.label.toLowerCase()}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
          <div className="w-full sm:w-auto flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0D1530]/90 p-1 backdrop-blur-md">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                  preset === p.id
                    ? 'bg-gradient-to-r from-[#19A7FF] to-[#635BFF] text-white shadow-sm'
                    : 'text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Custom start date"
                className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-1.5 text-slate-900 dark:text-[#F5F7FF]"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Custom end date"
                className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-1.5 text-slate-900 dark:text-[#F5F7FF]"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setAddTxOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Cashflow
          </button>
        </div>
      </div>

      {/* 4 Prominent Hero Gradient Metric Cards */}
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
                <WaveSparkline id={`wave-${card.id}`} color={card.accent} points={card.wave} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Net Cash Flow, Unallocated Savings & Net Worth Glass Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="min-w-0 gs-card rounded-2xl px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9AA9C8]">Monthly Cash Flow</p>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums truncate ${
                summary.cashFlowMinor >= 0
                  ? 'text-emerald-600 dark:text-[#00D6B3]'
                  : 'text-rose-600 dark:text-[#FF5D83]'
              }`}
            >
              {formatMoney(summary.cashFlowMinor, currency, numFmt)}
            </p>
          </div>
          <span className="rounded-lg bg-[#00D6B3]/10 border border-[#00D6B3]/25 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-[#00D6B3] shrink-0">
            {summary.savingsRatePercent}% rate
          </span>
        </div>

        <div className="min-w-0 gs-card rounded-2xl px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9AA9C8]">Unallocated Savings</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-[#00D6B3] tabular-nums truncate">
              {formatMoney(summary.unallocatedSavingsMinor, currency, numFmt)}
            </p>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-[#9AA9C8] text-right shrink-0">
            {summary.totalSavingsGoalsMinor > 0
              ? `${formatMoney(summary.totalSavingsGoalsMinor, currency, numFmt)} in goals`
              : 'Not in goals'}
          </span>
        </div>

        <div className="min-w-0 gs-card rounded-2xl px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9AA9C8]">Net Worth</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums truncate">
              {formatMoney(summary.netWorthMinor, currency, numFmt)}
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-[#9AA9C8] text-right shrink-0">
            {summary.totalLiabilitiesMinor > 0
              ? `Debt: ${formatMoney(summary.totalLiabilitiesMinor, currency, numFmt)}`
              : 'Assets minus debt'}
          </span>
        </div>

        <div className="min-w-0 gs-card rounded-2xl px-4 sm:px-5 py-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-[#9AA9C8]">Investments &amp; Debt Repaid</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums truncate">
              {formatMoney(summary.investmentsMinor + summary.loanRepaymentMinor, currency, numFmt)}
            </p>
          </div>
          <Link
            to="/app/analytics"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3] shrink-0"
          >
            Analytics <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Empty State or Visualizations */}
      {transactions.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="Your financial dashboard is ready"
          description="Add your first income or expense, scan a receipt with browser OCR, or import a CSV/Excel bank statement to populate all charts and calculations."
          actionLabel="+ Add Cashflow"
          onAction={() => setAddTxOpen(true)}
        />
      ) : (
        <>
          {/* Primary Charts Row: Income vs Expenses + Spending by Category */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 min-w-0 gs-card rounded-2xl p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-[#19A7FF]/15 text-[#19A7FF] flex items-center justify-center">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                      Income vs Expenses
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">{bounds.label}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-[#9AA9C8]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#19A7FF]" />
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
                  <BarChart data={monthlySeries} barGap={6}>
                    <defs>
                      <linearGradient id="dashIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#19A7FF" stopOpacity={1} />
                        <stop offset="100%" stopColor="#00D6B3" stopOpacity={0.85} />
                      </linearGradient>
                      <linearGradient id="dashExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#A78BFA" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#635BFF" stopOpacity={0.85} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#9AA9C8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#9AA9C8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<DashboardTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                    <Bar dataKey="income" name="Income" fill="url(#dashIncomeGrad)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="expenses" name="Net Expenses" fill="url(#dashExpenseGrad)" radius={[6, 6, 0, 0]} maxBarSize={32} />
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
                    Spending by Category
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">{bounds.label}</p>
                </div>
              </div>

              {categoryBreakdown.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400 dark:text-[#9AA9C8]">
                  No expenses in this period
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
                        <Tooltip content={<DashboardTooltip />} />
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

          {/* Secondary Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
                  Monthly Spending Trend
                </h2>
                <span className="text-[11px] font-medium text-rose-600 dark:text-[#FF5D83]">Outflow</span>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlySeries}>
                    <defs>
                      <linearGradient id="dashSpendArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#FF5D83" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#FF5D83" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<DashboardTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses"
                      stroke="#FF5D83"
                      strokeWidth={2.5}
                      fill="url(#dashSpendArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
                  Savings &amp; Investment Growth
                </h2>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-[#00D6B3]">Mint Growth</span>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlySeries}>
                    <defs>
                      <linearGradient id="dashMintArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00D6B3" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#00D6B3" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<DashboardTooltip />} />
                    <Area
                      type="monotone"
                      dataKey="cumulativeSavings"
                      name="Cumulative Savings"
                      stroke="#00D6B3"
                      strokeWidth={2.5}
                      fill="url(#dashMintArea)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
                  Budget Usage
                </h2>
                <Link to="/app/budgets" className="text-[11px] font-semibold text-[#19A7FF] hover:text-[#00D6B3]">
                  Configure
                </Link>
              </div>
              {budgetChartData.length === 0 ? (
                <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-slate-400 dark:text-[#9AA9C8]">
                  <p>No active budgets configured.</p>
                  <Link to="/app/budgets" className="mt-2 text-[#00D6B3] font-semibold hover:underline">
                    Create a budget
                  </Link>
                </div>
              ) : (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={budgetChartData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                      <YAxis
                        dataKey="name"
                        type="category"
                        width={92}
                        tick={{ fontSize: 11, fill: '#9AA9C8' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<DashboardTooltip />} />
                      <Bar dataKey="spent" name="Spent" fill="#00D6B3" radius={[0, 4, 4, 0]} />
                      <Bar dataKey="limit" name="Limit" fill="#334155" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Middle Panels: Financial Insights, Upcoming Bills, Savings Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Financial Insights */}
        <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                <Sparkles className="h-4 w-4 text-[#635BFF] dark:text-[#A78BFA]" />
                Financial Insights
              </span>
              <Link
                to="/app/assistant"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF] dark:text-[#A78BFA] hover:underline"
              >
                Ask AI <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <ul className="space-y-3">
              {insights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl border border-slate-200/70 dark:border-white/5 bg-slate-50/70 dark:bg-[#0D1530]/60 p-3 text-xs text-slate-700 dark:text-[#9AA9C8] leading-relaxed"
                >
                  <span
                    className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                      item.tone === 'mint'
                        ? 'bg-[#00D6B3]/15 text-[#00D6B3]'
                        : item.tone === 'amber'
                        ? 'bg-[#FFB547]/15 text-[#FFB547]'
                        : 'bg-[#19A7FF]/15 text-[#19A7FF]'
                    }`}
                  >
                    {item.tone === 'mint' ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : item.tone === 'amber' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <Info className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Upcoming Bills */}
        <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <span className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
              <CalendarClock className="h-4 w-4 text-[#19A7FF]" />
              Upcoming Bills
            </span>
            <Link
              to="/app/bills"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3]"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {upcomingBills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-8 text-center">
              No upcoming unpaid bills.
            </p>
          ) : (
            <div className="space-y-3">
              {upcomingBills.map((bill) => (
                <div
                  key={bill.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-white/5 bg-slate-50/70 dark:bg-[#0D1530]/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">{bill.name}</p>
                    <p
                      className={`mt-0.5 font-medium ${
                        bill.status === 'overdue'
                          ? 'text-rose-600 dark:text-[#FF5D83]'
                          : 'text-amber-600 dark:text-[#FFB547]'
                      }`}
                    >
                      {bill.status === 'overdue' ? 'Overdue · ' : 'Due '}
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

        {/* Savings Goals (Mint Green identity) */}
        <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-emerald-50/70 via-white to-white dark:from-[#0C2B3B]/80 dark:via-[#151D3D]/90 dark:to-[#12193A]/95">
          <div className="flex items-center justify-between mb-4">
            <span className="inline-flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
              <Target className="h-4 w-4 text-[#00D6B3]" />
              Savings Goals
            </span>
            <Link
              to="/app/goals"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-[#00D6B3] hover:underline"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {savingsGoals.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-8 text-center">
              No savings goals created yet.
            </p>
          ) : (
            <div className="space-y-4">
              {savingsGoals.slice(0, 4).map((g) => {
                const pct = Math.min(100, Math.round((g.savedMinor / g.targetMinor) * 100));
                return (
                  <div key={g.id}>
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">{g.name}</span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-[#00D6B3] tabular-nums shrink-0">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/80 dark:bg-[#080D24] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#00D6B3] to-[#19A7FF]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-[#9AA9C8] tabular-nums">
                      {formatMoney(g.savedMinor, g.currency, numFmt)} / {formatMoney(g.targetMinor, g.currency, numFmt)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-[#9AA9C8]">Unallocated Savings</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-[#00D6B3] tabular-nums">
              {formatMoney(summary.unallocatedSavingsMinor, currency, numFmt)}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Transactions + Active Budgets & Period Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 min-w-0 gs-card rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
              Recent Transactions
            </h2>
            <Link
              to="/app/transactions"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3]"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentTransactions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-6 text-center">
              No transactions recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/5">
              {recentTransactions.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                const isPlus = tx.type === 'income' || tx.type === 'refund';
                return (
                  <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                        {tx.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                        {cat?.name || tx.type} · {formatDateDisplay(tx.transactionDate, dateFmt)}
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
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 min-w-0 space-y-6">
          <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
                <PiggyBank className="h-4 w-4 text-[#19A7FF]" /> Active Budgets
              </span>
              <Link to="/app/budgets" className="text-xs font-semibold text-[#19A7FF] hover:text-[#00D6B3]">
                Manage
              </Link>
            </div>
            {budgetStatuses.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">No budgets set yet.</p>
            ) : (
              <div className="space-y-4">
                {budgetStatuses.slice(0, 4).map((b) => (
                  <div key={b.budget.id}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-900 dark:text-[#F5F7FF] truncate">
                        {b.budget.name}
                      </span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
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
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="min-w-0 gs-card rounded-2xl p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="h-4 w-4 text-[#00D6B3]" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
                Period Financial Summary
              </h2>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Gross Income</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-[#00D6B3] tabular-nums">
                  {formatMoney(summary.totalIncomeMinor, currency, numFmt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Ordinary Expenses (Gross)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                  {formatMoney(summary.grossExpensesMinor, currency, numFmt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Refunds Credited</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-[#00D6B3] tabular-nums">
                  -{formatMoney(summary.refundsMinor, currency, numFmt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Investments Contributed</span>
                <span className="font-mono font-semibold text-[#19A7FF] tabular-nums">
                  {formatMoney(summary.investmentsMinor, currency, numFmt)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Loan Repayments</span>
                <span className="font-mono font-semibold text-[#635BFF] dark:text-[#A78BFA] tabular-nums">
                  {formatMoney(summary.loanRepaymentMinor, currency, numFmt)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <TransactionModal open={addTxOpen} onClose={() => setAddTxOpen(false)} />
    </div>
  );
}
