import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Edit2,
  Eye,
  Plus,
  Receipt,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EmptyState } from '../components/shared/EmptyState';
import { Modal } from '../components/shared/Modal';
import { ReceiptScannerModal } from '../components/transactions/ReceiptScannerModal';
import { TransactionModal } from '../components/transactions/TransactionModal';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { PAYMENT_METHODS, TRANSACTION_TYPES } from '../lib/constants';
import { formatDateDisplay, formatMoney } from '../lib/money';
import { deleteTransactionAtomic, getAccountBalanceDeltas } from '../services/financeService';
import type { Transaction } from '../types/finance';

const filterCtrlCls =
  'w-full min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] px-3 py-2 text-xs text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function TransactionsPage() {
  const [searchParams] = useSearchParams();
  const { user, isDemoMode } = useAuth();
  const {
    accounts,
    categories,
    transactions,
    profile,
    hasMoreTransactions,
    loadingMoreTransactions,
    loadMoreTransactions,
    refreshAll,
    setDemoState,
  } = useFinance();
  const { showToast } = useToast();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterAccount, setFilterAccount] = useState(searchParams.get('account') || 'all');
  const [filterMethod, setFilterMethod] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [ocrPrefill, setOcrPrefill] = useState<{
    title: string;
    merchant: string;
    amount: string;
    transactionDate: string;
    receiptSummary: string;
  } | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null) setSearch(q);
    const acc = searchParams.get('account');
    if (acc !== null) setFilterAccount(acc);
  }, [searchParams]);

  const numFmt = profile?.numberFormat || 'en-IN';
  const dateFmt = profile?.dateFormat || 'DD/MM/YYYY';
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (filterCategory !== 'all' && tx.categoryId !== filterCategory) return false;
        if (filterAccount !== 'all' && tx.accountId !== filterAccount && tx.toAccountId !== filterAccount)
          return false;
        if (filterMethod !== 'all' && tx.paymentMethod !== filterMethod) return false;
        if (filterType !== 'all' && tx.type !== filterType) return false;
        if (startDate && tx.transactionDate < startDate) return false;
        if (endDate && tx.transactionDate > endDate) return false;
        if (q) {
          const hay = `${tx.title} ${tx.merchant} ${tx.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date_asc') return a.transactionDate.localeCompare(b.transactionDate);
        if (sortBy === 'amount_desc') return b.amountMinor - a.amountMinor;
        if (sortBy === 'amount_asc') return a.amountMinor - b.amountMinor;
        return b.transactionDate.localeCompare(a.transactionDate);
      });
  }, [transactions, search, filterCategory, filterAccount, filterMethod, filterType, startDate, endDate, sortBy]);

  const handleDelete = async () => {
    if (!deletingTx) return;
    setDeletingBusy(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => {
          const nextAccounts = prev.accounts.map((a) => ({ ...a }));
          const d = getAccountBalanceDeltas(
            deletingTx.type,
            deletingTx.amountMinor,
            deletingTx.accountId,
            deletingTx.toAccountId
          );
          for (const [id, delta] of d.entries()) {
            const target = nextAccounts.find((a) => a.id === id);
            if (target) target.currentBalanceMinor -= delta;
          }
          return {
            ...prev,
            accounts: nextAccounts,
            transactions: prev.transactions.filter((t) => t.id !== deletingTx.id),
          };
        });
        showToast('Transaction deleted (Demo)', 'success');
      } else if (user) {
        await deleteTransactionAtomic(user.uid, deletingTx);
        await refreshAll();
        showToast('Transaction deleted', 'success');
      }
      setDeletingTx(null);
    } catch (err) {
      showToast('Failed to delete', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
            Transactions Ledger
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
            Showing {filtered.length} of {transactions.length} loaded transactions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#635BFF]/30 bg-[#635BFF]/10 px-3.5 py-2 text-xs font-semibold text-[#635BFF] dark:text-[#C4B5FD] hover:bg-[#635BFF]/20 transition-colors"
          >
            <ScanLine className="h-4 w-4" />
            Scan Receipt
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setOcrPrefill(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity"
          >
            <Plus className="h-4 w-4" />
            Add Cashflow
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="gs-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 dark:text-[#9AA9C8] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, merchant, notes..."
            className={`w-full pl-9 pr-3 ${filterCtrlCls}`}
          />
        </div>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className={filterCtrlCls}
        >
          <option value="all">All Types</option>
          {TRANSACTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className={filterCtrlCls}
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={filterAccount}
          onChange={(e) => setFilterAccount(e.target.value)}
          className={filterCtrlCls}
        >
          <option value="all">All Accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        <select
          value={filterMethod}
          onChange={(e) => setFilterMethod(e.target.value)}
          className={filterCtrlCls}
        >
          <option value="all">All Payment Methods</option>
          {PAYMENT_METHODS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Filter start date"
          className={filterCtrlCls}
        />

        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          aria-label="Filter end date"
          className={filterCtrlCls}
        />

        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-4 w-4 text-slate-400 dark:text-[#9AA9C8] shrink-0" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className={`w-full ${filterCtrlCls}`}
          >
            <option value="date_desc">Date: Newest first</option>
            <option value="date_asc">Date: Oldest first</option>
            <option value="amount_desc">Amount: Highest first</option>
            <option value="amount_asc">Amount: Lowest first</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title="No matching transactions"
          description="Try clearing filters or record a new transaction."
          actionLabel="+ Add Cashflow"
          onAction={() => {
            setEditingTx(null);
            setModalOpen(true);
          }}
        />
      ) : (
        <div className="gs-card rounded-2xl overflow-hidden">
          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-200/70 dark:divide-white/5">
            {filtered.map((tx) => {
              const cat = catMap.get(tx.categoryId);
              const acc = accMap.get(tx.accountId);
              const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
              const isPlus = tx.type === 'income' || tx.type === 'refund';
              return (
                <div key={tx.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] truncate">
                        {tx.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#9AA9C8] capitalize truncate">
                        {formatDateDisplay(tx.transactionDate, dateFmt)} · {cat?.name || tx.categoryId}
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
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#9AA9C8]">
                    <span className="truncate">
                      {acc?.name || tx.accountId}
                      {toAcc ? ` → ${toAcc.name}` : ''}
                      {' · '}
                      <span className="capitalize">{tx.paymentMethod.replace('_', ' ')}</span>
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewingTx(tx)}
                        aria-label="View details"
                        className="p-2 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTx(tx);
                          setOcrPrefill(null);
                          setModalOpen(true);
                        }}
                        aria-label="Edit transaction"
                        className="p-2 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTx(tx)}
                        aria-label="Delete transaction"
                        className="p-2 rounded-lg text-[#FF5D83] hover:bg-[#FF5D83]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table — preserved unchanged */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530]/80 text-slate-500 dark:text-[#9AA9C8]">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Date</th>
                  <th className="px-4 py-3.5 font-semibold">Title &amp; Merchant</th>
                  <th className="px-4 py-3.5 font-semibold">Category</th>
                  <th className="px-4 py-3.5 font-semibold">Account</th>
                  <th className="px-4 py-3.5 font-semibold">Method</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                {filtered.map((tx) => {
                  const cat = catMap.get(tx.categoryId);
                  const acc = accMap.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : undefined;
                  const isPlus = tx.type === 'income' || tx.type === 'refund';
                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-slate-600 dark:text-[#9AA9C8] tabular-nums">
                        {formatDateDisplay(tx.transactionDate, dateFmt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-[#F5F7FF]">{tx.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#9AA9C8] capitalize">
                          {tx.merchant ? `${tx.merchant} · ` : ''}
                          {tx.type.replace('_', ' ')}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 dark:text-[#F5F7FF]">
                        {cat?.name || tx.categoryId}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-700 dark:text-[#9AA9C8]">
                        {acc?.name || tx.accountId}
                        {toAcc ? ` → ${toAcc.name}` : ''}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap capitalize text-slate-600 dark:text-[#9AA9C8]">
                        {tx.paymentMethod.replace('_', ' ')}
                      </td>
                      <td
                        className={`px-4 py-3.5 whitespace-nowrap text-right font-mono font-bold tabular-nums ${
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
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingTx(tx)}
                            aria-label="View details"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setOcrPrefill(null);
                              setModalOpen(true);
                            }}
                            aria-label="Edit transaction"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/10"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            aria-label="Delete transaction"
                            className="p-1.5 rounded-lg text-[#FF5D83] hover:bg-[#FF5D83]/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {hasMoreTransactions && (
            <div className="border-t border-slate-200 dark:border-white/10 p-4 text-center">
              <button
                type="button"
                onClick={loadMoreTransactions}
                disabled={loadingMoreTransactions}
                className="rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
              >
                {loadingMoreTransactions ? 'Loading...' : 'Load Older Transactions'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(viewingTx)}
        onClose={() => setViewingTx(null)}
        title={viewingTx?.title || 'Transaction Details'}
        maxWidth="md"
      >
        {viewingTx && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Amount</span>
              <span className="font-mono font-bold text-sm text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                {formatMoney(viewingTx.amountMinor, viewingTx.currency, numFmt)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Type</span>
              <span className="capitalize font-medium text-slate-900 dark:text-[#F5F7FF]">
                {viewingTx.type.replace('_', ' ')}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Date</span>
              <span className="text-slate-900 dark:text-[#F5F7FF]">
                {formatDateDisplay(viewingTx.transactionDate, dateFmt)}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Account</span>
              <span className="text-slate-900 dark:text-[#F5F7FF]">
                {accMap.get(viewingTx.accountId)?.name || viewingTx.accountId}
                {viewingTx.toAccountId
                  ? ` → ${accMap.get(viewingTx.toAccountId)?.name || viewingTx.toAccountId}`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Category</span>
              <span className="text-slate-900 dark:text-[#F5F7FF]">
                {catMap.get(viewingTx.categoryId)?.name || viewingTx.categoryId}
              </span>
            </div>
            {viewingTx.type === 'loan_repayment' && (
              <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
                <span className="text-slate-500 dark:text-[#9AA9C8]">Principal / Interest</span>
                <span className="font-mono text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                  {formatMoney(viewingTx.principalMinor || 0, viewingTx.currency, numFmt)} /{' '}
                  {formatMoney(viewingTx.interestMinor || 0, viewingTx.currency, numFmt)}
                </span>
              </div>
            )}
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Merchant</span>
              <span className="text-slate-900 dark:text-[#F5F7FF]">{viewingTx.merchant || '—'}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-200/70 dark:border-white/10">
              <span className="text-slate-500 dark:text-[#9AA9C8]">Source</span>
              <span className="uppercase text-slate-900 dark:text-[#F5F7FF]">{viewingTx.source}</span>
            </div>
            {viewingTx.description && (
              <div className="pt-1">
                <p className="text-slate-500 dark:text-[#9AA9C8] mb-1">Notes</p>
                <p className="text-slate-800 dark:text-[#F5F7FF]">{viewingTx.description}</p>
              </div>
            )}
            {viewingTx.receiptSummary && (
              <div className="pt-1">
                <p className="text-slate-500 dark:text-[#9AA9C8] mb-1">Receipt OCR Extract</p>
                <p className="rounded-xl bg-slate-50 dark:bg-[#0D1530] border border-slate-200 dark:border-white/10 p-3 font-mono text-[11px] text-slate-600 dark:text-[#9AA9C8]">
                  {viewingTx.receiptSummary}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      <TransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
          setOcrPrefill(null);
        }}
        editingTx={editingTx}
        prefillFromOcr={ocrPrefill}
      />

      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onUseResult={(res) => {
          setEditingTx(null);
          setOcrPrefill(res);
          setModalOpen(true);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleDelete}
        title="Delete Transaction?"
        description={`Deleting "${deletingTx?.title}" will reverse its balance impact on the linked account(s).`}
        confirmLabel="Delete Transaction"
        danger
        loading={deletingBusy}
      />
    </div>
  );
}
