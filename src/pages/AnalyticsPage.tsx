import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/shared/EmptyState';
import { useFinance } from '../contexts/FinanceContext';
import {
  buildCategoryBreakdown,
  buildMonthlySeries,
  computeMonthlyRecurringTotalMinor,
  computeSummary,
  evaluateBudget,
} from '../lib/calculations';
import { CURRENCIES } from '../lib/constants';
import { formatMoney, getDateRangeBounds, todayIsoDate } from '../lib/money';
import type { DateRangePreset } from '../types/finance';

const DONUT_PALETTE = ['#FFB547', '#19A7FF', '#00D6B3', '#635BFF', '#FF5D83', '#64748B'];

interface TooltipEntry {
  name?: string;
  value?: number;
  color?: string;
}

function AnalyticsTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0D1530]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      {label && <p className="font-semibold text-slate-900 dark:text-[#F5F7FF] mb-1">{label}</p>}
      {payload.map((entry, idx) => (
        <div key={idx} className="flex items-center justify-between gap-4 text-slate-600 dark:text-[#9AA9C8]">
          <span>{entry.name}</span>
          <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

const selectCls =
  'max-w-full min-w-0 flex-1 sm:flex-initial rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-xs font-medium text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function AnalyticsPage() {
  const { accounts, categories, transactions, budgets, savingsGoals, recurringPayments, profile } =
    useFinance();

  const [preset, setPreset] = useState<DateRangePreset>('last_3_months');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const divisor = Math.pow(10, CURRENCIES[currency]?.decimals ?? 2);

  const bounds = useMemo(() => getDateRangeBounds(preset), [preset]);
  const thisMonth = useMemo(() => getDateRangeBounds('this_month'), []);
  const lastMonth = useMemo(() => getDateRangeBounds('last_month'), []);

  const scopedTransactions = useMemo(
    () =>
      transactions.filter((t) =>
        categoryFilter === 'all' ? true : t.categoryId === categoryFilter
      ),
    [transactions, categoryFilter]
  );

  const summary = useMemo(
    () =>
      computeSummary(
        accounts,
        scopedTransactions,
        savingsGoals,
        bounds.startDate,
        bounds.endDate,
        currency
      ),
    [accounts, scopedTransactions, savingsGoals, bounds, currency]
  );

  const thisMonthSum = useMemo(
    () =>
      computeSummary(
        accounts,
        scopedTransactions,
        savingsGoals,
        thisMonth.startDate,
        thisMonth.endDate,
        currency
      ),
    [accounts, scopedTransactions, savingsGoals, thisMonth, currency]
  );

  const lastMonthSum = useMemo(
    () =>
      computeSummary(
        accounts,
        scopedTransactions,
        savingsGoals,
        lastMonth.startDate,
        lastMonth.endDate,
        currency
      ),
    [accounts, scopedTransactions, savingsGoals, lastMonth, currency]
  );

  const monthlySeries = useMemo(
    () => buildMonthlySeries(scopedTransactions, divisor, bounds.startDate, bounds.endDate, currency),
    [scopedTransactions, divisor, bounds, currency]
  );

  const categoryData = useMemo(
    () =>
      buildCategoryBreakdown(
        scopedTransactions,
        categories,
        divisor,
        bounds.startDate,
        bounds.endDate,
        currency
      ),
    [scopedTransactions, categories, divisor, bounds, currency]
  );

  const accountChartData = useMemo(
    () =>
      accounts
        .filter((a) => !a.isArchived && a.currency === currency)
        .map((a) => ({
          name: a.name,
          balance: Math.round((a.currentBalanceMinor / divisor) * 100) / 100,
        })),
    [accounts, currency, divisor]
  );

  const budgetPerf = useMemo(
    () =>
      budgets.map((b) => {
        const s = evaluateBudget(b, transactions);
        return {
          name: b.name,
          spent: Math.round((s.spentMinor / divisor) * 100) / 100,
          limit: Math.round((b.limitMinor / divisor) * 100) / 100,
          percentUsed: s.percentUsed,
        };
      }),
    [budgets, transactions, divisor]
  );

  const monthlyRecurringMinor = useMemo(
    () => computeMonthlyRecurringTotalMinor(recurringPayments, currency),
    [recurringPayments, currency]
  );

  const expenseDelta = thisMonthSum.netExpensesMinor - lastMonthSum.netExpensesMinor;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Financial Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Period-over-period comparisons, cash flow, savings rate, and account distribution as of{' '}
            {todayIsoDate()}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateRangePreset)}
            aria-label="Date range filter"
            className={selectCls}
          >
            <option value="this_month">This month</option>
            <option value="last_month">Last month</option>
            <option value="last_3_months">Last 3 months</option>
            <option value="this_year">This year</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Category filter"
            className={selectCls}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Period Comparison KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Savings Rate ({bounds.label})</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-[#00D6B3] tabular-nums">
            {summary.savingsRatePercent}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA9C8]">
            Cash Flow: {formatMoney(summary.cashFlowMinor, currency, numFmt)}
          </p>
        </div>

        <div className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">This Month vs Last Month Spend</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              expenseDelta > 0
                ? 'text-rose-600 dark:text-[#FF5D83]'
                : 'text-emerald-600 dark:text-[#00D6B3]'
            }`}
          >
            {expenseDelta >= 0 ? '+' : '-'}
            {formatMoney(Math.abs(expenseDelta), currency, numFmt)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA9C8]">
            Current: {formatMoney(thisMonthSum.netExpensesMinor, currency, numFmt)}
          </p>
        </div>

        <div className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Monthly Recurring Commitment</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#19A7FF] tabular-nums">
            {formatMoney(monthlyRecurringMinor, currency, numFmt)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA9C8]">
            {recurringPayments.length} tracked subscriptions/bills
          </p>
        </div>

        <div className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Investments &amp; Loan Principal</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#635BFF] dark:text-[#A78BFA] tabular-nums">
            {formatMoney(summary.investmentsMinor + summary.loanPrincipalMinor, currency, numFmt)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA9C8]">Excluded from ordinary expenses</p>
        </div>
      </div>

      {scopedTransactions.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Insufficient data for analytics"
          description="Record transactions or widen your category and date filters to inspect monthly cash flow, spending trends, and category distributions."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-4">
              Cash Flow &amp; Net Savings
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySeries}>
                  <defs>
                    <linearGradient id="anIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00D6B3" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#00D6B3" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="anSaveGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#19A7FF" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#19A7FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<AnalyticsTooltip />} />
                  <Area type="monotone" dataKey="income" name="Income" stroke="#00D6B3" strokeWidth={2.5} fill="url(#anIncomeGrad)" />
                  <Area type="monotone" dataKey="netSavings" name="Net Savings" stroke="#19A7FF" strokeWidth={2.5} fill="url(#anSaveGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-4">
              Monthly Income vs Expense Trend
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<AnalyticsTooltip />} />
                  <Line type="monotone" dataKey="income" name="Income" stroke="#00D6B3" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#FF5D83" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-4">
              Category Spending Distribution
            </h3>
            {categoryData.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-[#9AA9C8] py-20 text-center">
                No expenses in selected range
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="amount"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={86}
                      paddingAngle={2.5}
                      stroke="none"
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={entry.categoryId} fill={DONUT_PALETTE[idx % DONUT_PALETTE.length] || entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<AnalyticsTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-4">
              Account Balance Analysis
            </h3>
            {accountChartData.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-[#9AA9C8] py-20 text-center">
                No active accounts in {currency}
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={accountChartData}>
                    <defs>
                      <linearGradient id="anAccGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#19A7FF" stopOpacity={1} />
                        <stop offset="100%" stopColor="#635BFF" stopOpacity={0.85} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<AnalyticsTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                    <Bar dataKey="balance" name="Balance" fill="url(#anAccGrad)" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {budgetPerf.length > 0 && (
        <div className="gs-card rounded-2xl p-4 sm:p-6 min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] mb-4">
            Budget Performance Comparison
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetPerf}>
                <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                <Tooltip content={<AnalyticsTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
                <Bar dataKey="spent" name="Spent" fill="#635BFF" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="limit" name="Limit" fill="#334155" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
