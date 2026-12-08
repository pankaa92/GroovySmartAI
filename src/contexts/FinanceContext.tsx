import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { DocumentSnapshot } from 'firebase/firestore';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { buildDemoDataset } from '../lib/demoData';
import { todayIsoDate } from '../lib/money';
import { isQuotaExceededError } from '../lib/firestoreError';
import {
  fetchUserProfile,
  listSubcollection,
  listTransactionsPage,
} from '../services/financeService';
import type {
  Account,
  AppNotification,
  Budget,
  Category,
  ImportBatch,
  RecurringPayment,
  SavingsGoal,
  Transaction,
  UserProfile,
} from '../types/finance';

interface FinanceContextValue {
  loading: boolean;
  error: string | null;
  quotaExceeded: boolean;
  profile: UserProfile | null;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  hasMoreTransactions: boolean;
  loadingMoreTransactions: boolean;
  budgets: Budget[];
  savingsGoals: SavingsGoal[];
  recurringPayments: RecurringPayment[];
  importBatches: ImportBatch[];
  notifications: AppNotification[];
  refreshAll: () => Promise<void>;
  loadMoreTransactions: () => Promise<void>;
  // Demo-mode mutators (in-memory only, never written to Firestore)
  setDemoState: React.Dispatch<
    React.SetStateAction<{
      profile: UserProfile;
      accounts: Account[];
      categories: Category[];
      transactions: Transaction[];
      budgets: Budget[];
      savingsGoals: SavingsGoal[];
      recurringPayments: RecurringPayment[];
    }>
  >;
}

const FinanceContext = createContext<FinanceContextValue | undefined>(undefined);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { user, authReady, isDemoMode } = useAuth();
  const { setTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txCursor, setTxCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [loadingMoreTransactions, setLoadingMoreTransactions] = useState(false);

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [recurringPayments, setRecurringPayments] = useState<RecurringPayment[]>([]);
  const [importBatches, setImportBatches] = useState<ImportBatch[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [demoState, setDemoState] = useState(() => buildDemoDataset());

  const uid = user?.uid ?? null;
  const emailVerified = Boolean(user?.emailVerified);

  const refreshAll = useCallback(async () => {
    if (isDemoMode) {
      setLoading(false);
      setError(null);
      return;
    }
    if (!authReady || !uid) {
      setProfile(null);
      setAccounts([]);
      setCategories([]);
      setTransactions([]);
      setBudgets([]);
      setSavingsGoals([]);
      setRecurringPayments([]);
      setImportBatches([]);
      setNotifications([]);
      setLoading(false);
      return;
    }
    if (!emailVerified) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setQuotaExceeded(false);

    try {
      const userProfile = await fetchUserProfile(uid);
      setProfile(userProfile);

      if (userProfile?.theme === 'light' || userProfile?.theme === 'dark') {
        setTheme(userProfile.theme);
      }

      if (!userProfile || !userProfile.onboardingCompleted) {
        setLoading(false);
        return;
      }

      const [
        accs,
        cats,
        txPage,
        bgts,
        goals,
        recs,
        imps,
        notifs,
      ] = await Promise.all([
        listSubcollection<Account>(uid, 'accounts', 50),
        listSubcollection<Category>(uid, 'categories', 100),
        listTransactionsPage(uid, 250, null),
        listSubcollection<Budget>(uid, 'budgets', 50),
        listSubcollection<SavingsGoal>(uid, 'savingsGoals', 50),
        listSubcollection<RecurringPayment>(uid, 'recurringPayments', 100),
        listSubcollection<ImportBatch>(uid, 'imports', 30, 'createdAt'),
        listSubcollection<AppNotification>(uid, 'notifications', 30, 'createdAt'),
      ]);

      // Normalize overdue recurring payments client-side for display
      const today = todayIsoDate();
      const normalizedRecs = recs.map((r) =>
        r.status !== 'paid' && r.dueDate < today ? { ...r, status: 'overdue' as const } : r
      );

      setAccounts(accs);
      setCategories(cats);
      setTransactions(txPage.items);
      setTxCursor(txPage.lastDoc);
      setHasMoreTransactions(txPage.hasMore);
      setBudgets(bgts);
      setSavingsGoals(goals);
      setRecurringPayments(normalizedRecs);
      setImportBatches(imps);
      setNotifications(notifs);
    } catch (err) {
      if (isQuotaExceededError(err)) {
        setQuotaExceeded(true);
        setError(
          'Daily free-tier Firestore quota reached. Quota resets daily at midnight Pacific.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load financial data.');
      }
    } finally {
      setLoading(false);
    }
  }, [authReady, uid, emailVerified, isDemoMode, setTheme]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const loadMoreTransactions = useCallback(async () => {
    if (isDemoMode || !uid || !txCursor || !hasMoreTransactions || loadingMoreTransactions) return;
    setLoadingMoreTransactions(true);
    try {
      const page = await listTransactionsPage(uid, 250, txCursor);
      setTransactions((prev) => {
        const merged = [...prev];
        const seen = new Set(prev.map((t) => t.id));
        for (const item of page.items) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged.sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
      });
      setTxCursor(page.lastDoc);
      setHasMoreTransactions(page.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more transactions.');
    } finally {
      setLoadingMoreTransactions(false);
    }
  }, [isDemoMode, uid, txCursor, hasMoreTransactions, loadingMoreTransactions]);

  const value: FinanceContextValue = isDemoMode
    ? {
        loading: false,
        error: null,
        quotaExceeded: false,
        profile: demoState.profile,
        accounts: demoState.accounts,
        categories: demoState.categories,
        transactions: demoState.transactions,
        hasMoreTransactions: false,
        loadingMoreTransactions: false,
        budgets: demoState.budgets,
        savingsGoals: demoState.savingsGoals,
        recurringPayments: demoState.recurringPayments,
        importBatches: [],
        notifications: [],
        refreshAll: async () => {},
        loadMoreTransactions: async () => {},
        setDemoState,
      }
    : {
        loading,
        error,
        quotaExceeded,
        profile,
        accounts,
        categories,
        transactions,
        hasMoreTransactions,
        loadingMoreTransactions,
        budgets,
        savingsGoals,
        recurringPayments,
        importBatches,
        notifications,
        refreshAll,
        loadMoreTransactions,
        setDemoState,
      };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
