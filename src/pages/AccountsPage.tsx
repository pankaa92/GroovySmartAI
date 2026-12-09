import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowLeftRight,
  Edit2,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { EmptyState } from '../components/shared/EmptyState';
import { Modal } from '../components/shared/Modal';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { ACCOUNT_COLORS, ACCOUNT_TYPES, CURRENCIES } from '../lib/constants';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../lib/money';
import {
  createAccount,
  deleteAccountSafely,
  makeId,
  updateAccount,
} from '../services/financeService';
import type { Account, AccountType, CurrencyCode } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function AccountsPage() {
  const { user, isDemoMode } = useAuth();
  const { accounts, transactions, profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('savings');
  const [institution, setInstitution] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [balanceInput, setBalanceInput] = useState('0');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [migrateToId, setMigrateToId] = useState('');
  const [deletingBusy, setDeletingBusy] = useState(false);

  const numFmt = profile?.numberFormat || 'en-IN';
  const defaultCur = profile?.currency || 'INR';

  const txCountByAccount = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      map.set(tx.accountId, (map.get(tx.accountId) ?? 0) + 1);
      if (tx.toAccountId) map.set(tx.toAccountId, (map.get(tx.toAccountId) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('savings');
    setInstitution('');
    setCurrency(defaultCur);
    setBalanceInput('0');
    setColor(ACCOUNT_COLORS[0]);
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setInstitution(acc.institutionName);
    setCurrency(acc.currency);
    setBalanceInput(String(fromMinorUnits(acc.currentBalanceMinor, acc.currency)));
    setColor(acc.color);
    setNotes(acc.notes);
    setFormOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const minor = toMinorUnits(balanceInput || '0', currency);

    try {
      if (isDemoMode) {
        if (editing) {
          setDemoState((prev) => ({
            ...prev,
            accounts: prev.accounts.map((a) =>
              a.id === editing.id
                ? {
                    ...a,
                    name: name.trim(),
                    type,
                    institutionName: institution.trim(),
                    currency,
                    currentBalanceMinor: minor,
                    color,
                    notes: notes.trim(),
                  }
                : a
            ),
          }));
        } else {
          const newAcc: Account = {
            id: makeId('acc'),
            uid: 'demo_sandbox_user',
            name: name.trim(),
            type,
            institutionName: institution.trim(),
            currency,
            openingBalanceMinor: minor,
            currentBalanceMinor: minor,
            color,
            notes: notes.trim(),
            isArchived: false,
          };
          setDemoState((prev) => ({ ...prev, accounts: [...prev.accounts, newAcc] }));
        }
        showToast(editing ? 'Account updated (Demo)' : 'Account created (Demo)', 'success');
        setFormOpen(false);
        return;
      }

      if (!user) return;
      if (editing) {
        await updateAccount(user.uid, editing.id, {
          name: name.trim(),
          type,
          institutionName: institution.trim(),
          currency,
          currentBalanceMinor: minor,
          color,
          notes: notes.trim(),
        });
        showToast('Account updated', 'success');
      } else {
        await createAccount(user.uid, {
          id: makeId('acc'),
          uid: user.uid,
          name: name.trim(),
          type,
          institutionName: institution.trim(),
          currency,
          openingBalanceMinor: minor,
          currentBalanceMinor: minor,
          color,
          notes: notes.trim(),
          isArchived: false,
        });
        showToast('Account created', 'success');
      }
      await refreshAll();
      setFormOpen(false);
    } catch (err) {
      showToast('Failed to save account', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (acc: Account) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === acc.id ? { ...a, isArchived: !a.isArchived } : a
        ),
      }));
      showToast(acc.isArchived ? 'Account restored' : 'Account archived', 'success');
      return;
    }
    if (!user) return;
    await updateAccount(user.uid, acc.id, { isArchived: !acc.isArchived });
    await refreshAll();
    showToast(acc.isArchived ? 'Account restored' : 'Account archived', 'success');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const hasLinked = (txCountByAccount.get(deleteTarget.id) ?? 0) > 0;
    if (hasLinked && !migrateToId) {
      showToast('Select a destination account', 'error', 'Choose an account to migrate linked transactions to, or archive instead.');
      return;
    }
    setDeletingBusy(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          transactions: hasLinked
            ? prev.transactions.map((t) => ({
                ...t,
                accountId: t.accountId === deleteTarget.id ? migrateToId : t.accountId,
                toAccountId: t.toAccountId === deleteTarget.id ? migrateToId : t.toAccountId,
              }))
            : prev.transactions,
          accounts: prev.accounts.filter((a) => a.id !== deleteTarget.id),
        }));
        showToast('Account deleted (Demo)', 'success');
      } else if (user) {
        await deleteAccountSafely(user.uid, deleteTarget.id, hasLinked ? migrateToId : undefined);
        await refreshAll();
        showToast('Account deleted safely', 'success');
      }
      setDeleteTarget(null);
      setMigrateToId('');
    } catch (err) {
      showToast('Delete failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeletingBusy(false);
    }
  };

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const archivedAccounts = accounts.filter((a) => a.isArchived);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Financial Accounts
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Manage bank accounts, cash, credit cards, wallets, investments, and loans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {activeAccounts.length >= 2 && (
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#19A7FF]/30 bg-[#19A7FF]/10 px-3.5 py-2 text-xs font-semibold text-[#19A7FF] hover:bg-[#19A7FF]/20 transition-colors"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Transfer Money
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity"
          >
            <Plus className="h-4 w-4" />
            Add Account
          </button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No accounts yet"
          description="Add your bank account, cash wallet, credit card, or investment account to start tracking balances."
          actionLabel="Create First Account"
          onAction={openCreate}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {activeAccounts.map((acc) => {
              const txCount = txCountByAccount.get(acc.id) ?? 0;
              return (
                <div
                  key={acc.id}
                  className="gs-card gs-card-hover rounded-2xl p-4 sm:p-5 flex flex-col justify-between min-w-0"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-10 w-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-md"
                          style={{ backgroundColor: acc.color }}
                        >
                          {acc.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
                            {acc.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-[#9AA9C8] truncate">
                            {ACCOUNT_TYPES.find((t) => t.value === acc.type)?.label || acc.type}
                            {acc.institutionName ? ` · ${acc.institutionName}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-lg bg-slate-100 dark:bg-[#0D1530] px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:text-[#9AA9C8]">
                        {acc.currency}
                      </span>
                    </div>

                    <p
                      className={`mt-5 font-mono text-2xl font-bold tabular-nums ${
                        acc.currentBalanceMinor < 0
                          ? 'text-rose-600 dark:text-[#FF5D83]'
                          : 'text-slate-900 dark:text-[#F5F7FF]'
                      }`}
                    >
                      {formatMoney(acc.currentBalanceMinor, acc.currency, numFmt)}
                    </p>
                    {acc.notes && (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-[#9AA9C8] line-clamp-2">
                        {acc.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs">
                    <Link
                      to={`/app/transactions?account=${acc.id}`}
                      className="font-semibold text-[#19A7FF] hover:text-[#00D6B3]"
                    >
                      {txCount} transaction{txCount === 1 ? '' : 's'}
                    </Link>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(acc)}
                        aria-label={`Edit ${acc.name}`}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(acc)}
                        aria-label={`Archive ${acc.name}`}
                        title="Archive account"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(acc);
                          setMigrateToId(activeAccounts.find((a) => a.id !== acc.id)?.id || '');
                        }}
                        aria-label={`Delete ${acc.name}`}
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

          {archivedAccounts.length > 0 && (
            <div className="pt-4">
              <h3 className="font-display text-sm font-bold text-slate-500 dark:text-[#9AA9C8] mb-3">
                Archived Accounts ({archivedAccounts.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {archivedAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="gs-card rounded-xl p-4 flex items-center justify-between gap-3 opacity-80 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">{acc.name}</p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-[#9AA9C8]">
                        {formatMoney(acc.currentBalanceMinor, acc.currency, numFmt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleArchive(acc)}
                      className="rounded-xl border border-slate-300 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Create/Edit Account Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Account' : 'Create Financial Account'}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Account Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. HDFC Savings, Wallet"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Account Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
                className={fieldCls}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Institution Name
              </label>
              <input
                type="text"
                maxLength={80}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Optional"
                className={fieldCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className={fieldCls}
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                {editing ? 'Current Balance' : 'Opening Balance'}
              </label>
              <input
                type="number"
                step="0.01"
                value={balanceInput}
                onChange={(e) => setBalanceInput(e.target.value)}
                className={`${fieldCls} tabular-nums`}
              />
            </div>
          </div>

          {(type === 'credit_card' || type === 'loan') && (
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
              Tip: Enter a negative balance (e.g. -15000) to represent outstanding credit card dues or loan principal owed.
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1.5">
              Account Color
            </label>
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform ${
                    color === c ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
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
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#F5F7FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Safe Delete / Migration Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Remove "${deleteTarget?.name}"`}
        maxWidth="md"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            {(txCountByAccount.get(deleteTarget.id) ?? 0) > 0 ? (
              <>
                <p className="text-slate-600 dark:text-[#9AA9C8]">
                  This account has <strong className="text-slate-900 dark:text-[#F5F7FF]">{txCountByAccount.get(deleteTarget.id)}</strong> linked transaction(s). To protect ledger integrity, you can either archive this account or migrate its transactions to another account before deleting.
                </p>
                {accounts.filter((a) => a.id !== deleteTarget.id).length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#9AA9C8] mb-1">
                      Migrate Linked Transactions To:
                    </label>
                    <select
                      value={migrateToId}
                      onChange={(e) => setMigrateToId(e.target.value)}
                      className={fieldCls}
                    >
                      <option value="">Select destination account</option>
                      {accounts
                        .filter((a) => a.id !== deleteTarget.id)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await handleToggleArchive(deleteTarget);
                      setDeleteTarget(null);
                    }}
                    className="rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]"
                  >
                    Archive Instead
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={!migrateToId || deletingBusy}
                    className="rounded-xl bg-[#FF5D83] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {deletingBusy ? 'Migrating...' : 'Migrate & Delete'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-slate-600 dark:text-[#9AA9C8]">
                  No transactions are linked to this account. Are you sure you want to permanently delete it?
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={deletingBusy}
                    className="rounded-xl bg-[#FF5D83] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                  >
                    {deletingBusy ? 'Deleting...' : 'Delete Account'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <TransactionModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        defaultType="transfer"
      />
    </div>
  );
}
