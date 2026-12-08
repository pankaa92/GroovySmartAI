import type { AccountType, CategoryKind, CurrencyCode, PaymentMethod, TransactionType } from '../types/finance';

export const CURRENCIES: Record<
  CurrencyCode,
  { code: CurrencyCode; symbol: string; name: string; decimals: number; defaultLocale: 'en-IN' | 'en-US' | 'en-GB' }
> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2, defaultLocale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2, defaultLocale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2, defaultLocale: 'en-GB' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2, defaultLocale: 'en-GB' },
  AED: { code: 'AED', symbol: 'AED', name: 'UAE Dirham', decimals: 2, defaultLocale: 'en-US' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2, defaultLocale: 'en-US' },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2, defaultLocale: 'en-US' },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2, defaultLocale: 'en-US' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0, defaultLocale: 'en-US' },
};

export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'savings', label: 'Savings Account' },
  { value: 'current', label: 'Current Account' },
  { value: 'cash', label: 'Cash' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'wallet', label: 'Digital Wallet' },
  { value: 'investment', label: 'Investment Account' },
  { value: 'loan', label: 'Loan Account' },
  { value: 'other', label: 'Other' },
];

export const TRANSACTION_TYPES: { value: TransactionType; label: string }[] = [
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'refund', label: 'Refund' },
  { value: 'investment', label: 'Investment Contribution' },
  { value: 'loan_repayment', label: 'Loan Repayment' },
];

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'debit_card', label: 'Debit Card' },
  { value: 'credit_card', label: 'Credit Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cash', label: 'Cash' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'other', label: 'Other' },
];

export const ACCOUNT_COLORS = [
  '#1E3A8A',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#0F766E',
  '#0369A1',
  '#334155',
  '#B45309',
];

export const DEFAULT_CATEGORIES: {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
}[] = [
  { id: 'cat_salary', name: 'Salary & Payroll', kind: 'income', color: '#16A34A', icon: 'briefcase' },
  { id: 'cat_freelance', name: 'Freelance & Bonus', kind: 'income', color: '#059669', icon: 'sparkles' },
  { id: 'cat_food', name: 'Food & Dining', kind: 'expense', color: '#2563EB', icon: 'utensils' },
  { id: 'cat_groceries', name: 'Groceries', kind: 'expense', color: '#0284C7', icon: 'shopping-basket' },
  { id: 'cat_housing', name: 'Rent & Housing', kind: 'expense', color: '#1E3A8A', icon: 'home' },
  { id: 'cat_utilities', name: 'Bills & Utilities', kind: 'expense', color: '#7C3AED', icon: 'zap' },
  { id: 'cat_transport', name: 'Transport & Fuel', kind: 'expense', color: '#4F46E5', icon: 'car' },
  { id: 'cat_shopping', name: 'Shopping', kind: 'expense', color: '#9333EA', icon: 'shopping-bag' },
  { id: 'cat_health', name: 'Healthcare', kind: 'expense', color: '#DC2626', icon: 'heart-pulse' },
  { id: 'cat_entertainment', name: 'Subscriptions & Media', kind: 'expense', color: '#6366F1', icon: 'tv' },
  { id: 'cat_education', name: 'Education', kind: 'expense', color: '#0D9488', icon: 'graduation-cap' },
  { id: 'cat_investments', name: 'Investments & SIP', kind: 'investment', color: '#0F766E', icon: 'trending-up' },
  { id: 'cat_loan', name: 'Loan & EMI', kind: 'loan', color: '#D97706', icon: 'landmark' },
  { id: 'cat_transfer', name: 'Account Transfer', kind: 'transfer', color: '#475569', icon: 'arrow-left-right' },
  { id: 'cat_refund', name: 'Refunds & Cashback', kind: 'income', color: '#15803D', icon: 'rotate-ccw' },
  { id: 'cat_other', name: 'Miscellaneous', kind: 'expense', color: '#64748B', icon: 'circle-dot' },
];
