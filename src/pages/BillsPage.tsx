import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Edit2, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EmptyState } from '../components/shared/EmptyState';
import { Modal } from '../components/shared/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { computeMonthlyRecurringTotalMinor } from '../lib/calculations';
import { advanceRecurringDueDate, formatDateDisplay, formatMoney, fromMinorUnits, todayIsoDate, toMinorUnits } from '../lib/money';
import {
  deleteRecurringPayment,
  makeId,
  markRecurringPaid,
  saveRecurringPayment,
} from '../services/financeService';
import type { RecurringFrequency, RecurringPayment, RecurringStatus } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function BillsPage() {
  const { user, isDemoMode } = useAuth();
  const { recurringPayments, categories, accounts, profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();

  const [filter, setFilter] = useState<'all' | 'upcoming' | 'paid' | 'overdue'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringPayment | null>(null);
  const [payingTarget, setPayingTarget] = useState<RecurringPayment | null>(null);
  const [recordTxOnPay, setRecordTxOnPay] = useState(true);
  const [deleting, setDeleting] = useState<RecurringPayment | null>(null);

  const [name, setName] = useState('');
  const [amountInput, setAmountInput] = useState('999');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [dueDate, setDueDate] = useState(todayIsoDate());
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [status, setStatus] = useState<RecurringStatus>('upcoming');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const monthlyRecurringTotal = useMemo(
    () => computeMonthlyRecurringTotalMinor(recurringPayments, currency),
    [recurringPayments, currency]
  );

  const filtered = useMemo(() => {
    return recurringPayments
      .filter((p) => (filter === 'all' ? true : p.status === filter))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [recurringPayments, filter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setAmountInput('999');
    setCategoryId(categories.find((c) => c.id === 'cat_utilities' || c.kind === 'expense')?.id || categories[0]?.id || '');
    setAccountId(accounts.find((a) => !a.isArchived)?.id || '');
    setDueDate(todayIsoDate());
    setFrequency('monthly');
    setStatus('upcoming');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (p: RecurringPayment) => {
    setEditing(p);
    setName(p.name);
    setAmountInput(String(fromMinorUnits(p.amountMinor, p.currency)));
    setCategoryId(p.categoryId);
    setAccountId(p.accountId);
    setDueDate(p.dueDate);
    setFrequency(p.frequency);
    setStatus(p.status);
    setNotes(p.notes);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = toMinorUnits(amountInput, currency);
    if (amountMinor <= 0) {
      showToast('Amount must be positive', 'error');
      return;
    }

    const payload: Omit<RecurringPayment, 'createdAt' | 'updatedAt'> = {
      id: editing?.id || makeId('bill'),
      uid: user?.uid || 'demo_sandbox_user',
      name: name.trim(),
      amountMinor,
      currency,
      categoryId: categoryId || categories[0]?.id || 'cat_utilities',
      accountId,
      dueDate,
      frequency,
      status,
      lastPaidDate: editing?.lastPaidDate || '',
      notes: notes.trim(),
    };

    setSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          recurringPayments: editing
            ? prev.recurringPayments.map((r) => (r.id === editing.id ? payload : r))
            : [...prev.recurringPayments, payload],
        }));
        showToast(editing ? 'Bill updated (Demo)' : 'Bill added (Demo)', 'success');
        setModalOpen(false);
        return;
      }
      if (!user) return;
      await saveRecurringPayment(user.uid, payload, Boolean(editing));
      await refreshAll();
      showToast(editing ? 'Bill updated' : 'Bill added', 'success');
      setModalOpen(false);
    } catch (err) {
      showToast('Failed to save bill', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!payingTarget) return;
    const today = todayIsoDate();
    const nextDue = advanceRecurringDueDate(payingTarget.dueDate, payingTarget.frequency);

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.map((r) =>
          r.id === payingTarget.id
            ? { ...r, status: 'paid', lastPaidDate: today, dueDate: nextDue }
            : r
        ),
      }));
      setPayingTarget(null);
      showToast('Marked as paid (Demo)', 'success');
      return;
    }

    if (!user) return;
    await markRecurringPaid(user.uid, payingTarget, recordTxOnPay && Boolean(payingTarget.accountId));
    await refreshAll();
    setPayingTarget(null);
    showToast('Bill marked as paid', 'success', `Next due date scheduled for ${nextDue}.`);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.filter((r) => r.id !== deleting.id),
      }));
      setDeleting(null);
      showToast('Bill deleted (Demo)', 'success');
      return;
    }
    if (!user) return;
    await deleteRecurringPayment(user.uid, deleting.id);
    await refreshAll();
    setDeleting(null);
    showToast('Bill removed', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Bills &amp; Subscriptions
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Estimated monthly recurring commitment:{' '}
            <span className="font-mono font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
              {formatMoney(monthlyRecurringTotal, currency, numFmt)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add Bill / Subscription
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap max-w-full gap-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0D1530]/90 p-1">
        {(['all', 'upcoming', 'overdue', 'paid'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg capitalize transition-all ${
              filter === tab
                ? 'bg-gradient-to-r from-[#19A7FF] to-[#635BFF] text-white shadow-sm'
                : 'text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="No bills in this view"
          description="Track rent, electricity, broadband, insurance, EMIs, and streaming subscriptions to see in-app due reminders."
          actionLabel="Add First Bill"
          onAction={openCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((bill) => {
            const cat = catMap.get(bill.categoryId);
            return (
              <div
                key={bill.id}
                className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
                        {bill.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-[#9AA9C8] capitalize">
                        {cat?.name || 'Bill'} · {bill.frequency}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        bill.status === 'overdue'
                          ? 'text-rose-600 dark:text-[#FF5D83]'
                          : bill.status === 'paid'
                          ? 'text-emerald-600 dark:text-[#00D6B3]'
                          : 'text-amber-600 dark:text-[#FFB547]'
                      }`}
                    >
                      {bill.status}
                    </span>
                  </div>

                  <p className="mt-4 font-mono text-xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                    {formatMoney(bill.amountMinor, bill.currency, numFmt)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA9C8]">
                    Due: {formatDateDisplay(bill.dueDate, dateFmt)}
                    {bill.lastPaidDate ? ` · Last paid ${formatDateDisplay(bill.lastPaidDate, dateFmt)}` : ''}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setPayingTarget(bill)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D6B3]/30 bg-[#00D6B3]/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-[#00D6B3] hover:bg-[#00D6B3]/25 transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Paid
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(bill)}
                      aria-label={`Edit ${bill.name}`}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(bill)}
                      aria-label={`Delete ${bill.name}`}
                      className="p-1.5 rounded-lg text-[#FF5D83] hover:bg-[#FF5D83]/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Bill Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Recurring Bill' : 'Add Bill or Subscription'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Bill Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Internet, Rent, Electricity"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Category
              </label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldCls}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Payment Account
              </label>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={fieldCls}>
                <option value="">None linked</option>
                {accounts.filter((a) => !a.isArchived).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Frequency
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className={fieldCls}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Next Due Date
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RecurringStatus)}
                className={fieldCls}
              >
                <option value="upcoming">Upcoming</option>
                <option value="overdue">Overdue</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Update Bill' : 'Save Bill'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Mark Paid Modal */}
      <Modal
        open={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        title={`Mark "${payingTarget?.name}" Paid`}
        maxWidth="md"
      >
        {payingTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 dark:text-[#9AA9C8]">
              Confirming payment will mark this cycle as paid and advance the next due date automatically.
            </p>
            {payingTarget.accountId && (
              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-[#F5F7FF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={recordTxOnPay}
                  onChange={(e) => setRecordTxOnPay(e.target.checked)}
                  className="accent-[#00D6B3]"
                />
                <span>
                  Also record an expense transaction of{' '}
                  <strong>{formatMoney(payingTarget.amountMinor, payingTarget.currency, numFmt)}</strong>
                </span>
              </label>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPayingTarget(null)}
                className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleMarkPaid}
                className="rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-4 py-2 text-xs font-semibold text-[#080D24] hover:opacity-95"
              >
                Confirm Payment
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Remove Recurring Bill?"
        description={`Delete "${deleting?.name}" from your recurring schedule?`}
        confirmLabel="Remove"
        danger
      />
    </div>
  );
}
