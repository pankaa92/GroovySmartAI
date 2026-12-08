import { getMonthKey } from './money';
import type {
  Account,
  Budget,
  Category,
  RecurringPayment,
  SavingsGoal,
  Transaction,
} from '../types/finance';

export interface FinancialSummary {
  totalBalanceMinor: number;
  netWorthMinor: number;
  totalAssetsMinor: number;
  totalLiabilitiesMinor: number;
  totalIncomeMinor: number;
  grossExpensesMinor: number;
  refundsMinor: number;
  netExpensesMinor: number;
  investmentsMinor: number;
  loanRepaymentMinor: number;
  loanPrincipalMinor: number;
  loanInterestMinor: number;
  cashFlowMinor: number;
  netSavingsMinor: number;
  unallocatedSavingsMinor: number;
  totalSavingsGoalsMinor: number;
  savingsRatePercent: number;
}

export function computeSummary(
  accounts: Account[],
  transactions: Transaction[],
  savingsGoals: SavingsGoal[],
  startDate?: string,
  endDate?: string,
  baseCurrency?: string
): FinancialSummary {
  const activeAccounts = accounts.filter(
    (a) => !a.isArchived && (!baseCurrency || a.currency === baseCurrency)
  );

  let totalAssetsMinor = 0;
  let totalLiabilitiesMinor = 0;
  let totalBalanceMinor = 0;

  for (const acc of activeAccounts) {
    totalBalanceMinor += acc.currentBalanceMinor;
    if (acc.type === 'loan' || acc.type === 'credit_card') {
      if (acc.currentBalanceMinor < 0) {
        totalLiabilitiesMinor += Math.abs(acc.currentBalanceMinor);
      } else {
        totalAssetsMinor += acc.currentBalanceMinor;
      }
    } else if (acc.currentBalanceMinor >= 0) {
      totalAssetsMinor += acc.currentBalanceMinor;
    } else {
      totalLiabilitiesMinor += Math.abs(acc.currentBalanceMinor);
    }
  }

  const netWorthMinor = totalAssetsMinor - totalLiabilitiesMinor;

  const filteredTx = transactions.filter((t) => {
    if (baseCurrency && t.currency !== baseCurrency) return false;
    if (startDate && t.transactionDate < startDate) return false;
    if (endDate && t.transactionDate > endDate) return false;
    return true;
  });

  let totalIncomeMinor = 0;
  let grossExpensesMinor = 0;
  let refundsMinor = 0;
  let investmentsMinor = 0;
  let loanRepaymentMinor = 0;
  let loanPrincipalMinor = 0;
  let loanInterestMinor = 0;

  for (const tx of filteredTx) {
    switch (tx.type) {
      case 'income':
        totalIncomeMinor += tx.amountMinor;
        break;
      case 'expense':
        grossExpensesMinor += tx.amountMinor;
        break;
      case 'refund':
        // Refunds reduce net expenses without inflating gross income
        refundsMinor += tx.amountMinor;
        break;
      case 'investment':
        // Investment contributions are tracked separately from ordinary expenses
        investmentsMinor += tx.amountMinor;
        break;
      case 'loan_repayment': {
        loanRepaymentMinor += tx.amountMinor;
        const principal = tx.principalMinor ?? tx.amountMinor;
        const interest = tx.interestMinor ?? 0;
        loanPrincipalMinor += principal;
        loanInterestMinor += interest;
        break;
      }
      case 'transfer':
        // Transfers between own accounts never count as income or expenses
        break;
    }
  }

  const netExpensesMinor = Math.max(0, grossExpensesMinor - refundsMinor);
  const cashFlowMinor = totalIncomeMinor - netExpensesMinor - loanInterestMinor;
  const netSavingsMinor = Math.max(0, totalIncomeMinor - netExpensesMinor);
  const totalSavingsGoalsMinor = savingsGoals
    .filter((g) => !baseCurrency || g.currency === baseCurrency)
    .reduce((sum, g) => sum + g.savedMinor, 0);
  const unallocatedSavingsMinor = Math.max(0, totalBalanceMinor - totalSavingsGoalsMinor);

  const savingsRatePercent =
    totalIncomeMinor > 0
      ? Math.round(((totalIncomeMinor - netExpensesMinor) / totalIncomeMinor) * 1000) / 10
      : 0;

  return {
    totalBalanceMinor,
    netWorthMinor,
    totalAssetsMinor,
    totalLiabilitiesMinor,
    totalIncomeMinor,
    grossExpensesMinor,
    refundsMinor,
    netExpensesMinor,
    investmentsMinor,
    loanRepaymentMinor,
    loanPrincipalMinor,
    loanInterestMinor,
    cashFlowMinor,
    netSavingsMinor,
    unallocatedSavingsMinor,
    totalSavingsGoalsMinor,
    savingsRatePercent,
  };
}

