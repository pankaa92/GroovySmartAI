import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { deleteUser } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { DEFAULT_CATEGORIES } from '../lib/constants';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import { advanceRecurringDueDate, todayIsoDate } from '../lib/money';
import type {
  Account,
  AppNotification,
  Budget,
  Category,
  ImportBatch,
  RecurringPayment,
  SavingsGoal,
  Transaction,
  TransactionType,
  UserProfile,
} from '../types/finance';

export function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function getAccountBalanceDeltas(
  type: TransactionType,
  amountMinor: number,
  accountId: string,
  toAccountId?: string
): Map<string, number> {
  const deltas = new Map<string, number>();
  const add = (id: string, delta: number) => {
    deltas.set(id, (deltas.get(id) ?? 0) + delta);
  };

  switch (type) {
    case 'income':
    case 'refund':
      add(accountId, amountMinor);
      break;
    case 'expense':
    case 'investment':
    case 'loan_repayment':
      add(accountId, -amountMinor);
      if (toAccountId) {
        add(toAccountId, amountMinor);
      }
      break;
    case 'transfer':
      add(accountId, -amountMinor);
      if (toAccountId) {
        add(toAccountId, amountMinor);
      }
      break;
  }
  return deltas;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function completeOnboarding(
  profileInput: Omit<UserProfile, 'createdAt' | 'updatedAt'>,
  openingAccount?: Omit<Account, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const uid = profileInput.uid;
  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);

    if (existingSnap.exists()) {
      const updatePayload: Record<string, unknown> = {
        displayName: profileInput.displayName.slice(0, 80),
        currency: profileInput.currency,
        timezone: profileInput.timezone.slice(0, 64),
        theme: profileInput.theme,
        dateFormat: profileInput.dateFormat,
        numberFormat: profileInput.numberFormat,
        defaultBudgetThreshold: profileInput.defaultBudgetThreshold,
        onboardingCompleted: true,
        updatedAt: serverTimestamp(),
      };
      if (profileInput.photoUrl) {
        updatePayload.photoUrl = profileInput.photoUrl.slice(0, 500);
      }
      await updateDoc(userRef, updatePayload);
    } else {
      const cleanProfile: Record<string, unknown> = {
        uid,
        displayName: profileInput.displayName.slice(0, 80),
        email: profileInput.email.slice(0, 160),
        currency: profileInput.currency,
        timezone: profileInput.timezone.slice(0, 64),
        theme: profileInput.theme,
        dateFormat: profileInput.dateFormat,
        numberFormat: profileInput.numberFormat,
        defaultBudgetThreshold: profileInput.defaultBudgetThreshold,
        onboardingCompleted: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (profileInput.photoUrl) {
        cleanProfile.photoUrl = profileInput.photoUrl.slice(0, 500);
      }
      await setDoc(userRef, cleanProfile);
    }

    // Seed default categories once if empty (must filter by uid for Pillar 8 list rule,
    // and chunk <= 8 writes per batch to stay under Firestore's 10 existsAfter rule limit)
    const existingCats = await getDocs(
      query(collection(db, 'users', uid, 'categories'), where('uid', '==', uid), limit(1))
    );
    if (existingCats.empty) {
      const chunkSize = 8;
      for (let i = 0; i < DEFAULT_CATEGORIES.length; i += chunkSize) {
        const batch = writeBatch(db);
        for (const cat of DEFAULT_CATEGORIES.slice(i, i + chunkSize)) {
          const catRef = doc(db, 'users', uid, 'categories', cat.id);
          batch.set(catRef, {
            id: cat.id,
            uid,
            name: cat.name,
            kind: cat.kind,
            color: cat.color,
            icon: cat.icon,
            isDefault: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }

    if (openingAccount) {
      const accRef = doc(db, 'users', uid, 'accounts', openingAccount.id);
      await setDoc(accRef, {
        ...openingAccount,
        name: openingAccount.name.slice(0, 80),
        institutionName: openingAccount.institutionName.slice(0, 80),
        notes: openingAccount.notes.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'photoUrl'
      | 'currency'
      | 'timezone'
      | 'theme'
      | 'dateFormat'
      | 'numberFormat'
      | 'defaultBudgetThreshold'
      | 'onboardingCompleted'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function toSortableMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof value === 'number') return value;
  return 0;
}

export async function listSubcollection<T>(
  uid: string,
  subcollectionName: string,
  maxItems = 100,
  orderField?: string
): Promise<T[]> {
  const path = `users/${uid}/${subcollectionName}`;
  try {
    const colRef = collection(db, 'users', uid, subcollectionName);
    const q = query(colRef, where('uid', '==', uid), limit(maxItems));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as T);
    if (orderField) {
      items.sort((a, b) => {
        const av = (a as Record<string, unknown>)[orderField];
        const bv = (b as Record<string, unknown>)[orderField];
        if (typeof av === 'string' && typeof bv === 'string') {
          return bv.localeCompare(av);
        }
        return toSortableMillis(bv) - toSortableMillis(av);
      });
    }
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listTransactionsPage(
  uid: string,
  pageSize = 250,
  cursor?: DocumentSnapshot | null
): Promise<{ items: Transaction[]; lastDoc: DocumentSnapshot | null; hasMore: boolean }> {
  const path = `users/${uid}/transactions`;
  try {
    const colRef = collection(db, 'users', uid, 'transactions');
    const q = cursor
      ? query(colRef, where('uid', '==', uid), startAfter(cursor), limit(pageSize))
      : query(colRef, where('uid', '==', uid), limit(pageSize));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => d.data() as Transaction)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
    const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    return {
      items,
      lastDoc,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAccount(uid: string, account: Omit<Account, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `users/${uid}/accounts/${account.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'accounts', account.id), {
      ...account,
      name: account.name.slice(0, 80),
      institutionName: account.institutionName.slice(0, 80),
      notes: account.notes.slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAccount(
  uid: string,
  accountId: string,
  updates: Partial<
    Pick<
      Account,
      | 'name'
      | 'type'
      | 'institutionName'
      | 'currency'
      | 'openingBalanceMinor'
      | 'currentBalanceMinor'
      | 'color'
      | 'notes'
      | 'isArchived'
    >
  >
): Promise<void> {
  const path = `users/${uid}/accounts/${accountId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'accounts', accountId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAccountSafely(
  uid: string,
  accountId: string,
  migrateToAccountId?: string
): Promise<void> {
  const path = `users/${uid}/accounts/${accountId}`;
  try {
    const txSnap = await getDocs(
      query(collection(db, 'users', uid, 'transactions'), where('uid', '==', uid), limit(500))
    );
    const linked = txSnap.docs.filter((d) => {
      const data = d.data() as Transaction;
      return data.accountId === accountId || data.toAccountId === accountId;
    });

    if (linked.length > 0 && !migrateToAccountId) {
      throw new Error('ACCOUNT_HAS_TRANSACTIONS');
    }

    if (linked.length > 0 && migrateToAccountId) {
      // Max 3 transaction updates per batch (each triggers <= 3 existsAfter rule checks)
      for (let i = 0; i < linked.length; i += 3) {
        const batch = writeBatch(db);
        for (const txDoc of linked.slice(i, i + 3)) {
          const data = txDoc.data() as Transaction;
          const nextUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (data.accountId === accountId) nextUpdates.accountId = migrateToAccountId;
          if (data.toAccountId === accountId) nextUpdates.toAccountId = migrateToAccountId;
          batch.update(txDoc.ref, nextUpdates);
        }
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', uid, 'accounts', accountId));
  } catch (error) {
    if (error instanceof Error && error.message === 'ACCOUNT_HAS_TRANSACTIONS') {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTransactionAtomic(
  uid: string,
  txInput: Omit<Transaction, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/transactions/${txInput.id}`;
  try {
    await runTransaction(db, async (trx) => {
      const deltas = getAccountBalanceDeltas(
        txInput.type,
        txInput.amountMinor,
        txInput.accountId,
        txInput.toAccountId
      );

      const accountSnaps = new Map<string, Account>();
      for (const accId of deltas.keys()) {
        const accRef = doc(db, 'users', uid, 'accounts', accId);
        const snap = await trx.get(accRef);
        if (!snap.exists()) {
          throw new Error(`Account ${accId} not found.`);
        }
        accountSnaps.set(accId, snap.data() as Account);
      }

      const txRef = doc(db, 'users', uid, 'transactions', txInput.id);
      const cleanTx: Record<string, unknown> = {
        id: txInput.id,
        uid,
        title: txInput.title.slice(0, 120),
        amountMinor: Math.round(txInput.amountMinor),
        currency: txInput.currency,
        type: txInput.type,
        categoryId: txInput.categoryId,
        accountId: txInput.accountId,
        transactionDate: txInput.transactionDate,
        paymentMethod: txInput.paymentMethod,
        merchant: (txInput.merchant || '').slice(0, 80),
        description: (txInput.description || '').slice(0, 400),
        source: txInput.source,
        isReviewed: txInput.isReviewed,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (txInput.toAccountId) cleanTx.toAccountId = txInput.toAccountId;
      if (txInput.principalMinor !== undefined) cleanTx.principalMinor = Math.round(txInput.principalMinor);
      if (txInput.interestMinor !== undefined) cleanTx.interestMinor = Math.round(txInput.interestMinor);
      if (txInput.receiptSummary) cleanTx.receiptSummary = txInput.receiptSummary.slice(0, 500);
      if (txInput.recurringId) cleanTx.recurringId = txInput.recurringId;
      if (txInput.transferGroupId) cleanTx.transferGroupId = txInput.transferGroupId;
      if (txInput.importBatchId) cleanTx.importBatchId = txInput.importBatchId;

      trx.set(txRef, cleanTx);

      for (const [accId, delta] of deltas.entries()) {
        const current = accountSnaps.get(accId)!;
        trx.update(doc(db, 'users', uid, 'accounts', accId), {
          currentBalanceMinor: current.currentBalanceMinor + delta,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransactionAtomic(
  uid: string,
  oldTx: Transaction,
  nextTx: Omit<Transaction, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}/transactions/${oldTx.id}`;
  try {
    await runTransaction(db, async (trx) => {
      const oldDeltas = getAccountBalanceDeltas(
        oldTx.type,
        oldTx.amountMinor,
        oldTx.accountId,
        oldTx.toAccountId
      );
      const newDeltas = getAccountBalanceDeltas(
        nextTx.type,
        nextTx.amountMinor,
        nextTx.accountId,
        nextTx.toAccountId
      );

      const netDeltas = new Map<string, number>();
      for (const [id, d] of oldDeltas.entries()) {
        netDeltas.set(id, (netDeltas.get(id) ?? 0) - d);
      }
      for (const [id, d] of newDeltas.entries()) {
        netDeltas.set(id, (netDeltas.get(id) ?? 0) + d);
      }

      const accountSnaps = new Map<string, Account>();
      for (const accId of netDeltas.keys()) {
        const snap = await trx.get(doc(db, 'users', uid, 'accounts', accId));
        if (snap.exists()) {
          accountSnaps.set(accId, snap.data() as Account);
        }
      }

      const txRef = doc(db, 'users', uid, 'transactions', oldTx.id);
      const updates: Record<string, unknown> = {
        title: nextTx.title.slice(0, 120),
        amountMinor: Math.round(nextTx.amountMinor),
        currency: nextTx.currency,
        type: nextTx.type,
        categoryId: nextTx.categoryId,
        accountId: nextTx.accountId,
        toAccountId: nextTx.toAccountId ?? '',
        transactionDate: nextTx.transactionDate,
        paymentMethod: nextTx.paymentMethod,
        merchant: (nextTx.merchant || '').slice(0, 80),
        description: (nextTx.description || '').slice(0, 400),
        isReviewed: nextTx.isReviewed,
        updatedAt: serverTimestamp(),
      };
      if (nextTx.principalMinor !== undefined) updates.principalMinor = Math.round(nextTx.principalMinor);
      if (nextTx.interestMinor !== undefined) updates.interestMinor = Math.round(nextTx.interestMinor);
      if (nextTx.receiptSummary !== undefined) updates.receiptSummary = nextTx.receiptSummary.slice(0, 500);

      trx.update(txRef, updates);

      for (const [accId, delta] of netDeltas.entries()) {
        if (delta === 0) continue;
        const acc = accountSnaps.get(accId);
        if (acc) {
          trx.update(doc(db, 'users', uid, 'accounts', accId), {
            currentBalanceMinor: acc.currentBalanceMinor + delta,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransactionAtomic(uid: string, tx: Transaction): Promise<void> {
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    await runTransaction(db, async (trx) => {
      const deltas = getAccountBalanceDeltas(tx.type, tx.amountMinor, tx.accountId, tx.toAccountId);
      const accountSnaps = new Map<string, Account>();
      for (const accId of deltas.keys()) {
        const snap = await trx.get(doc(db, 'users', uid, 'accounts', accId));
        if (snap.exists()) {
          accountSnaps.set(accId, snap.data() as Account);
        }
      }

      trx.delete(doc(db, 'users', uid, 'transactions', tx.id));

      for (const [accId, delta] of deltas.entries()) {
        const acc = accountSnaps.get(accId);
        if (acc) {
          trx.update(doc(db, 'users', uid, 'accounts', accId), {
            currentBalanceMinor: acc.currentBalanceMinor - delta,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategory(uid: string, category: Omit<Category, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `users/${uid}/categories/${category.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'categories', category.id), {
      ...category,
      name: category.name.slice(0, 50),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveBudget(uid: string, budget: Omit<Budget, 'createdAt' | 'updatedAt'>, isEdit = false): Promise<void> {
  const path = `users/${uid}/budgets/${budget.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'users', uid, 'budgets', budget.id), {
        name: budget.name.slice(0, 80),
        categoryId: budget.categoryId,
        period: budget.period,
        limitMinor: Math.round(budget.limitMinor),
        warningThreshold: Math.round(budget.warningThreshold),
        startDate: budget.startDate,
        endDate: budget.endDate,
        currency: budget.currency,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'budgets', budget.id), {
        ...budget,
        name: budget.name.slice(0, 80),
        limitMinor: Math.round(budget.limitMinor),
        warningThreshold: Math.round(budget.warningThreshold),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBudget(uid: string, budgetId: string): Promise<void> {
  const path = `users/${uid}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', budgetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSavingsGoal(
  uid: string,
  goal: Omit<SavingsGoal, 'createdAt' | 'updatedAt'>,
  isEdit = false
): Promise<void> {
  const path = `users/${uid}/savingsGoals/${goal.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'users', uid, 'savingsGoals', goal.id), {
        name: goal.name.slice(0, 80),
        targetMinor: Math.round(goal.targetMinor),
        savedMinor: Math.round(goal.savedMinor),
        targetDate: goal.targetDate,
        description: goal.description.slice(0, 300),
        icon: goal.icon,
        color: goal.color,
        currency: goal.currency,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'savingsGoals', goal.id), {
        ...goal,
        name: goal.name.slice(0, 80),
        targetMinor: Math.round(goal.targetMinor),
        savedMinor: Math.round(goal.savedMinor),
        description: goal.description.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function contributeToGoal(uid: string, goal: SavingsGoal, addMinor: number): Promise<void> {
  const path = `users/${uid}/savingsGoals/${goal.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savingsGoals', goal.id), {
      savedMinor: Math.max(0, goal.savedMinor + Math.round(addMinor)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavingsGoal(uid: string, goalId: string): Promise<void> {
  const path = `users/${uid}/savingsGoals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savingsGoals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRecurringPayment(
  uid: string,
  payment: Omit<RecurringPayment, 'createdAt' | 'updatedAt'>,
  isEdit = false
): Promise<void> {
  const path = `users/${uid}/recurringPayments/${payment.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'users', uid, 'recurringPayments', payment.id), {
        name: payment.name.slice(0, 80),
        amountMinor: Math.round(payment.amountMinor),
        currency: payment.currency,
        categoryId: payment.categoryId,
        accountId: payment.accountId,
        dueDate: payment.dueDate,
        frequency: payment.frequency,
        status: payment.status,
        lastPaidDate: payment.lastPaidDate,
        notes: payment.notes.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'recurringPayments', payment.id), {
        ...payment,
        name: payment.name.slice(0, 80),
        amountMinor: Math.round(payment.amountMinor),
        notes: payment.notes.slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function markRecurringPaid(
  uid: string,
  payment: RecurringPayment,
  recordTransaction: boolean
): Promise<void> {
  const path = `users/${uid}/recurringPayments/${payment.id}`;
  const today = todayIsoDate();
  const nextDue = advanceRecurringDueDate(payment.dueDate, payment.frequency);

  try {
    if (recordTransaction && payment.accountId) {
      const txId = makeId('tx');
      await createTransactionAtomic(uid, {
        id: txId,
        uid,
        title: payment.name,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        type: 'expense',
        categoryId: payment.categoryId,
        accountId: payment.accountId,
        transactionDate: today,
        paymentMethod: 'bank_transfer',
        merchant: payment.name,
        description: `Recurring bill payment (${payment.frequency})`,
        source: 'recurring',
        recurringId: payment.id,
        isReviewed: true,
      });
    }

    await updateDoc(doc(db, 'users', uid, 'recurringPayments', payment.id), {
      status: 'paid',
      lastPaidDate: today,
      dueDate: nextDue,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringPayment(uid: string, paymentId: string): Promise<void> {
  const path = `users/${uid}/recurringPayments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recurringPayments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function commitImportBatch(
  uid: string,
  batchSummary: Omit<ImportBatch, 'createdAt'>,
  rows: Omit<Transaction, 'createdAt' | 'updatedAt'>[]
): Promise<void> {
  const path = `users/${uid}/imports/${batchSummary.id}`;
  try {
    const accountDeltas = new Map<string, number>();
    for (const tx of rows) {
      const d = getAccountBalanceDeltas(tx.type, tx.amountMinor, tx.accountId, tx.toAccountId);
      for (const [accId, delta] of d.entries()) {
        accountDeltas.set(accId, (accountDeltas.get(accId) ?? 0) + delta);
      }
    }

    const accountSnaps = new Map<string, Account>();
    for (const accId of accountDeltas.keys()) {
      const snap = await getDoc(doc(db, 'users', uid, 'accounts', accId));
      if (snap.exists()) accountSnaps.set(accId, snap.data() as Account);
    }

    // Write summary & account balance updates first (only 1 existsAfter call for import doc)
    const headerBatch = writeBatch(db);
    headerBatch.set(doc(db, 'users', uid, 'imports', batchSummary.id), {
      ...batchSummary,
      fileName: batchSummary.fileName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
    for (const [accId, delta] of accountDeltas.entries()) {
      const acc = accountSnaps.get(accId);
      if (acc && delta !== 0) {
        headerBatch.update(doc(db, 'users', uid, 'accounts', accId), {
          currentBalanceMinor: acc.currentBalanceMinor + delta,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await headerBatch.commit();

    // Write imported transactions in chunks of 2 per batch so security-rule existsAfter
    // checks (up to 4 per transaction -> max 8 per batch) never exceed Firestore's 10-call limit.
    const chunkSize = 2;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const tx of chunk) {
        batch.set(doc(db, 'users', uid, 'transactions', tx.id), {
          id: tx.id,
          uid,
          title: tx.title.slice(0, 120),
          amountMinor: Math.round(tx.amountMinor),
          currency: tx.currency,
          type: tx.type,
          categoryId: tx.categoryId,
          accountId: tx.accountId,
          transactionDate: tx.transactionDate,
          paymentMethod: tx.paymentMethod,
          merchant: (tx.merchant || '').slice(0, 80),
          description: (tx.description || '').slice(0, 400),
          source: 'csv_import',
          importBatchId: batchSummary.id,
          isReviewed: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createNotification(
  uid: string,
  notification: Omit<AppNotification, 'createdAt'>
): Promise<void> {
  const path = `users/${uid}/notifications/${notification.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'notifications', notification.id), {
      ...notification,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAllUserDataAndAccount(uid: string): Promise<void> {
  const subcollections = [
    'transactions',
    'accounts',
    'categories',
    'budgets',
    'savingsGoals',
    'recurringPayments',
    'imports',
    'notifications',
  ];

  const path = `users/${uid}`;
  try {
    for (const sub of subcollections) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, sub), where('uid', '==', uid))
      );
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', uid));
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await deleteUser(auth.currentUser);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
