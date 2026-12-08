/**
 * Emulator-based Firestore Security Rules Test Suite for FinSmart AI.
 * Run against Firebase Local Emulator Suite:
 *   npm install --save-dev @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, serverTimestamp } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let testEnv: RulesTestEnvironment;

const USER_A = 'user_alice_01';
const USER_B = 'user_bob_02';

function makeValidProfile(uid: string) {
  return {
    uid,
    displayName: 'Alice Sharma',
    email: 'alice@example.com',
    currency: 'INR',
    timezone: 'Asia/Kolkata',
    theme: 'light',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: 'en-IN',
    defaultBudgetThreshold: 80,
    onboardingCompleted: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function makeValidAccount(uid: string, id = 'acc_hdfc') {
  return {
    id,
    uid,
    name: 'HDFC Savings',
    type: 'savings',
    institutionName: 'HDFC Bank',
    currency: 'INR',
    openingBalanceMinor: 5000000,
    currentBalanceMinor: 5000000,
    color: '#1E40AF',
    notes: '',
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

describe('FinSmart AI Firestore Security Rules (Dirty Dozen + Isolation)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'finsmart-ai-security-test',
      firestore: {
        rules: fs.readFileSync('firestore.rules', 'utf8'),
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', USER_A), {
        ...makeValidProfile(USER_A),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await setDoc(doc(db, 'users', USER_A, 'accounts', 'acc_hdfc'), {
        ...makeValidAccount(USER_A, 'acc_hdfc'),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await setDoc(doc(db, 'users', USER_A, 'categories', 'cat_food'), {
        id: 'cat_food',
        uid: USER_A,
        name: 'Food & Dining',
        kind: 'expense',
        color: '#2563EB',
        icon: 'utensils',
        isDefault: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    });
  });

  it('allows verified owner to read and create their own account', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertSucceeds(getDoc(doc(dbA, 'users', USER_A)));
    await assertSucceeds(setDoc(doc(dbA, 'users', USER_A, 'accounts', 'acc_cash'), makeValidAccount(USER_A, 'acc_cash')));
  });

  it('1. rejects cross-user profile read', async () => {
    const dbB = testEnv.authenticatedContext(USER_B, { email_verified: true }).firestore();
    await assertFails(getDoc(doc(dbB, 'users', USER_A)));
  });

  it('2. rejects cross-user transaction list query', async () => {
    const dbB = testEnv.authenticatedContext(USER_B, { email_verified: true }).firestore();
    await assertFails(getDocs(query(collection(dbB, 'users', USER_A, 'transactions'), where('uid', '==', USER_A))));
  });

  it('3. rejects UID spoofing on create', async () => {
    const dbB = testEnv.authenticatedContext(USER_B, { email_verified: true }).firestore();
    await assertFails(setDoc(doc(dbB, 'users', USER_B, 'accounts', 'acc_spoof'), makeValidAccount(USER_A, 'acc_spoof')));
  });

  it('4. rejects shadow field injection (Ghost Field)', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'users', USER_A, 'accounts', 'acc_shadow'), {
        ...makeValidAccount(USER_A, 'acc_shadow'),
        isAdmin: true,
      })
    );
  });

  it('5. rejects negative or float transaction amounts', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'users', USER_A, 'transactions', 'tx_neg'), {
        id: 'tx_neg',
        uid: USER_A,
        title: 'Bad TX',
        amountMinor: -500,
        currency: 'INR',
        type: 'expense',
        categoryId: 'cat_food',
        accountId: 'acc_hdfc',
        transactionDate: '2026-12-01',
        paymentMethod: 'upi',
        merchant: 'Cafe',
        description: '',
        source: 'manual',
        isReviewed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('6. rejects orphaned transaction referencing non-existent accountId', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'users', USER_A, 'transactions', 'tx_orphan'), {
        id: 'tx_orphan',
        uid: USER_A,
        title: 'Orphan TX',
        amountMinor: 15000,
        currency: 'INR',
        type: 'expense',
        categoryId: 'cat_food',
        accountId: 'acc_does_not_exist',
        transactionDate: '2026-12-01',
        paymentMethod: 'upi',
        merchant: 'Cafe',
        description: '',
        source: 'manual',
        isReviewed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('7. rejects ID poisoning with invalid characters', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(setDoc(doc(dbA, 'users', USER_A, 'accounts', 'bad$id*1'), makeValidAccount(USER_A, 'bad$id*1')));
  });

  it('8. rejects forged client createdAt timestamp', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'users', USER_A, 'accounts', 'acc_time'), {
        ...makeValidAccount(USER_A, 'acc_time'),
        createdAt: new Date('2020-01-01'),
      })
    );
  });

  it('9. rejects immutable uid/createdAt mutation on update', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      updateDoc(doc(dbA, 'users', USER_A, 'accounts', 'acc_hdfc'), {
        uid: USER_B,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('10. rejects writes when email_verified is false', async () => {
    const dbUnverified = testEnv.authenticatedContext('user_unverified', { email_verified: false }).firestore();
    await assertFails(setDoc(doc(dbUnverified, 'users', 'user_unverified'), makeValidProfile('user_unverified')));
  });

  it('11. rejects non-admin writes to publicCategories', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'publicCategories', 'cat_hack'), {
        id: 'cat_hack',
        name: 'Hacked',
        kind: 'expense',
        color: '#000000',
        icon: 'alert',
      })
    );
  });

  it('12. rejects self-transfer where accountId == toAccountId', async () => {
    const dbA = testEnv.authenticatedContext(USER_A, { email_verified: true }).firestore();
    await assertFails(
      setDoc(doc(dbA, 'users', USER_A, 'transactions', 'tx_self_transfer'), {
        id: 'tx_self_transfer',
        uid: USER_A,
        title: 'Self Transfer',
        amountMinor: 10000,
        currency: 'INR',
        type: 'transfer',
        categoryId: 'cat_food',
        accountId: 'acc_hdfc',
        toAccountId: 'acc_hdfc',
        transactionDate: '2026-12-01',
        paymentMethod: 'bank_transfer',
        merchant: 'Self',
        description: '',
        source: 'manual',
        isReviewed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });
});