export interface MonthlySeriesPoint {
  month: string;
  label: string;
  income: number;
  expenses: number;
  netSavings: number;
  investments: number;
  cumulativeSavings: number;
}

export function buildMonthlySeries(
  transactions: Transaction[],
  divisor = 100,
  startDate?: string,
  endDate?: string,
  baseCurrency?: string
): MonthlySeriesPoint[] {
  const map = new Map<
    string,
    { incomeMinor: number; expenseMinor: number; refundMinor: number; investmentMinor: number }
  >();

  for (const tx of transactions) {
    if (baseCurrency && tx.currency !== baseCurrency) continue;
    if (startDate && tx.transactionDate < startDate) continue;
    if (endDate && tx.transactionDate > endDate) continue;
    const key = getMonthKey(tx.transactionDate);
    const entry = map.get(key) ?? {
      incomeMinor: 0,
      expenseMinor: 0,
      refundMinor: 0,
      investmentMinor: 0,
    };
    if (tx.type === 'income') entry.incomeMinor += tx.amountMinor;
    else if (tx.type === 'expense') entry.expenseMinor += tx.amountMinor;
    else if (tx.type === 'refund') entry.refundMinor += tx.amountMinor;
    else if (tx.type === 'investment') entry.investmentMinor += tx.amountMinor;
    map.set(key, entry);
  }

  const keys = Array.from(map.keys()).sort();
  let cumulative = 0;

  return keys.map((key) => {
    const entry = map.get(key)!;
    const netExpenseMinor = Math.max(0, entry.expenseMinor - entry.refundMinor);
    const netSavingsMinor = entry.incomeMinor - netExpenseMinor;
    cumulative += netSavingsMinor + entry.investmentMinor;

    const [y, m] = key.split('-').map(Number);
    const label = new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
    });

    return {
      month: key,
      label,
      income: Math.round((entry.incomeMinor / divisor) * 100) / 100,
      expenses: Math.round((netExpenseMinor / divisor) * 100) / 100,
      netSavings: Math.round((netSavingsMinor / divisor) * 100) / 100,
      investments: Math.round((entry.investmentMinor / divisor) * 100) / 100,
      cumulativeSavings: Math.round((cumulative / divisor) * 100) / 100,
    };
  });
}

export interface CategorySpendItem {
  categoryId: string;
  name: string;
  color: string;
  amountMinor: number;
  amount: number;
  percentage: number;
}

export function buildCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  divisor = 100,
  startDate?: string,
  endDate?: string,
  baseCurrency?: string
): CategorySpendItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  let totalMinor = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (baseCurrency && tx.currency !== baseCurrency) continue;
    if (startDate && tx.transactionDate < startDate) continue;
    if (endDate && tx.transactionDate > endDate) continue;
    const prev = totals.get(tx.categoryId) ?? 0;
    totals.set(tx.categoryId, prev + tx.amountMinor);
    totalMinor += tx.amountMinor;
  }

  const items: CategorySpendItem[] = [];
  for (const [categoryId, amountMinor] of totals.entries()) {
    const cat = catMap.get(categoryId);
    items.push({
      categoryId,
      name: cat?.name ?? 'Uncategorized',
      color: cat?.color ?? '#64748B',
      amountMinor,
      amount: Math.round((amountMinor / divisor) * 100) / 100,
      percentage: totalMinor > 0 ? Math.round((amountMinor / totalMinor) * 1000) / 10 : 0,
    });
  }

  return items.sort((a, b) => b.amountMinor - a.amountMinor);
}

