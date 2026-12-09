import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { CURRENCIES } from '../lib/constants';
import { updateUserProfile } from '../services/financeService';
import type { CurrencyCode } from '../types/finance';

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/40';

export function ProfilePage() {
  const { user, isDemoMode, exitDemoMode, logout } = useAuth();
  const { profile, refreshAll, setDemoState } = useFinance();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency || 'INR');
  const [timezone, setTimezone] = useState(
    profile?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (isDemoMode) {
        setDemoState((prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            displayName: displayName.trim() || prev.profile.displayName,
            currency,
            timezone: timezone.trim(),
          },
        }));
        showToast('Profile updated (Demo)', 'success');
        return;
      }
      if (!user) return;
      await updateUserProfile(user.uid, {
        displayName: displayName.trim(),
        currency,
        timezone: timezone.trim(),
      });
      await refreshAll();
      showToast('Profile saved', 'success');
    } catch (err) {
      showToast('Failed to update profile', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (isDemoMode) exitDemoMode();
    else await logout();
    navigate('/');
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Profile
        </h2>
        <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
          Manage your identity details, preferred currency, and timezone.
        </p>
      </div>

      <form onSubmit={handleSave} className="gs-card rounded-2xl p-4 sm:p-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
            Full Name
          </label>
          <input
            type="text"
            required
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={fieldCls}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
            Email Address
          </label>
          <input
            type="email"
            disabled
            value={profile?.email || user?.email || ''}
            className="w-full rounded-xl border border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-[#0D1530]/60 px-3.5 py-2 text-sm text-slate-500 dark:text-[#9AA9C8]/70"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Preferred Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={fieldCls}
            >
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol}) — {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
              Timezone
            </label>
            <input
              type="text"
              maxLength={64}
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={fieldCls}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-5 py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 rounded-xl border border-[#FF5D83]/35 bg-[#FF5D83]/10 px-4 py-2.5 text-sm font-semibold text-rose-600 dark:text-[#FF5D83] hover:bg-[#FF5D83]/20 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>
      </form>
    </div>
  );
}
