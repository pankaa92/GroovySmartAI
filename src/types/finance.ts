export type CurrencyCode =
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'SGD'
  | 'CAD'
  | 'AUD'
  | 'JPY';

export type ThemePreference = 'light' | 'dark' | 'system';
export type DateFormatPreference = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type NumberFormatPreference = 'en-IN' | 'en-US' | 'en-GB';

export type AccountType =
  | 'cash'
  | 'savings'
  | 'current'
  | 'credit_card'
  | 'wallet'
  | 'investment'
  | 'loan'
  | 'other';

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'refund'
  | 'investment'
  | 'loan_repayment';

export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'debit_card'
  | 'credit_card'
  | 'bank_transfer'
  | 'wallet'
  | 'other';

export type TransactionSource = 'manual' | 'ocr' | 'csv_import' | 'recurring';

export type CategoryKind = 'income' | 'expense' | 'transfer' | 'investment' | 'loan';

export type BudgetPeriod = 'monthly' | 'weekly' | 'custom';

export type RecurringFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type RecurringStatus = 'upcoming' | 'paid' | 'overdue';

export type DateRangePreset =
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_year'
  | 'custom';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  currency: CurrencyCode;
  timezone: string;
  theme: ThemePreference;
  dateFormat: DateFormatPreference;
  numberFormat: NumberFormatPreference;
  defaultBudgetThreshold: number;
  onboardingCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Account {
  id: string;
  uid: string;
  name: string;
  type: AccountType;
  institutionName: string;
  currency: CurrencyCode;
  openingBalanceMinor: number;
  currentBalanceMinor: number;
  color: string;
  notes: string;
  isArchived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  uid: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  isDefault: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  uid: string;
  title: string;
  amountMinor: number;
  currency: CurrencyCode;
  type: TransactionType;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  principalMinor?: number;
  interestMinor?: number;
  transactionDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  merchant: string;
  description: string;
  source: TransactionSource;
  receiptSummary?: string;
  recurringId?: string;
  transferGroupId?: string;
  importBatchId?: string;
  isReviewed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Budget {
  id: string;
  uid: string;
  name: string;
  categoryId: string;
  period: BudgetPeriod;
  limitMinor: number;
  warningThreshold: number;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavingsGoal {
  id: string;
  uid: string;
  name: string;
  targetMinor: number;
  savedMinor: number;
  targetDate: string;
  description: string;
  icon: string;
  color: string;
  currency: CurrencyCode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecurringPayment {
  id: string;
  uid: string;
  name: string;
  amountMinor: number;
  currency: CurrencyCode;
  categoryId: string;
  accountId: string;
  dueDate: string;
  frequency: RecurringFrequency;
  status: RecurringStatus;
  lastPaidDate: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ImportBatch {
  id: string;
  uid: string;
  fileName: string;
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  duplicateRows: number;
  invalidRows: number;
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  uid: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'alert';
  isRead: boolean;
  createdAt?: unknown;
}

export const FIELD_LIMITS = {
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  ACCOUNT_NAME_MAX: 80,
  INSTITUTION_MAX: 80,
  NOTES_MAX: 300,
  TX_TITLE_MAX: 120,
  MERCHANT_MAX: 80,
  DESCRIPTION_MAX: 400,
  RECEIPT_SUMMARY_MAX: 500,
  BUDGET_NAME_MAX: 80,
  GOAL_NAME_MAX: 80,
  BILL_NAME_MAX: 80,
  FILE_NAME_MAX: 120,
  CATEGORY_NAME_MAX: 50,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;
