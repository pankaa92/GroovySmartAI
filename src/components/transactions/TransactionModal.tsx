import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Landmark, Plus, ScanLine, X } from 'lucide-react';
import { Modal } from '../shared/Modal';
import { ReceiptScannerModal } from './ReceiptScannerModal';
import { ACCOUNT_COLORS, ACCOUNT_TYPES, PAYMENT_METHODS, TRANSACTION_TYPES } from '../../lib/constants';
import { fromMinorUnits, todayIsoDate, toMinorUnits } from '../../lib/money';
import { useAuth } from '../../contexts/AuthContext';
import { useFinance } from '../../contexts/FinanceContext';
import { useToast } from '../../contexts/ToastContext';
import {
  createAccount,
  createTransactionAtomic,
  getAccountBalanceDeltas,
  makeId,
  updateTransactionAtomic,
} from '../../services/financeService';
import type {
  Account,
  AccountType,
  Category,
  CurrencyCode,
  PaymentMethod,
  Transaction,
  TransactionSource,
  TransactionType,
} from '../../types/finance';

const txSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120, 'Max 120 characters'),
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  type: z.enum(['income', 'expense', 'transfer', 'refund', 'investment', 'loan_repayment']),
  categoryId: z.string().min(1, 'Category is required'),
  accountId: z.string().min(1, 'Account is required'),
  toAccountId: z.string().optional(),
  principal: z.coerce.number().min(0).optional(),
  interest: z.coerce.number().min(0).optional(),
  transactionDate: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, 'Valid date required'),
  paymentMethod: z.enum(['cash', 'upi', 'debit_card', 'credit_card', 'bank_transfer', 'wallet', 'other']),
  merchant: z.string().max(80).optional(),
  description: z.string().max(400).optional(),
  receiptSummary: z.string().max(500).optional(),
});

type TxFormValues = z.infer<typeof txSchema>;

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editingTx?: Transaction | null;
  defaultType?: TransactionType;
  defaultDate?: string;
  prefillFromOcr?: {
    title: string;
    merchant: string;
    amount: string;
    transactionDate: string;
    receiptSummary: string;
  } | null;
}

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

function findDefaultCategoryId(type: TransactionType, categories: Category[]): string {
  if (type === 'income') {
    const salaryCat = categories.find(
      (c) => c.id === 'cat_salary' || c.name.toLowerCase().includes('salary')
    );
    if (salaryCat) return salaryCat.id;
  }
  const kind =
    type === 'income' || type === 'refund'
      ? 'income'
      : type === 'transfer'
        ? 'transfer'
        : type === 'investment'
          ? 'investment'
          : type === 'loan_repayment'
            ? 'loan'
            : 'expense';
  return (
    categories.find((c) => c.kind === kind)?.id ||
    categories[0]?.id ||
    ''
  );
}

function Req() {
  return (
    <span className="text-[#FF5D83] ml-0.5 font-semibold" aria-hidden="true">
      *
    </span>
  );
}

const QUICK_ACCOUNT_PRESETS: { label: string; name: string; type: AccountType }[] = [
  { label: 'Savings Bank', name: 'Savings Bank Account', type: 'savings' },
  { label: 'Checking / Current', name: 'Checking Account', type: 'current' },
  { label: 'Credit Card', name: 'Credit Card', type: 'credit_card' },
  { label: 'Cash Wallet', name: 'Cash Wallet', type: 'cash' },
  { label: 'UPI / Wallet', name: 'UPI / Digital Wallet', type: 'wallet' },
  { label: 'Custom Account', name: '', type: 'other' },
];

