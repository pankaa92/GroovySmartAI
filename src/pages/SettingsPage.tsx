import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { ACCOUNT_COLORS, CURRENCIES } from '../lib/constants';
import { makeId, saveCategory, updateUserProfile } from '../services/financeService';
import type {
  CategoryKind,
  CurrencyCode,
  DateFormatPreference,
  NumberFormatPreference,
  ThemePreference,
} from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function SettingsPage() {
  const { user, isDemoMode } = useAuth();
  const { profile, categories, refreshAll, setDemoState } = useFinance();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [dateFormat, setDateFormat] = useState<DateFormatPreference>(
    profile?.dateFormat || 'DD/MM/YYYY'
  );
  const [numberFormat, setNumberFormat] = useState<NumberFormatPreference>(
    profile?.numberFormat || 'en-IN'
  );
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [threshold, setThreshold] = useState(String(profile?.defaultBudgetThreshold || 80));
  const [saving, setSaving] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<CategoryKind>('expense');
  const [catSaving, setCatSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const defaultBudgetThreshold = Math.min(100, Math.max(50, Math.round(Number(threshold) || 80)));
    setSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            theme,
            dateFormat,
            numberFormat,
            currency,
            defaultBudgetThreshold,
          },
        }));
        showToast('Settings updated (Demo)', 'success');
        return;
      }
      if (!user) return;
      await updateUserProfile(user.uid, {
        theme,
        dateFormat,
        numberFormat,
        currency,
        defaultBudgetThreshold,
      });
      await refreshAll();
      showToast('Preferences saved', 'success');
    } catch (err) {
      showToast('Failed to save settings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setCatSaving(true);
    const cat = {
      id: makeId('cat'),
      uid: user?.uid || 'demo_sandbox_user',
      name: newCatName.trim().slice(0, 50),
      kind: newCatKind,
      color: ACCOUNT_COLORS[categories.length % ACCOUNT_COLORS.length],
      icon: 'tag',
      isDefault: false,
    };
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({ ...prev, categories: [...prev.categories, cat] }));
      } else if (user) {
        await saveCategory(user.uid, cat);
        await refreshAll();
      }
      setNewCatName('');
      showToast('Category added', 'success');
    } finally {
      setCatSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Application Settings
        </h2>
        <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
          Customize theme, regional formatting, budget alert thresholds, and custom categories.
        </p>
      </div>

      <form onSubmit={handleSave} className="gs-card rounded-2xl p-4 sm:p-6 space-y-5">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-2">
            Theme Mode
          </label>
          <div className="flex flex-wrap sm:inline-flex rounded-xl bg-slate-100 dark:bg-[#0D1530] p-1 border border-slate-200 dark:border-white/10">
            {(['light', 'dark', 'system'] as ThemePreference[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setTheme(opt)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg capitalize transition-all ${
                  theme === opt
                    ? 'bg-gradient-to-r from-[#19A7FF] to-[#635BFF] text-white shadow-sm'
                    : 'text-slate-500 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Date Format
            </label>
            <select
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value as DateFormatPreference)}
              className={fieldCls}
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Number Grouping
            </label>
            <select
              value={numberFormat}
              onChange={(e) => setNumberFormat(e.target.value as NumberFormatPreference)}
              className={fieldCls}
            >
              <option value="en-IN">Indian (1,00,000.00)</option>
              <option value="en-US">US / International (100,000.00)</option>
              <option value="en-GB">UK / Europe (100,000.00)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Default Currency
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
              Default Budget Alert Threshold (%)
            </label>
            <input
              type="number"
              min={50}
              max={100}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className={`${fieldCls} tabular-nums`}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {/* Custom Categories */}
      <div className="gs-card rounded-2xl p-4 sm:p-6 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
          Transaction Categories ({categories.length})
        </h3>
        <form onSubmit={handleAddCategory} className="flex flex-wrap gap-3">
          <input
            type="text"
            required
            maxLength={50}
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name..."
            className={`w-full sm:w-auto sm:min-w-[180px] flex-1 ${fieldCls}`}
          />
          <select
            value={newCatKind}
            onChange={(e) => setNewCatKind(e.target.value as CategoryKind)}
            className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2 text-sm text-slate-900 dark:text-[#F5F7FF]"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="investment">Investment</option>
            <option value="loan">Loan</option>
          </select>
          <button
            type="submit"
            disabled={catSaving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#635BFF] to-[#8B5CF6] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#635BFF]/20 hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            Add Category
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-2 text-xs">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0D1530]/60 px-3 py-2"
            >
              <span className="flex items-center gap-2 truncate font-medium text-slate-900 dark:text-[#F5F7FF]">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span className="truncate">{c.name}</span>
              </span>
              <span className="text-[11px] text-slate-400 dark:text-[#9AA9C8] capitalize shrink-0 ml-2">
                {c.kind}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
