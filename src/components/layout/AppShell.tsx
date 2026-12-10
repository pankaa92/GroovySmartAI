import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bot,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FileUp,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Trophy,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { BrandMark } from '../shared/BrandMark';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { TransactionModal } from '../transactions/TransactionModal';
import { useAuth } from '../../contexts/AuthContext';
import { useFinance } from '../../contexts/FinanceContext';
import { useTheme } from '../../contexts/ThemeContext';
import { evaluateBudget } from '../../lib/calculations';
import { addDaysIso, formatMoney, todayIsoDate } from '../../lib/money';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'primary' | 'account';
  isAi?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'primary' },
  { to: '/app/monthly', label: 'Monthly Dashboard', icon: CalendarDays, group: 'primary' },
  { to: '/app/transactions', label: 'Transactions', icon: ArrowLeftRight, group: 'primary' },
  { to: '/app/accounts', label: 'Accounts', icon: Wallet, group: 'primary' },
  { to: '/app/budgets', label: 'Budgets', icon: PiggyBank, group: 'primary' },
  { to: '/app/goals', label: 'Savings Goals', icon: Target, group: 'primary' },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3, group: 'primary' },
  { to: '/app/bills', label: 'Bills & Subscriptions', icon: CalendarClock, group: 'primary' },
  { to: '/app/assistant', label: 'AI Assistant', icon: Bot, group: 'primary', isAi: true },
  { to: '/app/import', label: 'Import Transactions', icon: FileUp, group: 'primary' },
  { to: '/app/reports', label: 'Reports', icon: FileSpreadsheet, group: 'primary' },
  { to: '/app/profile', label: 'Profile', icon: User, group: 'account' },
  { to: '/app/settings', label: 'Settings', icon: Settings, group: 'account' },
  { to: '/app/security', label: 'Security & Privacy', icon: ShieldCheck, group: 'account' },
  { to: '/', label: 'Explore App', icon: Compass, group: 'account' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isDemoMode, exitDemoMode, logout } = useAuth();
  const { profile, budgets, transactions, recurringPayments, savingsGoals, quotaExceeded } = useFinance();
  const { theme, setTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [addTxOpen, setAddTxOpen] = useState(false);

  const currency = profile?.currency || 'INR';
  const numFmt = profile?.numberFormat || 'en-IN';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const alerts = useMemo(() => {
    const items: { id: string; title: string; detail: string; level: 'warning' | 'alert' }[] = [];
    const today = todayIsoDate();
    const soon = addDaysIso(today, 7);

    for (const bill of recurringPayments) {
      if (bill.status === 'paid') continue;
      if (bill.dueDate < today) {
        items.push({
          id: `bill_${bill.id}`,
          title: `Overdue: ${bill.name}`,
          detail: `${formatMoney(bill.amountMinor, bill.currency, numFmt)} was due on ${bill.dueDate}`,
          level: 'alert',
        });
      } else if (bill.dueDate <= soon) {
        items.push({
          id: `bill_${bill.id}`,
          title: `Upcoming Bill: ${bill.name}`,
          detail: `${formatMoney(bill.amountMinor, bill.currency, numFmt)} due on ${bill.dueDate}`,
          level: 'warning',
        });
      }
    }

    for (const b of budgets) {
      const status = evaluateBudget(b, transactions);
      if (status.state === 'exceeded') {
        items.push({
          id: `bgt_${b.id}`,
          title: `Budget Exceeded: ${b.name}`,
          detail: `${status.percentUsed}% used (${formatMoney(status.spentMinor, currency, numFmt)} / ${formatMoney(b.limitMinor, currency, numFmt)})`,
          level: 'alert',
        });
      } else if (status.state === 'warning') {
        items.push({
          id: `bgt_${b.id}`,
          title: `Budget Warning: ${b.name}`,
          detail: `${status.percentUsed}% used — approaching limit`,
          level: 'warning',
        });
      }
    }
    return items;
  }, [recurringPayments, budgets, transactions, currency, numFmt]);

  const featuredGoal = useMemo(() => {
    if (savingsGoals.length === 0) return null;
    const sorted = [...savingsGoals].sort(
      (a, b) => b.savedMinor / Math.max(1, b.targetMinor) - a.savedMinor / Math.max(1, a.targetMinor)
    );
    const goal = sorted[0];
    const pct = Math.min(100, Math.round((goal.savedMinor / Math.max(1, goal.targetMinor)) * 100));
    return { goal, pct };
  }, [savingsGoals]);

  const currentNav = NAV_ITEMS.find((n) =>
    n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)
  );
  const displayName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'User';

  const initials = useMemo(() => {
    return displayName
      .split(' ')
      .map((p) => p[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  }, [displayName]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/app/transactions?q=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  const handleLogout = async () => {
    if (isDemoMode) {
      exitDemoMode();
      navigate('/');
      return;
    }
    await logout();
    navigate('/');
  };

  const renderNavLink = (item: NavItem, onClick?: () => void) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.to === '/'}
        onClick={onClick}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) => {
          if (isActive) {
            return item.isAi
              ? 'flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#635BFF] to-[#8B5CF6] shadow-[0_6px_22px_-4px_rgba(99,91,255,0.65)] transition-all whitespace-nowrap'
              : 'flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#19A7FF] to-[#635BFF] shadow-[0_6px_22px_-4px_rgba(25,167,255,0.55)] transition-all whitespace-nowrap';
          }
          return `flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
            item.isAi
              ? 'text-[#A78BFA] hover:bg-[#635BFF]/15 hover:text-[#F5F7FF]'
              : 'text-[#9AA9C8] hover:bg-white/[0.06] hover:text-[#F5F7FF]'
          }`;
        }}
      >
        {({ isActive }) => (
          <>
            <span className="flex items-center gap-3 min-w-0">
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-white' : item.isAi ? 'text-[#A78BFA]' : 'text-[#9AA9C8]'
                }`}
              />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </span>
            {!collapsed && item.isAi && !isActive && (
              <span className="text-[10px] font-semibold tracking-wide text-[#A78BFA] shrink-0">
                Violet AI
              </span>
            )}
            {!collapsed && isActive && (
              <ChevronRight className="h-3.5 w-3.5 text-white/80 shrink-0" />
            )}
          </>
        )}
      </NavLink>
    );
  };

  const primaryNav = NAV_ITEMS.filter((n) => n.group === 'primary');
  const accountNav = NAV_ITEMS.filter((n) => n.group === 'account');

  return (
    <div className="min-h-screen flex gs-ambient-canvas text-slate-900 dark:text-[#F5F7FF]">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col border-r border-slate-200 dark:border-white/[0.07] bg-slate-950 dark:bg-[#0D1530]/95 backdrop-blur-xl text-[#F5F7FF] transition-all duration-200 shrink-0 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-18 flex items-center justify-between px-4 border-b border-white/[0.07]">
          {!collapsed && (
            <Link to="/app/dashboard" className="truncate">
              <BrandMark light showTagline />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-2 text-[#9AA9C8] hover:bg-white/[0.07] hover:text-white transition-colors ml-auto"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav aria-label="Primary Sidebar" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {primaryNav.map((item) => renderNavLink(item))}
          <div className="my-3 border-t border-white/[0.07]" />
          {accountNav.map((item) => renderNavLink(item))}
        </nav>

        {/* Savings Goal Spotlight in Sidebar */}
        {!collapsed && featuredGoal && (
          <div className="px-3 pb-3">
            <Link
              to="/app/goals"
              className="block rounded-2xl border border-[#19A7FF]/25 bg-gradient-to-br from-[#151D3D] via-[#122048] to-[#1A1A48] p-3.5 hover:border-[#00D6B3]/45 transition-all group"
            >
              <div className="flex items-start gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFB547]/15 text-[#FFB547]">
                  <Trophy className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#F5F7FF] truncate">
                    {featuredGoal.goal.name}
                  </p>
                  <p className="text-[11px] text-[#00D6B3] font-semibold mt-0.5 tabular-nums">
                    {featuredGoal.pct}% complete
                  </p>
                </div>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] transition-all"
                  style={{ width: `${featuredGoal.pct}%` }}
                />
              </div>
            </Link>
          </div>
        )}

        <div className="border-t border-white/[0.07] p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#9AA9C8] hover:bg-[#FF5D83]/15 hover:text-[#FF5D83] transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{isDemoMode ? 'Exit Demo' : 'Log Out'}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#040714]/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-[#0D1530] border-r border-white/[0.08] text-[#F5F7FF] flex flex-col h-full">
            <div className="h-16 flex items-center justify-between px-4 border-b border-white/[0.07]">
              <BrandMark light />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-[#9AA9C8] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {primaryNav.map((item) => renderNavLink(item, () => setMobileMenuOpen(false)))}
              <div className="my-3 border-t border-white/[0.07]" />
              {accountNav.map((item) => renderNavLink(item, () => setMobileMenuOpen(false)))}
            </nav>
            <div className="border-t border-white/[0.07] p-3 space-y-2">
              <PWAInstallButton
                variant="drawer"
                onActionDone={() => setMobileMenuOpen(false)}
              />
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#9AA9C8] hover:bg-[#FF5D83]/15 hover:text-[#FF5D83]"
              >
                <LogOut className="h-4 w-4" />
                <span>{isDemoMode ? 'Exit Demo' : 'Log Out'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-white/[0.07] bg-white/90 dark:bg-[#080D24]/80 backdrop-blur-xl px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/[0.06] min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 lg:hidden">
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
                {currentNav?.label || 'GroovySmart AI'}
              </h1>
            </div>
          </div>

          <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="h-4 w-4 text-slate-400 dark:text-[#9AA9C8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search transactions, categories..."
                aria-label="Search transactions"
                className="w-full rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-50 dark:bg-[#0D1530]/90 pl-10 pr-16 py-2 text-xs text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#9AA9C8]/75 focus:outline-none focus:ring-2 focus:ring-[#19A7FF]/60"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151D3D] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:text-[#9AA9C8]">
                Ctrl+K
              </kbd>
            </div>
          </form>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton variant="header" />
            </div>
            <button
              type="button"
              onClick={() => setAddTxOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-3.5 py-2 text-xs font-semibold text-[#080D24] shadow-[0_0_20px_rgba(0,214,179,0.28)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Cashflow</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded-xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#151D3D]/80 p-2 text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF5D83] text-[10px] font-bold text-white tabular-nums">
                    {alerts.length > 9 ? '9+' : alerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-18 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151D3D] shadow-2xl p-4 z-50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-display text-sm font-bold">In-App Reminders</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 dark:text-[#9AA9C8] hover:text-slate-800 dark:hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8] py-4 text-center">
                      No upcoming bill reminders or budget alerts right now.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto">
                      {alerts.map((a) => (
                        <div
                          key={a.id}
                          className={`rounded-xl border p-2.5 text-xs ${
                            a.level === 'alert'
                              ? 'border-red-200 dark:border-[#FF5D83]/35 bg-red-50/70 dark:bg-[#FF5D83]/10 text-red-900 dark:text-[#FF5D83]'
                              : 'border-amber-200 dark:border-[#FFB547]/35 bg-amber-50/70 dark:bg-[#FFB547]/10 text-amber-900 dark:text-[#FFB547]'
                          }`}
                        >
                          <p className="font-semibold">{a.title}</p>
                          <p className="mt-0.5 text-slate-700 dark:text-[#F5F7FF]/85">{a.detail}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                const next = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
                setTheme(next);
              }}
              aria-label={`Theme: ${theme}. Click to switch`}
              title={`Theme: ${theme}`}
              className="rounded-xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#151D3D]/80 p-2 text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors"
            >
              {theme === 'light' ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : theme === 'dark' ? (
                <Moon className="h-4 w-4 text-[#19A7FF]" />
              ) : (
                <Monitor className="h-4 w-4 text-[#00D6B3]" />
              )}
            </button>

            <Link
              to="/app/profile"
              aria-label="Profile"
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-white/[0.09] bg-white dark:bg-[#151D3D]/80 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 hover:border-[#19A7FF]/50 transition-colors shrink-0"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#19A7FF] to-[#635BFF] text-[11px] font-bold text-white">
                {initials}
              </span>
              <span className="hidden xl:inline text-xs font-semibold text-slate-800 dark:text-[#F5F7FF] max-w-[110px] truncate">
                {displayName}
              </span>
            </Link>
          </div>
        </header>

        {isDemoMode && (
          <div className="no-print bg-gradient-to-r from-[#635BFF]/90 via-[#151D3D] to-[#00D6B3]/30 border-b border-white/10 text-[#F5F7FF] px-4 lg:px-8 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Interactive Demo Active — Exploring isolated sample data in memory only.
            </span>
            <div className="flex items-center gap-3">
              <Link to="/register" className="underline font-semibold text-[#00D6B3] hover:text-white">
                Create Real Account
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-medium hover:bg-white/20 transition-colors"
              >
                Exit Demo
              </button>
            </div>
          </div>
        )}

        {quotaExceeded && (
          <div className="no-print bg-[#FFB547]/15 border-b border-[#FFB547]/30 px-4 lg:px-8 py-2.5 text-xs text-amber-900 dark:text-[#FFB547]">
            Free-tier daily Firestore quota limit reached. Quotas reset daily at midnight Pacific. Your existing data remains safe.
          </div>
        )}

        <main className="flex-1 px-3 sm:px-4 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#0D1530]/95 backdrop-blur-xl min-h-16 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] px-2 grid grid-cols-5 items-center"
      >
        <NavLink
          to="/app/dashboard"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
              isActive ? 'text-blue-600 dark:text-[#19A7FF]' : 'text-slate-500 dark:text-[#9AA9C8]'
            }`
          }
        >
          <Home className="h-5 w-5" />
          <span className="mt-0.5">Home</span>
        </NavLink>

        <NavLink
          to="/app/transactions"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
              isActive ? 'text-blue-600 dark:text-[#00D6B3]' : 'text-slate-500 dark:text-[#9AA9C8]'
            }`
          }
        >
          <CreditCard className="h-5 w-5" />
          <span className="mt-0.5">Activity</span>
        </NavLink>

        <button
          type="button"
          onClick={() => setAddTxOpen(true)}
          aria-label="Add transaction"
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] text-[#080D24] shadow-[0_0_20px_rgba(0,214,179,0.45)]"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
        </button>

        <NavLink
          to="/app/assistant"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
              isActive ? 'text-[#635BFF] dark:text-[#A78BFA]' : 'text-slate-500 dark:text-[#9AA9C8]'
            }`
          }
        >
          <Bot className="h-5 w-5" />
          <span className="mt-0.5">AI</span>
        </NavLink>

        <NavLink
          to="/app/profile"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium ${
              isActive ? 'text-blue-600 dark:text-[#19A7FF]' : 'text-slate-500 dark:text-[#9AA9C8]'
            }`
          }
        >
          <User className="h-5 w-5" />
          <span className="mt-0.5">Profile</span>
        </NavLink>
      </nav>

      <TransactionModal
        open={addTxOpen}
        onClose={() => setAddTxOpen(false)}
        defaultDate={(() => {
          if (!location.pathname.startsWith('/app/monthly')) return undefined;
          const m = new URLSearchParams(location.search).get('month');
          const cur = todayIsoDate().slice(0, 7);
          return m && /^\d{4}-\d{2}$/.test(m) && m !== cur ? `${m}-01` : undefined;
        })()}
      />
    </div>
  );
}
