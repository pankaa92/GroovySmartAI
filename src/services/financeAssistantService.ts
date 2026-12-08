import {
  buildCategoryBreakdown,
  computeMonthlyRecurringTotalMinor,
  computeSummary,
  evaluateBudget,
} from '../lib/calculations';
import { formatMoney, getDateRangeBounds } from '../lib/money';
import type {
  Account,
  Budget,
  Category,
  CurrencyCode,
  NumberFormatPreference,
  RecurringPayment,
  SavingsGoal,
  Transaction,
} from '../types/finance';

export interface AssistantContextData {
  currency: CurrencyCode;
  numberFormat: NumberFormatPreference;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  recurringPayments: RecurringPayment[];
}

export interface AssistantResponse {
  answer: string;
  timePeriod: string;
  highlights: { label: string; value: string }[];
  disclaimer: string;
  provider: 'local-rule-engine' | 'external-disabled';
}

export interface FinanceAssistantService {
  readonly id: string;
  readonly isExternal: boolean;
  ask(question: string, context: AssistantContextData): Promise<AssistantResponse>;
}

const SAFETY_DISCLAIMER =
  'Computed strictly from your stored records. GroovySmart AI provides informational summaries, not certified financial advice.';

export class LocalFinanceAssistant implements FinanceAssistantService {
  readonly id = 'local-rule-engine';
  readonly isExternal = false;

