import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/shared/BrandMark';
import { ACCOUNT_COLORS, ACCOUNT_TYPES, CURRENCIES } from '../lib/constants';
import { toMinorUnits } from '../lib/money';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { completeOnboarding, makeId } from '../services/financeService';
import type { AccountType, CurrencyCode, DateFormatPreference } from '../types/finance';

const inputCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#00D6B3]/40 focus:border-[#00D6B3] transition-colors';

export function OnboardingPage() {
  const { user } = useAuth();
  const { refreshAll } = useFinance();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || user?.email?.split('@')[0] || '');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>('DD/MM/YYYY');
  const [createFirstAccount, setCreateFirstAccount] = useState(true);
  const [accountName, setAccountName] = useState('Primary Bank Account');
  const [accountType, setAccountType] = useState<AccountType>('savings');
  const [institution, setInstitution] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const minor = toMinorUnits(openingBalance || '0', currency);
      const numberFormat = CURRENCIES[currency].defaultLocale;
      await completeOnboarding(
        {
          uid: user.uid,
          displayName: displayName.trim() || 'GroovySmart User',
          email: user.email || '',
          ...(user.photoURL ? { photoUrl: user.photoURL.slice(0, 500) } : {}),
          currency,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
          theme,
          dateFormat,
          numberFormat,
          defaultBudgetThreshold: 80,
          onboardingCompleted: true,
        },
        createFirstAccount
          ? {
              id: makeId('acc'),
              uid: user.uid,
              name: accountName.trim() || 'Primary Account',
              type: accountType,
              institutionName: institution.trim(),
              currency,
              openingBalanceMinor: minor,
              currentBalanceMinor: minor,
              color: ACCOUNT_COLORS[0],
              notes: 'Initial opening account',
              isArchived: false,
            }
          : undefined
      );
      await refreshAll();
      showToast('Workspace ready', 'success', 'Welcome to GroovySmart AI.');
      navigate('/app/dashboard');
    } catch (err) {
      showToast('Setup failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative min-h-screen gs-ambient-canvas px-3 sm:px-4 py-8 sm:py-12 flex items-center justify-center overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-10 h-80 w-80 rounded-full bg-[#19A7FF]/15 blur-3xl gs-float-orb"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 left-10 h-80 w-80 rounded-full bg-[#00D6B3]/12 blur-3xl gs-float-orb"
      />

      <div className="relative w-full max-w-xl gs-card rounded-2xl p-5 sm:p-8">
        <BrandMark />
        <h1 className="mt-6 font-display text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Set up your private ledger
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9AA9C8]">
          Choose your currency, formatting preferences, and optional opening account balance.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1.5">
              Your Display Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1.5">
                Preferred Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className={inputCls}
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1.5">
                Date Format
              </label>
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
                className={inputCls}
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530]/75 p-4 space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-[#F5F7FF] cursor-pointer">
              <input
                type="checkbox"
                checked={createFirstAccount}
                onChange={(e) => setCreateFirstAccount(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 accent-[#00D6B3]"
              />
              <span>Create my first financial account now</span>
            </label>

            {createFirstAccount && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Account Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Account Type
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as AccountType)}
                    className={inputCls}
                  >
                    {ACCOUNT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Institution (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HDFC Bank, SBI, Cash"
                    maxLength={80}
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Opening Balance ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] py-3 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50 transition-opacity"
          >
            {saving ? 'Creating Workspace...' : 'Go to Financial Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
