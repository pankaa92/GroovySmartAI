import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Edit2, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EmptyState } from '../components/shared/EmptyState';
import { Modal } from '../components/shared/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { evaluateBudget } from '../lib/calculations';
import { formatMoney, fromMinorUnits, getDateRangeBounds, toMinorUnits } from '../lib/money';
import { deleteBudget, makeId, saveBudget } from '../services/financeService';
import type { Budget, BudgetPeriod } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function BudgetsPage() {
  const { user, isDemoMode } = useAuth();
  const { budgets, categories, transactions, profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [deleting, setDeleting] = useState<Budget | null>(null);

  const monthBounds = getDateRangeBounds('this_month');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [limitInput, setLimitInput] = useState('5000');
  const [threshold, setThreshold] = useState(String(profile?.defaultBudgetThreshold || 80));
  const [startDate, setStartDate] = useState(monthBounds.startDate);
  const [endDate, setEndDate] = useState(monthBounds.endDate);
  const [saving, setSaving] = useState(false);

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const evaluated = useMemo(
    () => budgets.map((b) => evaluateBudget(b, transactions)),
    [budgets, transactions]
  );

  const suggestions = useMemo(() => {
    const msgs: string[] = [];
    for (const item of evaluated) {
      if (item.state === 'exceeded') {
        msgs.push(
          `You have exceeded "${item.budget.name}" (${item.percentUsed}% used — ${formatMoney(Math.abs(item.remainingMinor), item.budget.currency, numFmt)} over limit).`
        );
      } else if (item.state === 'warning') {
        msgs.push(
          `You have used ${item.percentUsed}% of your "${item.budget.name}" budget (${formatMoney(item.remainingMinor, item.budget.currency, numFmt)} remaining).`
        );
      }
    }
    return msgs;
  }, [evaluated, numFmt]);

  const handlePeriodChange = (next: BudgetPeriod) => {
    setPeriod(next);
    if (next === 'monthly') {
      const b = getDateRangeBounds('this_month');
      setStartDate(b.startDate);
      setEndDate(b.endDate);
    } else if (next === 'weekly') {
      const b = getDateRangeBounds('this_week');
      setStartDate(b.startDate);
      setEndDate(b.endDate);
    }
  };

  const openCreate = () => {
    const b = getDateRangeBounds('this_month');
    setEditing(null);
    setName('');
    setCategoryId(categories.find((c) => c.kind === 'expense')?.id || 'all');
    setPeriod('monthly');
    setLimitInput('5000');
    setThreshold(String(profile?.defaultBudgetThreshold || 80));
    setStartDate(b.startDate);
    setEndDate(b.endDate);
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setName(b.name);
    setCategoryId(b.categoryId || 'all');
    setPeriod(b.period);
    setLimitInput(String(fromMinorUnits(b.limitMinor, b.currency)));
    setThreshold(String(b.warningThreshold));
    setStartDate(b.startDate);
    setEndDate(b.endDate);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const limitMinor = toMinorUnits(limitInput, currency);
    if (limitMinor <= 0) {
      showToast('Invalid budget limit', 'error');
      return;
    }
    if (startDate > endDate) {
      showToast('Invalid date range', 'error', 'Start date must be before end date.');
      return;
    }

    const payload: Omit<Budget, 'createdAt' | 'updatedAt'> = {
      id: editing?.id || makeId('bgt'),
      uid: user?.uid || 'demo_sandbox_user',
      name: name.trim(),
      categoryId: categoryId === 'all' ? '' : categoryId,
      period,
      limitMinor,
      warningThreshold: Math.min(100, Math.max(50, Math.round(Number(threshold) || 80))),
      startDate,
      endDate,
      currency,
    };

    setSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          budgets: editing
            ? prev.budgets.map((b) => (b.id === editing.id ? payload : b))
            : [...prev.budgets, payload],
        }));
        showToast(editing ? 'Budget updated (Demo)' : 'Budget created (Demo)', 'success');
        setModalOpen(false);
        return;
      }
      if (!user) return;
      await saveBudget(user.uid, payload, Boolean(editing));
      await refreshAll();
      showToast(editing ? 'Budget updated' : 'Budget created', 'success');
      setModalOpen(false);
    } catch (err) {
      showToast('Failed to save budget', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== deleting.id),
      }));
      setDeleting(null);
      showToast('Budget deleted (Demo)', 'success');
      return;
    }
    if (!user) return;
    await deleteBudget(user.uid, deleting.id);
    await refreshAll();
    setDeleting(null);
    showToast('Budget deleted', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Budget Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Configure monthly, weekly, or custom-period spending caps and warning thresholds.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Create Budget
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="rounded-2xl border border-[#FFB547]/30 bg-[#FFB547]/10 p-4 space-y-1.5">
          <p className="text-xs font-bold text-amber-900 dark:text-[#FFB547] flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4" />
            Rule-Based Budget Alerts
          </p>
          {suggestions.map((msg, i) => (
            <p key={i} className="text-xs text-amber-800 dark:text-[#FDE68A]">
              {msg}
            </p>
          ))}
        </div>
      )}

      {evaluated.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="No budgets configured"
          description="Set a monthly food, shopping, or overall spending limit to track utilization and get early warning indicators."
          actionLabel="Create First Budget"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {evaluated.map((item) => {
            const cat = item.budget.categoryId ? catMap.get(item.budget.categoryId) : null;
            const prevDiff = item.spentMinor - item.previousPeriodSpentMinor;
            return (
              <div
                key={item.budget.id}
                className="gs-card gs-card-hover rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
                      {item.budget.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                      {cat ? cat.name : 'All Categories'} · {item.budget.period} ({item.budget.startDate} to {item.budget.endDate})
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item.budget)}
                      aria-label={`Edit ${item.budget.name}`}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(item.budget)}
                      aria-label={`Delete ${item.budget.name}`}
                      className="p-1.5 rounded-lg text-[#FF5D83] hover:bg-[#FF5D83]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-2 gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                      {formatMoney(item.spentMinor, item.budget.currency, numFmt)} spent of{' '}
                      {formatMoney(item.budget.limitMinor, item.budget.currency, numFmt)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        item.state === 'exceeded'
                          ? 'text-rose-600 dark:text-[#FF5D83]'
                          : item.state === 'warning'
                          ? 'text-amber-600 dark:text-[#FFB547]'
                          : 'text-emerald-600 dark:text-[#00D6B3]'
                      }`}
                    >
                      {item.state === 'normal' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {item.state === 'exceeded'
                        ? 'Exceeded'
                        : item.state === 'warning'
                        ? 'Warning'
                        : 'Normal'}{' '}
                      · {item.percentUsed}%
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-[#080D24] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.state === 'exceeded'
                          ? 'bg-[#FF5D83]'
                          : item.state === 'warning'
                          ? 'bg-[#FFB547]'
                          : 'bg-gradient-to-r from-[#19A7FF] to-[#00D6B3]'
                      }`}
                      style={{ width: `${Math.min(100, item.percentUsed)}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-500 dark:text-[#9AA9C8]">
                  <span className="font-mono tabular-nums">
                    {item.remainingMinor >= 0
                      ? `${formatMoney(item.remainingMinor, item.budget.currency, numFmt)} remaining`
                      : `${formatMoney(Math.abs(item.remainingMinor), item.budget.currency, numFmt)} over budget`}
                  </span>
                  <span className="font-mono tabular-nums">
                    vs prior period:{' '}
                    {prevDiff === 0
                      ? 'Same'
                      : `${prevDiff > 0 ? '+' : '-'}${formatMoney(Math.abs(prevDiff), item.budget.currency, numFmt)}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Budget' : 'Create Budget'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Budget Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Monthly Food Budget"
              className={fieldCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Category Scope
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={fieldCls}
              >
                <option value="all">All Expense Categories</option>
                {categories
                  .filter((c) => c.kind === 'expense')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Period
              </label>
              <select
                value={period}
                onChange={(e) => handlePeriodChange(e.target.value as BudgetPeriod)}
                className={fieldCls}
              >
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom Period</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Spending Limit ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={limitInput}
                onChange={(e) => setLimitInput(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Warning Threshold (% used)
              </label>
              <input
                type="number"
                min={50}
                max={100}
                required
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                End Date
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#F5F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Update Budget' : 'Save Budget'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Delete Budget?"
        description={`Remove "${deleting?.name}"? Your recorded transactions will not be affected.`}
        confirmLabel="Delete"
        danger
      />
    </div>
  );
}