export function TransactionModal({
  open,
  onClose,
  editingTx,
  defaultType = 'income',
  defaultDate,
  prefillFromOcr,
}: TransactionModalProps) {
  const { user, isDemoMode } = useAuth();
  const { accounts, categories, profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [source, setSource] = useState<TransactionSource>('manual');

  const [quickAccountOpen, setQuickAccountOpen] = useState(false);
  const [quickTargetField, setQuickTargetField] = useState<'accountId' | 'toAccountId'>('accountId');
  const [quickName, setQuickName] = useState('');
  const [quickType, setQuickType] = useState<AccountType>('savings');
  const [quickInstitution, setQuickInstitution] = useState('');
  const [quickOpeningBalance, setQuickOpeningBalance] = useState('0');
  const [quickSaving, setQuickSaving] = useState(false);

  const orderedCategories = useMemo(() => {
    const rank = (c: Category) => {
      if (c.id === 'cat_salary' || c.name.toLowerCase().includes('salary')) return 0;
      if (c.kind === 'income') return 1;
      if (c.kind === 'expense') return 2;
      if (c.kind === 'investment') return 3;
      if (c.kind === 'loan') return 4;
      return 5;
    };
    return [...categories].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }, [categories]);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived),
    [accounts]
  );
  const defaultAccountId = activeAccounts[0]?.id || '';
  const defaultCategoryId = useMemo(
    () => findDefaultCategoryId(defaultType, orderedCategories),
    [orderedCategories, defaultType]
  );

  const currency: CurrencyCode = profile?.currency || activeAccounts[0]?.currency || 'INR';

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TxFormValues>({
    resolver: zodResolver(txSchema) as any,
    defaultValues: {
      title: '',
      amount: 0,
      type: defaultType,
      categoryId: defaultCategoryId,
      accountId: defaultAccountId,
      toAccountId: '',
      principal: 0,
      interest: 0,
      transactionDate: defaultDate || todayIsoDate(),
      paymentMethod: 'upi',
      merchant: '',
      description: '',
      receiptSummary: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setQuickAccountOpen(false);
    if (editingTx) {
      setSource(editingTx.source);
      reset({
        title: editingTx.title,
        amount: fromMinorUnits(editingTx.amountMinor, editingTx.currency),
        type: editingTx.type,
        categoryId: editingTx.categoryId,
        accountId: editingTx.accountId,
        toAccountId: editingTx.toAccountId || '',
        principal: editingTx.principalMinor ? fromMinorUnits(editingTx.principalMinor, editingTx.currency) : 0,
        interest: editingTx.interestMinor ? fromMinorUnits(editingTx.interestMinor, editingTx.currency) : 0,
        transactionDate: editingTx.transactionDate,
        paymentMethod: editingTx.paymentMethod,
        merchant: editingTx.merchant || '',
        description: editingTx.description || '',
        receiptSummary: editingTx.receiptSummary || '',
      });
    } else if (prefillFromOcr) {
      setSource('ocr');
      reset({
        title: prefillFromOcr.title,
        amount: Number(prefillFromOcr.amount) || 0,
        type: 'expense',
        categoryId: findDefaultCategoryId('expense', orderedCategories),
        accountId: defaultAccountId,
        toAccountId: '',
        principal: 0,
        interest: 0,
        transactionDate: prefillFromOcr.transactionDate || todayIsoDate(),
        paymentMethod: 'upi',
        merchant: prefillFromOcr.merchant,
        description: 'Scanned via local receipt OCR',
        receiptSummary: prefillFromOcr.receiptSummary,
      });
    } else {
      setSource('manual');
      reset({
        title: '',
        amount: 0,
        type: defaultType,
        categoryId: findDefaultCategoryId(defaultType, orderedCategories),
        accountId: defaultAccountId,
        toAccountId: activeAccounts[1]?.id || '',
        principal: 0,
        interest: 0,
        transactionDate: defaultDate || todayIsoDate(),
        paymentMethod: 'upi',
        merchant: '',
        description: '',
        receiptSummary: '',
      });
    }
  // Reset form state only when the modal opens or target record/prefill changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTx, prefillFromOcr, defaultType, defaultDate]);

  const txType = watch('type');
  const selectedAccountId = watch('accountId');

  const typeField = register('type');
  const accountIdField = register('accountId');
  const toAccountIdField = register('toAccountId');

  const openQuickAccount = (target: 'accountId' | 'toAccountId') => {
    setQuickTargetField(target);
    setQuickName('');
    setQuickType('savings');
    setQuickInstitution('');
    setQuickOpeningBalance('0');
    setQuickAccountOpen(true);
  };

  const handleQuickCreateAccount = async () => {
    const trimmedName = quickName.trim();
    if (!trimmedName) {
      showToast('Account name required', 'error', 'Enter a bank or custom account name.');
      return;
    }
    const openingMinor = toMinorUnits(quickOpeningBalance || '0', currency);
    const newAccount: Omit<Account, 'createdAt' | 'updatedAt'> = {
      id: makeId('acc'),
      uid: user?.uid || 'demo_sandbox_user',
      name: trimmedName.slice(0, 80),
      type: quickType,
      institutionName: quickInstitution.trim().slice(0, 80),
      currency,
      openingBalanceMinor: openingMinor,
      currentBalanceMinor: openingMinor,
      color: ACCOUNT_COLORS[accounts.length % ACCOUNT_COLORS.length],
      notes: '',
      isArchived: false,
    };

    setQuickSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({ ...prev, accounts: [...prev.accounts, newAccount] }));
      } else if (user) {
        await createAccount(user.uid, newAccount);
        await refreshAll();
      } else {
        return;
      }
      setValue(quickTargetField, newAccount.id, { shouldValidate: true });
      setQuickAccountOpen(false);
      setQuickName('');
      setQuickInstitution('');
      setQuickOpeningBalance('0');
      showToast('Account created', 'success', `${newAccount.name} is now selected.`);
    } catch (err) {
      showToast('Failed to add account', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setQuickSaving(false);
    }
  };

  const onSubmit = async (values: TxFormValues) => {
    const account = accounts.find((a) => a.id === values.accountId);
    const txCurrency: CurrencyCode = account?.currency || currency;
    const amountMinor = toMinorUnits(values.amount, txCurrency);

    if (amountMinor <= 0) {
      showToast('Invalid amount', 'error', 'Amount must be positive.');
      return;
    }

    if (values.type === 'transfer') {
      if (!values.toAccountId || values.toAccountId === values.accountId) {
        showToast('Destination account required', 'error', 'Select a different destination account for transfer.');
        return;
      }
      const destAcc = accounts.find((a) => a.id === values.toAccountId);
      if (destAcc && account && destAcc.currency !== account.currency) {
        showToast(
          'Currency mismatch',
          'error',
          `Cannot transfer directly between ${account.currency} and ${destAcc.currency} without an explicit exchange rate.`
        );
        return;
      }
    }

    let principalMinor: number | undefined;
    let interestMinor: number | undefined;
    if (values.type === 'loan_repayment') {
      principalMinor = toMinorUnits(values.principal || 0, txCurrency);
      interestMinor = toMinorUnits(values.interest || 0, txCurrency);
      if (principalMinor + interestMinor === 0) {
        principalMinor = amountMinor;
      } else if (principalMinor + interestMinor !== amountMinor) {
        showToast(
          'Loan breakdown mismatch',
          'error',
          'Principal + Interest must equal the total repayment amount (or leave both 0).'
        );
        return;
      }
    }

    const payload: Omit<Transaction, 'createdAt' | 'updatedAt'> = {
      id: editingTx?.id || makeId('tx'),
      uid: user?.uid || 'demo_sandbox_user',
      title: values.title.trim(),
      amountMinor,
      currency: txCurrency,
      type: values.type,
      categoryId: values.categoryId,
      accountId: values.accountId,
      toAccountId:
        values.type === 'transfer' || (values.toAccountId && (values.type === 'investment' || values.type === 'loan_repayment'))
          ? values.toAccountId
          : undefined,
      principalMinor,
      interestMinor,
      transactionDate: values.transactionDate,
      paymentMethod: values.paymentMethod as PaymentMethod,
      merchant: (values.merchant || '').trim(),
      description: (values.description || '').trim(),
      source,
      receiptSummary: values.receiptSummary ? values.receiptSummary.trim() : undefined,
      transferGroupId: values.type === 'transfer' ? editingTx?.transferGroupId || makeId('tr') : undefined,
      isReviewed: true,
    };

    if (isDemoMode) {
      setDemoState((prev) => {
        const nextAccounts = prev.accounts.map((a) => ({ ...a }));
        if (editingTx) {
          const oldD = getAccountBalanceDeltas(editingTx.type, editingTx.amountMinor, editingTx.accountId, editingTx.toAccountId);
          for (const [id, d] of oldD.entries()) {
            const target = nextAccounts.find((a) => a.id === id);
            if (target) target.currentBalanceMinor -= d;
          }
        }
        const newD = getAccountBalanceDeltas(payload.type, payload.amountMinor, payload.accountId, payload.toAccountId);
        for (const [id, d] of newD.entries()) {
          const target = nextAccounts.find((a) => a.id === id);
          if (target) target.currentBalanceMinor += d;
        }

        const nextTransactions = editingTx
          ? prev.transactions.map((t) => (t.id === editingTx.id ? payload : t))
          : [payload, ...prev.transactions];

        return { ...prev, accounts: nextAccounts, transactions: nextTransactions };
      });
      showToast(editingTx ? 'Cashflow updated (Demo)' : 'Cashflow added (Demo)', 'success');
      onClose();
      return;
    }

    if (!user) return;
    try {
      if (editingTx) {
        await updateTransactionAtomic(user.uid, editingTx, payload);
        showToast('Cashflow updated', 'success');
      } else {
        await createTransactionAtomic(user.uid, payload);
        showToast('Cashflow recorded', 'success');
      }
      await refreshAll();
      onClose();
    } catch (err) {
      showToast('Failed to save transaction', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editingTx ? 'Edit Cashflow' : 'Add Cashflow'}
        subtitle="Account balances update atomically with every entry."
        maxWidth="xl"
      >
        {activeAccounts.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#FFB547]/30 bg-[#FFB547]/10 p-4 text-sm text-amber-900 dark:text-[#FFB547]">
              Add a bank or custom account below to start recording cashflow.
            </div>
            <div className="rounded-2xl border border-[#00D6B3]/30 bg-slate-50 dark:bg-[#0D1530]/90 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-[#F5F7FF]">
                <Landmark className="h-4 w-4 text-[#00D6B3]" />
                Create Bank or Custom Account
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ACCOUNT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setQuickType(preset.type);
                      if (preset.name) setQuickName(preset.name);
                      else setQuickName('');
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      quickType === preset.type
                        ? 'border-[#00D6B3]/60 bg-[#00D6B3]/15 text-[#00D6B3]'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#9AA9C8] hover:border-[#19A7FF]/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="e.g. HDFC Savings, Axis Credit Card"
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Account Type
                  </label>
                  <select
                    value={quickType}
                    onChange={(e) => setQuickType(e.target.value as AccountType)}
                    className={fieldCls}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Bank / Institution (Optional)
                  </label>
                  <input
                    type="text"
                    value={quickInstitution}
                    onChange={(e) => setQuickInstitution(e.target.value)}
                    placeholder="e.g. SBI, ICICI, Cash"
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Opening Balance ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={quickOpeningBalance}
                    onChange={(e) => setQuickOpeningBalance(e.target.value)}
                    className={`${fieldCls} tabular-nums`}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={quickSaving}
                  onClick={() => {
                    setQuickTargetField('accountId');
                    void handleQuickCreateAccount();
                  }}
                  className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-xs font-semibold text-[#080D24] disabled:opacity-50"
                >
                  {quickSaving ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {!editingTx && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530]/75 px-3.5 py-2.5">
                <span className="text-xs text-slate-600 dark:text-[#9AA9C8]">
                  Have a paper or photo receipt?
                </span>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#635BFF]/15 border border-[#635BFF]/30 px-3 py-1.5 text-xs font-semibold text-[#635BFF] dark:text-[#C4B5FD] hover:bg-[#635BFF]/25 transition-colors self-start sm:self-auto shrink-0"
                >
                  <ScanLine className="h-3.5 w-3.5" />
                  Scan Receipt (OCR)
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Transaction Type<Req />
                </label>
                <select
                  {...typeField}
                  onChange={(e) => {
                    typeField.onChange(e);
                    const nextType = e.target.value as TransactionType;
                    if (!editingTx) {
                      setValue('categoryId', findDefaultCategoryId(nextType, orderedCategories));
                    }
                  }}
                  className={fieldCls}
                >
                  {TRANSACTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Amount ({accounts.find((a) => a.id === selectedAccountId)?.currency || currency})<Req />
                </label>
                <input
                  type="number"
                  step="0.01"
                  {...register('amount')}
                  className={`${fieldCls} tabular-nums`}
                />
                {errors.amount && (
                  <p className="text-xs text-[#FF5D83] mt-1">{errors.amount.message}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Title<Req />
              </label>
              <input
                type="text"
                placeholder="e.g. Salary Credit, Freelance Payout, Grocery Store"
                {...register('title')}
                className={fieldCls}
              />
              {errors.title && <p className="text-xs text-[#FF5D83] mt-1">{errors.title.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8]">
                    {txType === 'transfer' ? 'From Account' : 'Account'}<Req />
                  </label>
                  <button
                    type="button"
                    onClick={() => openQuickAccount('accountId')}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#19A7FF] hover:text-[#00D6B3] transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    Add Bank / Custom
                  </button>
                </div>
                <select
                  {...accountIdField}
                  onChange={(e) => {
                    if (e.target.value === '__add_new__') {
                      openQuickAccount('accountId');
                      return;
                    }
                    accountIdField.onChange(e);
                  }}
                  className={fieldCls}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}{a.institutionName ? ` — ${a.institutionName}` : ''} ({a.currency})
                    </option>
                  ))}
                  <option value="__add_new__">+ Add Bank or Custom Account...</option>
                </select>
              </div>

              {txType === 'transfer' || txType === 'investment' || txType === 'loan_repayment' ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8]">
                      {txType === 'transfer' ? (
                        <>
                          To Account<Req />
                        </>
                      ) : (
                        'Linked Destination Account (Optional)'
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={() => openQuickAccount('toAccountId')}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#19A7FF] hover:text-[#00D6B3] transition-colors"
                    >
                      <Plus className="h-3 w-3" />
                      Add Account
                    </button>
                  </div>
                  <select
                    {...toAccountIdField}
                    onChange={(e) => {
                      if (e.target.value === '__add_new__') {
                        openQuickAccount('toAccountId');
                        return;
                      }
                      toAccountIdField.onChange(e);
                    }}
                    className={fieldCls}
                  >
                    <option value="">None</option>
                    {activeAccounts
                      .filter((a) => a.id !== selectedAccountId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}{a.institutionName ? ` — ${a.institutionName}` : ''} ({a.currency})
                        </option>
                      ))}
                    <option value="__add_new__">+ Add Bank or Custom Account...</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Category<Req />
                  </label>
                  <select {...register('categoryId')} className={fieldCls}>
                    {orderedCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {quickAccountOpen && (
              <div className="rounded-2xl border border-[#19A7FF]/35 bg-slate-50 dark:bg-[#0D1530]/95 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-[#00D6B3]" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      Add Bank or Custom Account
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickAccountOpen(false)}
                    aria-label="Close new account form"
                    className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ACCOUNT_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setQuickType(preset.type);
                        if (preset.name) setQuickName(preset.name);
                        else setQuickName('');
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        quickType === preset.type
                          ? 'border-[#00D6B3]/60 bg-[#00D6B3]/15 text-emerald-700 dark:text-[#00D6B3]'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-[#9AA9C8] hover:border-[#19A7FF]/40'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                      Account Name<Req />
                    </label>
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="e.g. HDFC Savings, Custom Cash Box"
                      className={fieldCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                      Account Type<Req />
                    </label>
                    <select
                      value={quickType}
                      onChange={(e) => setQuickType(e.target.value as AccountType)}
                      className={fieldCls}
                    >
                      {ACCOUNT_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                      Bank / Institution (Optional)
                    </label>
                    <input
                      type="text"
                      value={quickInstitution}
                      onChange={(e) => setQuickInstitution(e.target.value)}
                      placeholder="e.g. HDFC Bank, Chase, Custom"
                      className={fieldCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                      Opening Balance ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={quickOpeningBalance}
                      onChange={(e) => setQuickOpeningBalance(e.target.value)}
                      className={`${fieldCls} tabular-nums`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setQuickAccountOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={quickSaving}
                    onClick={() => void handleQuickCreateAccount()}
                    className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-3.5 py-1.5 text-xs font-semibold text-[#080D24] hover:opacity-95 disabled:opacity-50"
                  >
                    {quickSaving ? 'Saving...' : 'Create & Select Account'}
                  </button>
                </div>
              </div>
            )}

            {(txType === 'transfer' || txType === 'investment' || txType === 'loan_repayment') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Category<Req />
                </label>
                <select {...register('categoryId')} className={fieldCls}>
                  {orderedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {txType === 'loan_repayment' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530]/60 p-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Principal Portion
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    {...register('principal')}
                    className={`${fieldCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Interest Portion
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    {...register('interest')}
                    className={`${fieldCls} tabular-nums`}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Date<Req />
                </label>
                <input type="date" {...register('transactionDate')} className={fieldCls} />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Payment Method<Req />
                </label>
                <select {...register('paymentMethod')} className={fieldCls}>
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.value} value={pm.value}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Merchant / Counterparty
                </label>
                <input
                  type="text"
                  placeholder="Optional"
                  {...register('merchant')}
                  className={fieldCls}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                Notes
              </label>
              <textarea
                rows={2}
                placeholder="Optional memo or breakdown"
                {...register('description')}
                className={fieldCls}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-white/10">
              <span className="text-[11px] text-slate-500 dark:text-[#9AA9C8]">
                <span className="text-[#FF5D83] font-semibold">*</span> Required fields
              </span>
              <div className="flex items-center gap-3 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50 transition-opacity"
                >
                  {isSubmitting ? 'Saving...' : editingTx ? 'Update Cashflow' : 'Save Cashflow'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onUseResult={(res) => {
          setSource('ocr');
          setValue('title', res.title);
          setValue('merchant', res.merchant);
          setValue('amount', Number(res.amount) || 0);
          setValue('transactionDate', res.transactionDate);
          setValue('receiptSummary', res.receiptSummary);
          setValue('description', 'Scanned via local browser OCR');
        }}
      />
    </>
  );
}