export interface BudgetStatus {
  budget: Budget;
  spentMinor: number;
  remainingMinor: number;
  percentUsed: number;
  state: 'normal' | 'warning' | 'exceeded';
  previousPeriodSpentMinor: number;
}

export function evaluateBudget(
  budget: Budget,
  transactions: Transaction[]
): BudgetStatus {
  let spentMinor = 0;
  let refundsMinor = 0;

  for (const tx of transactions) {
    if (tx.currency !== budget.currency) continue;
    if (tx.transactionDate < budget.startDate || tx.transactionDate > budget.endDate) continue;
    const matchesCat = !budget.categoryId || budget.categoryId === 'all' || tx.categoryId === budget.categoryId;
    if (!matchesCat) continue;
    if (tx.type === 'expense') spentMinor += tx.amountMinor;
    else if (tx.type === 'refund') refundsMinor += tx.amountMinor;
  }

  const netSpent = Math.max(0, spentMinor - refundsMinor);
  const remainingMinor = budget.limitMinor - netSpent;
  const percentUsed =
    budget.limitMinor > 0 ? Math.round((netSpent / budget.limitMinor) * 1000) / 10 : 0;

  let state: 'normal' | 'warning' | 'exceeded' = 'normal';
  if (percentUsed >= 100) state = 'exceeded';
  else if (percentUsed >= budget.warningThreshold) state = 'warning';

  // Previous period estimate (shift start/end back by period duration)
  const startMs = new Date(budget.startDate).getTime();
  const endMs = new Date(budget.endDate).getTime();
  const spanDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
  const prevEnd = new Date(startMs - 86400000);
  const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86400000);
  const prevStartIso = prevStart.toISOString().slice(0, 10);
  const prevEndIso = prevEnd.toISOString().slice(0, 10);

  let prevSpent = 0;
  for (const tx of transactions) {
    if (tx.currency !== budget.currency || tx.type !== 'expense') continue;
    if (tx.transactionDate < prevStartIso || tx.transactionDate > prevEndIso) continue;
    const matchesCat = !budget.categoryId || budget.categoryId === 'all' || tx.categoryId === budget.categoryId;
    if (matchesCat) prevSpent += tx.amountMinor;
  }

  return {
    budget,
    spentMinor: netSpent,
    remainingMinor,
    percentUsed,
    state,
    previousPeriodSpentMinor: prevSpent,
  };
}

export function estimateGoalCompletionDate(
  goal: SavingsGoal,
  recentMonthlyNetSavingsMinor: number
): string | null {
  const remaining = goal.targetMinor - goal.savedMinor;
  if (remaining <= 0) return 'Achieved';
  if (recentMonthlyNetSavingsMinor <= 0) return null;
  const monthsNeeded = Math.ceil(remaining / recentMonthlyNetSavingsMinor);
  if (monthsNeeded > 600) return null;
  const est = new Date();
  est.setMonth(est.getMonth() + monthsNeeded);
  return est.toISOString().slice(0, 10);
}

export function computeMonthlyRecurringTotalMinor(
  payments: RecurringPayment[],
  currency?: string
): number {
  let monthlyMinor = 0;
  for (const p of payments) {
    if (currency && p.currency !== currency) continue;
    if (p.frequency === 'weekly') monthlyMinor += Math.round((p.amountMinor * 52) / 12);
    else if (p.frequency === 'monthly') monthlyMinor += p.amountMinor;
    else if (p.frequency === 'quarterly') monthlyMinor += Math.round(p.amountMinor / 3);
    else if (p.frequency === 'yearly') monthlyMinor += Math.round(p.amountMinor / 12);
  }
  return monthlyMinor;
}
