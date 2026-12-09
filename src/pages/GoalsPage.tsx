import { useMemo, useState } from 'react';
import { Edit2, Plus, PlusCircle, Target, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EmptyState } from '../components/shared/EmptyState';
import { Modal } from '../components/shared/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { computeSummary, estimateGoalCompletionDate } from '../lib/calculations';
import { ACCOUNT_COLORS } from '../lib/constants';
import { addDaysIso, formatDateDisplay, formatMoney, fromMinorUnits, todayIsoDate, toMinorUnits } from '../lib/money';
import {
  contributeToGoal,
  deleteSavingsGoal,
  makeId,
  saveSavingsGoal,
} from '../services/financeService';
import type { SavingsGoal } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#00D6B3]/40';

export function GoalsPage() {
  const { user, isDemoMode } = useAuth();
  const { savingsGoals, accounts, transactions, profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [contributing, setContributing] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('1000');
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null);

  const [name, setName] = useState('');
  const [targetInput, setTargetInput] = useState('50000');
  const [savedInput, setSavedInput] = useState('0');
  const [targetDate, setTargetDate] = useState(() => addDaysIso(todayIsoDate(), 180));
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [saving, setSaving] = useState(false);

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';

  const recentMonthlySavingsMinor = useMemo(() => {
    const start = addDaysIso(todayIsoDate(), -90);
    const summary = computeSummary(accounts, transactions, savingsGoals, start, todayIsoDate(), currency);
    return Math.max(0, Math.round((summary.totalIncomeMinor - summary.netExpensesMinor) / 3));
  }, [accounts, transactions, savingsGoals, currency]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTargetInput('50000');
    setSavedInput('0');
    setTargetDate(addDaysIso(todayIsoDate(), 180));
    setDescription('');
    setColor(ACCOUNT_COLORS[0]);
    setModalOpen(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditing(g);
    setName(g.name);
    setTargetInput(String(fromMinorUnits(g.targetMinor, g.currency)));
    setSavedInput(String(fromMinorUnits(g.savedMinor, g.currency)));
    setTargetDate(g.targetDate);
    setDescription(g.description);
    setColor(g.color);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetMinor = toMinorUnits(targetInput, currency);
    const savedMinor = Math.max(0, toMinorUnits(savedInput || '0', currency));
    if (targetMinor <= 0) {
      showToast('Target amount must be positive', 'error');
      return;
    }

    const payload: Omit<SavingsGoal, 'createdAt' | 'updatedAt'> = {
      id: editing?.id || makeId('goal'),
      uid: user?.uid || 'demo_sandbox_user',
      name: name.trim(),
      targetMinor,
      savedMinor,
      targetDate,
      description: description.trim(),
      icon: 'target',
      color,
      currency,
    };

    setSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          savingsGoals: editing
            ? prev.savingsGoals.map((g) => (g.id === editing.id ? payload : g))
            : [...prev.savingsGoals, payload],
        }));
        showToast(editing ? 'Goal updated (Demo)' : 'Goal created (Demo)', 'success');
        setModalOpen(false);
        return;
      }
      if (!user) return;
      await saveSavingsGoal(user.uid, payload, Boolean(editing));
      await refreshAll();
      showToast(editing ? 'Goal updated' : 'Goal created', 'success');
      setModalOpen(false);
    } catch (err) {
      showToast('Failed to save goal', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributing) return;
    const addMinor = toMinorUnits(contribAmount, contributing.currency);
    if (addMinor <= 0) {
      showToast('Contribution must be positive', 'error');
      return;
    }

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.map((g) =>
          g.id === contributing.id ? { ...g, savedMinor: g.savedMinor + addMinor } : g
        ),
      }));
      setContributing(null);
      showToast('Contribution logged (Demo)', 'success');
      return;
    }

    if (!user) return;
    await contributeToGoal(user.uid, contributing, addMinor);
    await refreshAll();
    setContributing(null);
    showToast('Contribution recorded', 'success', 'Goal progress updated manually (no bank transfer initiated).');
  };

  const handleDelete = async () => {
    if (!deleting) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        savingsGoals: prev.savingsGoals.filter((g) => g.id !== deleting.id),
      }));
      setDeleting(null);
      showToast('Goal deleted (Demo)', 'success');
      return;
    }
    if (!user) return;
    await deleteSavingsGoal(user.uid, deleting.id);
    await refreshAll();
    setDeleting(null);
    showToast('Goal deleted', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Savings Goals
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Track emergency funds, equipment upgrades, holidays, and major milestones.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Savings Goal
        </button>
      </div>

      {savingsGoals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-6 w-6" />}
          title="No savings goals yet"
          description="Define a savings target like an Emergency Fund, New Laptop, or Holiday and log contributions manually."
          actionLabel="Create First Goal"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {savingsGoals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.savedMinor / goal.targetMinor) * 100));
            const remaining = Math.max(0, goal.targetMinor - goal.savedMinor);
            const estDate = estimateGoalCompletionDate(goal, recentMonthlySavingsMinor);

            return (
              <div
                key={goal.id}
                className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 space-y-4 bg-gradient-to-br from-emerald-50/50 via-white to-white dark:from-[#0C2B3B]/80 dark:via-[#151D3D]/95 dark:to-[#12193A]/95 border-emerald-200/70 dark:border-[#00D6B3]/20 min-w-0"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF] break-words">
                      {goal.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                      Target Date: {formatDateDisplay(goal.targetDate, dateFmt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setContributing(goal);
                        setContribAmount('1000');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#00D6B3]/30 bg-[#00D6B3]/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-[#00D6B3] hover:bg-[#00D6B3]/25 transition-colors"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Contribute
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(goal)}
                      aria-label={`Edit ${goal.name}`}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(goal)}
                      aria-label={`Delete ${goal.name}`}
                      className="p-1.5 rounded-lg text-[#FF5D83] hover:bg-[#FF5D83]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {goal.description && (
                  <p className="text-xs text-slate-600 dark:text-[#9AA9C8]">{goal.description}</p>
                )}

                <div>
                  <div className="flex justify-between text-xs mb-2 gap-2">
                    <span className="font-mono font-semibold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                      {formatMoney(goal.savedMinor, goal.currency, numFmt)} saved of{' '}
                      {formatMoney(goal.targetMinor, goal.currency, numFmt)}
                    </span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-[#00D6B3] tabular-nums shrink-0">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-[#080D24] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-500 dark:text-[#9AA9C8]">
                  <span className="font-mono tabular-nums">
                    Remaining: {formatMoney(remaining, goal.currency, numFmt)}
                  </span>
                  <span>
                    {estDate === 'Achieved'
                      ? 'Goal achieved'
                      : estDate
                      ? `Est. completion: ${formatDateDisplay(estDate, dateFmt)}`
                      : 'Est. completion: Log income & savings to forecast'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Goal Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Savings Goal' : 'Create Savings Goal'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Goal Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Emergency Fund, Holiday, New Laptop"
              className={fieldCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Target Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Currently Saved ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={savedInput}
                onChange={(e) => setSavedInput(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Target Date
              </label>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className={fieldCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={fieldCls}
            />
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
              className="rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Update Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribution Modal */}
      <Modal
        open={Boolean(contributing)}
        onClose={() => setContributing(null)}
        title={`Add Contribution — ${contributing?.name || ''}`}
        subtitle="Logs progress toward your goal without initiating any automated bank transfer."
        maxWidth="md"
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Contribution Amount ({contributing?.currency || currency})
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              className={`${fieldCls} tabular-nums`}
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setContributing(null)}
              className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#F5F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95"
            >
              Log Contribution
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Delete Savings Goal?"
        description={`Delete "${deleting?.name}"?`}
        confirmLabel="Delete Goal"
        danger
      />
    </div>
  );
}