  async ask(question: string, ctx: AssistantContextData): Promise<AssistantResponse> {
    const q = question.trim().toLowerCase();
    const fmt = (minor: number) => formatMoney(minor, ctx.currency, ctx.numberFormat);
    const thisMonth = getDateRangeBounds('this_month');
    const lastMonth = getDateRangeBounds('last_month');

    const monthSummary = computeSummary(
      ctx.accounts,
      ctx.transactions,
      ctx.savingsGoals,
      thisMonth.startDate,
      thisMonth.endDate,
      ctx.currency
    );

    const lastMonthSummary = computeSummary(
      ctx.accounts,
      ctx.transactions,
      ctx.savingsGoals,
      lastMonth.startDate,
      lastMonth.endDate,
      ctx.currency
    );

    const categoryBreakdown = buildCategoryBreakdown(
      ctx.transactions,
      ctx.categories,
      100,
      thisMonth.startDate,
      thisMonth.endDate,
      ctx.currency
    );

    if (ctx.transactions.length === 0 && ctx.budgets.length === 0 && ctx.recurringPayments.length === 0) {
      return {
        answer:
          'You do not have any recorded transactions, budgets, or recurring bills yet. Add your first transaction or import a CSV statement so I can analyze your actual numbers.',
        timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
        highlights: [
          { label: 'Total Balance', value: fmt(monthSummary.totalBalanceMinor) },
          { label: 'Recorded Transactions', value: '0' },
        ],
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 1. What-if reduction query (e.g. "how much more can I save if I reduce shopping")
    if (q.includes('reduce') || q.includes('cut') || q.includes('if i spend less')) {
      const matchedCat = categoryBreakdown.find((c) => q.includes(c.name.toLowerCase().split(' ')[0])) ??
        categoryBreakdown[0];
      if (!matchedCat) {
        return {
          answer: 'No category expenses were found this month to model a spending reduction.',
          timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
          highlights: [],
          disclaimer: SAFETY_DISCLAIMER,
          provider: 'local-rule-engine',
        };
      }
      const save20 = Math.round(matchedCat.amountMinor * 0.2);
      const save35 = Math.round(matchedCat.amountMinor * 0.35);
      const annual20 = save20 * 12;
      return {
        answer: `You spent ${fmt(matchedCat.amountMinor)} on ${matchedCat.name} this month. Reducing that by 20% would save an estimated ${fmt(save20)} per month (${fmt(annual20)} per year), or ${fmt(save35)}/month at a 35% reduction.`,
        timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate} (Estimate based on current month pace)`,
        highlights: [
          { label: `${matchedCat.name} Spend`, value: fmt(matchedCat.amountMinor) },
          { label: '20% Monthly Savings (Est.)', value: fmt(save20) },
          { label: 'Annualized Impact (Est.)', value: fmt(annual20) },
        ],
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 2. Compare this month vs last month
    if (q.includes('compare') || q.includes('last month') || q.includes('previous month')) {
      const diff = monthSummary.netExpensesMinor - lastMonthSummary.netExpensesMinor;
      const direction = diff > 0 ? 'more' : diff < 0 ? 'less' : 'the exact same amount';
      return {
        answer: `This month your net expenses are ${fmt(monthSummary.netExpensesMinor)} compared to ${fmt(lastMonthSummary.netExpensesMinor)} last month — ${fmt(Math.abs(diff))} ${direction}. Monthly income is ${fmt(monthSummary.totalIncomeMinor)} vs ${fmt(lastMonthSummary.totalIncomeMinor)} last month.`,
        timePeriod: `${lastMonth.startDate} to ${thisMonth.endDate}`,
        highlights: [
          { label: 'This Month Net Spend', value: fmt(monthSummary.netExpensesMinor) },
          { label: 'Last Month Net Spend', value: fmt(lastMonthSummary.netExpensesMinor) },
          { label: 'This Month Cash Flow', value: fmt(monthSummary.cashFlowMinor) },
        ],
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 3. Budget / exhausted / alert query
    if (q.includes('budget') || q.includes('exhausted') || q.includes('limit')) {
      if (ctx.budgets.length === 0) {
        return {
          answer: 'You have not created any budgets yet. Create a monthly or category budget on the Budgets page to track spending thresholds.',
          timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
          highlights: [],
          disclaimer: SAFETY_DISCLAIMER,
          provider: 'local-rule-engine',
        };
      }
      const evaluated = ctx.budgets.map((b) => evaluateBudget(b, ctx.transactions)).sort((a, b) => b.percentUsed - a.percentUsed);
      const top = evaluated[0];
      const nearLimit = evaluated.filter((e) => e.state !== 'normal');
      return {
        answer:
          nearLimit.length > 0
            ? `${nearLimit.length} budget(s) need attention. "${top.budget.name}" is highest at ${top.percentUsed}% used (${fmt(top.spentMinor)} of ${fmt(top.budget.limitMinor)}, ${fmt(Math.max(0, top.remainingMinor))} remaining).`
            : `All ${evaluated.length} active budgets are within normal limits. Highest usage is "${top.budget.name}" at ${top.percentUsed}% (${fmt(top.spentMinor)} of ${fmt(top.budget.limitMinor)}).`,
        timePeriod: `${top.budget.startDate} to ${top.budget.endDate}`,
        highlights: evaluated.slice(0, 3).map((e) => ({
          label: e.budget.name,
          value: `${e.percentUsed}% (${fmt(e.spentMinor)} / ${fmt(e.budget.limitMinor)})`,
        })),
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 4. Upcoming bills or recurring expenses
    if (q.includes('bill') || q.includes('subscription') || q.includes('recurring') || q.includes('due')) {
      const unpaid = ctx.recurringPayments
        .filter((p) => p.status !== 'paid')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const monthlyRecurring = computeMonthlyRecurringTotalMinor(ctx.recurringPayments, ctx.currency);
      if (ctx.recurringPayments.length === 0) {
        return {
          answer: 'No bills or subscriptions are currently tracked. Add recurring payments on the Bills & Subscriptions page.',
          timePeriod: 'Current schedule',
          highlights: [],
          disclaimer: SAFETY_DISCLAIMER,
          provider: 'local-rule-engine',
        };
      }
      return {
        answer: `You have ${unpaid.length} upcoming/overdue bill(s) tracked. Your estimated monthly recurring commitment across all ${ctx.recurringPayments.length} subscription(s)/bill(s) is ${fmt(monthlyRecurring)}.`,
        timePeriod: 'Current recurring schedule',
        highlights: unpaid.slice(0, 3).map((u) => ({
          label: `${u.name} (Due ${u.dueDate})`,
          value: fmt(u.amountMinor),
        })),
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 5. Highest spending category
    if (q.includes('highest') || q.includes('top category') || q.includes('most')) {
      if (categoryBreakdown.length === 0) {
        return {
          answer: 'No expense transactions were recorded this month.',
          timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
          highlights: [],
          disclaimer: SAFETY_DISCLAIMER,
          provider: 'local-rule-engine',
        };
      }
      const top = categoryBreakdown[0];
      return {
        answer: `Your highest spending category this month is ${top.name} at ${fmt(top.amountMinor)}, representing ${top.percentage}% of gross expenses.`,
        timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
        highlights: categoryBreakdown.slice(0, 3).map((c) => ({
          label: c.name,
          value: `${fmt(c.amountMinor)} (${c.percentage}%)`,
        })),
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 6. Specific category query (e.g. "How much did I spend on food?")
    const specificCategory = ctx.categories.find((c) => {
      const words = c.name.toLowerCase().split(/[\s&/]+/).filter((w) => w.length >= 3);
      return words.some((w) => q.includes(w));
    });
    if (specificCategory) {
      const catItem = categoryBreakdown.find((c) => c.categoryId === specificCategory.id);
      const spent = catItem?.amountMinor ?? 0;
      return {
        answer: `You spent ${fmt(spent)} on ${specificCategory.name} this month (${catItem ? `${catItem.percentage}% of total expenses` : '0% of total expenses'}).`,
        timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
        highlights: [
          { label: specificCategory.name, value: fmt(spent) },
          { label: 'Monthly Net Expenses', value: fmt(monthSummary.netExpensesMinor) },
        ],
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 7. Savings query
    if (q.includes('save') || q.includes('savings') || q.includes('net worth')) {
      const netMonthlySaved = monthSummary.totalIncomeMinor - monthSummary.netExpensesMinor;
      return {
        answer: `This month your net cash savings (Income minus Net Expenses) is ${fmt(netMonthlySaved)} with a ${monthSummary.savingsRatePercent}% savings rate. Across your savings goals, you have set aside ${fmt(monthSummary.totalSavingsGoalsMinor)}, and your total Net Worth is ${fmt(monthSummary.netWorthMinor)}.`,
        timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
        highlights: [
          { label: 'Monthly Savings', value: fmt(netMonthlySaved) },
          { label: 'Savings Rate', value: `${monthSummary.savingsRatePercent}%` },
          { label: 'Net Worth', value: fmt(monthSummary.netWorthMinor) },
        ],
        disclaimer: SAFETY_DISCLAIMER,
        provider: 'local-rule-engine',
      };
    }

    // 8. Default: Overall monthly spending summary
    return {
      answer: `This month you earned ${fmt(monthSummary.totalIncomeMinor)}, spent ${fmt(monthSummary.netExpensesMinor)} net (${fmt(monthSummary.grossExpensesMinor)} gross minus ${fmt(monthSummary.refundsMinor)} refunds), and generated ${fmt(monthSummary.cashFlowMinor)} in cash flow. Your total balance across active accounts is ${fmt(monthSummary.totalBalanceMinor)}.`,
      timePeriod: `${thisMonth.startDate} to ${thisMonth.endDate}`,
      highlights: [
        { label: 'Income', value: fmt(monthSummary.totalIncomeMinor) },
        { label: 'Net Expenses', value: fmt(monthSummary.netExpensesMinor) },
        { label: 'Cash Flow', value: fmt(monthSummary.cashFlowMinor) },
        { label: 'Total Balance', value: fmt(monthSummary.totalBalanceMinor) },
      ],
      disclaimer: SAFETY_DISCLAIMER,
      provider: 'local-rule-engine',
    };
  }
}

export class OptionalExternalAIAdapter implements FinanceAssistantService {
  readonly id = 'external-disabled';
  readonly isExternal = true;
  readonly enabled = false;

  async ask(): Promise<AssistantResponse> {
    return {
      answer:
        'External cloud AI is disabled in this ₹0-budget build to avoid paid API fees and keep your financial records strictly inside your browser and private Firestore database.',
      timePeriod: 'N/A',
      highlights: [],
      disclaimer: 'Optional external adapter is off by default. Use the Local Rule Engine for instant private insights.',
      provider: 'external-disabled',
    };
  }
}

export const localFinanceAssistant = new LocalFinanceAssistant();
export const optionalExternalAIAdapter = new OptionalExternalAIAdapter();
