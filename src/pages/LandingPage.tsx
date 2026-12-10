import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  ScanLine,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandMark } from '../components/shared/BrandMark';
import { PWAInstallButton } from '../components/shared/PWAInstallButton';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

const PREVIEW_CASHFLOW = [
  { month: 'Jul', income: 132000, expenses: 68500, savings: 63500 },
  { month: 'Aug', income: 135000, expenses: 74200, savings: 60800 },
  { month: 'Sep', income: 140000, expenses: 64100, savings: 75900 },
  { month: 'Oct', income: 142000, expenses: 71800, savings: 70200 },
  { month: 'Nov', income: 145000, expenses: 61400, savings: 83600 },
  { month: 'Dec', income: 145000, expenses: 54300, savings: 90700 },
];

const PREVIEW_BUDGETS = [
  { name: 'Food & Dining', used: 70, spent: '₹3,500', limit: '₹5,000', status: 'Normal' },
  { name: 'Shopping', used: 85, spent: '₹5,100', limit: '₹6,000', status: 'Warning' },
  { name: 'Groceries', used: 52, spent: '₹4,160', limit: '₹8,000', status: 'Normal' },
  { name: 'Transport & Fuel', used: 104, spent: '₹4,160', limit: '₹4,000', status: 'Exceeded' },
];

const FAQS = [
  {
    q: 'Is GroovySmart AI completely free to run without unexpected bills?',
    a: 'Yes. GroovySmart AI is engineered around a strict ₹0-budget architecture using Firebase Auth & Cloud Firestore on the free Spark plan, Cloudflare Pages free hosting, and 100% browser-local Tesseract.js OCR, CSV/Excel parsing, and deterministic financial insights.',
  },
  {
    q: 'How is my financial data isolated from other users?',
    a: 'Every user record is stored strictly under your unique Firebase Authentication UID and protected by deployed Firestore Security Rules that reject cross-user reads, writes, shadow fields, and unverified access at the database layer.',
  },
  {
    q: 'Does receipt scanning send my receipts to external AI servers?',
    a: 'No. Receipt OCR runs locally inside your web browser via Tesseract.js. Nothing is uploaded to paid OCR APIs, and transactions are never created without your explicit confirmation.',
  },
  {
    q: 'Can I export or delete all my data anytime?',
    a: 'Yes. You can export transactions and reports to CSV, Excel (.xlsx), or full JSON backup, and permanently wipe all records and delete your account directly from Security & Privacy.',
  },
];

export function LandingPage() {
  const { user, authReady, isDemoMode, enterDemoMode } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [previewTab, setPreviewTab] = useState<'dashboard' | 'budgets' | 'analytics'>('dashboard');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const isLoggedIn = Boolean(user || isDemoMode);

  const handleTryDemo = () => {
    enterDemoMode();
    navigate('/app/dashboard');
  };

  return (
    <div className="min-h-screen gs-ambient-canvas text-slate-900 dark:text-[#F5F7FF] relative overflow-x-clip">
      {/* Subtle Animated Ambient Background Orbs */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden -z-0 hidden dark:block">
        <div className="gs-float-orb absolute -top-28 right-8 h-96 w-96 rounded-full bg-[#19A7FF]/12 blur-[120px]" />
        <div className="gs-float-orb absolute top-40 -left-24 h-80 w-80 rounded-full bg-[#635BFF]/14 blur-[120px]" />
        <div className="gs-float-orb absolute bottom-0 right-1/3 h-72 w-72 rounded-full bg-[#00D6B3]/10 blur-[110px]" />
      </div>

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-white/[0.08] bg-white/90 dark:bg-[#080D24]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandMark />
          </Link>

          <nav aria-label="Landing Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-[#9AA9C8]">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#preview" className="hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors whitespace-nowrap shrink-0">
              Preview
            </a>
            <a href="#security" className="hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          {/* Mobile Header Actions: Install + Login (before login) or Install + Dashboard (after login) */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <PWAInstallButton variant="header-mobile" />
            {(authReady || isLoggedIn) && (
              <Link
                to={isLoggedIn ? '/app/dashboard' : '/login'}
                className="rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-3 py-1.5 text-xs font-semibold text-[#080D24] shadow-[0_0_16px_rgba(0,214,179,0.28)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 min-h-[36px] inline-flex items-center"
              >
                {isLoggedIn ? 'Dashboard' : 'Login'}
              </Link>
            )}
          </div>

          {/* Desktop Header Actions — preserved unchanged */}
          <div className="hidden md:flex items-center gap-4 shrink-0">
            {(authReady || isLoggedIn) && (
              <Link
                to={isLoggedIn ? '/app/dashboard' : '/login'}
                className="text-sm font-medium text-slate-700 dark:text-[#9AA9C8] hover:text-blue-600 dark:hover:text-[#00D6B3] transition-colors whitespace-nowrap shrink-0"
              >
                {isLoggedIn ? 'Open Dashboard' : 'Login'}
              </Link>
            )}
            <Link
              to={isLoggedIn ? '/app/dashboard' : '/register'}
              className="rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-4 py-2 text-xs font-semibold text-[#080D24] shadow-[0_0_20px_rgba(0,214,179,0.28)] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-blue-600 dark:text-[#00D6B3] mb-3">
              Personal Finance Platform · Private Multi-User Architecture
            </p>
            <h1
              className="font-display font-extrabold tracking-tight text-slate-900 dark:text-[#F5F7FF] leading-[1.08] max-w-2xl"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.65rem)', textWrap: 'balance' }}
            >
              Take Control of Your Money.{' '}
              <span className="bg-gradient-to-r from-[#00D6B3] via-[#19A7FF] to-[#635BFF] bg-clip-text text-transparent">
                Build a Smarter Financial Future.
              </span>
            </h1>
            <p className="mt-5 text-base lg:text-lg text-slate-600 dark:text-[#9AA9C8] leading-relaxed max-w-xl">
              Track accounts, income, expenses, budgets, bills, and savings goals in one unified ledger. Scan receipts right in your browser, import bank CSV or Excel files, and uncover insights with deterministic local financial intelligence.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={isLoggedIn ? '/app/dashboard' : '/register'}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] px-5 sm:px-6 py-3 text-sm font-bold text-[#080D24] shadow-[0_0_28px_rgba(0,214,179,0.32)] hover:opacity-95 transition-opacity"
              >
                <span>{isLoggedIn ? 'Open Dashboard' : 'Get Started Free'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {authReady && !isLoggedIn && (
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#151D3D]/80 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-[#F5F7FF] hover:border-[#19A7FF]/50 transition-colors"
                >
                  Login
                </Link>
              )}
              <button
                type="button"
                onClick={handleTryDemo}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-purple-200 dark:border-[#635BFF]/40 bg-purple-50 dark:bg-[#635BFF]/15 px-4 py-3 text-sm font-semibold text-purple-700 dark:text-[#A78BFA] hover:bg-purple-100 dark:hover:bg-[#635BFF]/25 transition-colors"
              >
                Explore Interactive Demo
              </button>
              <div className="md:hidden">
                <PWAInstallButton variant="hero" />
              </div>
            </div>

            <div className="mt-9 pt-6 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-1 min-[400px]:grid-cols-3 gap-4 sm:gap-6 max-w-lg">
              <div>
                <p className="font-mono text-lg font-bold text-slate-900 dark:text-[#00D6B3] tabular-nums">100%</p>
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Browser-local OCR & CSV</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-slate-900 dark:text-[#19A7FF] tabular-nums">UID-Locked</p>
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Firestore Security Rules</p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-slate-900 dark:text-[#A78BFA] tabular-nums">6 Types</p>
                <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">Transfers, loans & refunds</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[240px] sm:min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 dark:border-[#19A7FF]/30 bg-[#0D1530] shadow-[0_24px_60px_-20px_rgba(25,167,255,0.28)] relative group">
              <img
                src="/assets/aistudio/FinSmart_AI_Finance_Dashboard_a4813f1f.png"
                alt="GroovySmart AI Midnight Emerald interactive personal finance dashboard"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    '/src/assets/images/hero_finsmart_workspace_1796729567092.jpg';
                }}
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080D24]/90 via-[#080D24]/25 to-transparent flex items-end p-6">
                <div className="text-[#F5F7FF]">
                  <p className="text-xs text-[#00D6B3] font-semibold">Integer Minor-Unit Accounting</p>
                  <p className="font-display text-lg font-bold mt-0.5">
                    Atomic balance updates across savings, cards, investments, and loans
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Previews: Dashboard, Budget Management, Financial Analytics */}
      <section id="preview" className="relative z-10 border-y border-slate-200 dark:border-white/[0.07] bg-white/70 dark:bg-[#0D1530]/60 backdrop-blur-md py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="text-xs font-semibold text-blue-600 dark:text-[#19A7FF] mb-2">Interactive Product Preview</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
                Clarity across every rupee and account
              </h2>
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080D24] border border-slate-200 dark:border-white/[0.08] self-start max-w-full">
              {(
                [
                  { id: 'dashboard', label: 'Dashboard Preview' },
                  { id: 'budgets', label: 'Budget Management' },
                  { id: 'analytics', label: 'Financial Analytics' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPreviewTab(tab.id)}
                  className={`px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap ${
                    previewTab === tab.id
                      ? 'bg-gradient-to-r from-[#19A7FF] to-[#635BFF] text-white shadow-[0_0_18px_rgba(25,167,255,0.3)]'
                      : 'text-slate-600 dark:text-[#9AA9C8] hover:text-slate-900 dark:hover:text-[#F5F7FF]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="gs-card p-4 sm:p-6 lg:p-8">
            {previewTab === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {[
                    {
                      label: 'Total Balance',
                      val: '₹5,85,350',
                      delta: '+4.2% this month',
                      accent: 'from-[#19A7FF]/25 to-[#151D3D]/60 border-[#19A7FF]/30 text-[#19A7FF]',
                    },
                    {
                      label: 'Monthly Income',
                      val: '₹1,45,000',
                      delta: 'Salary + Freelance',
                      accent: 'from-[#00D6B3]/25 to-[#151D3D]/60 border-[#00D6B3]/30 text-[#00D6B3]',
                    },
                    {
                      label: 'Net Expenses',
                      val: '₹54,300',
                      delta: 'After ₹1,950 refund',
                      accent: 'from-[#FF5D83]/25 to-[#151D3D]/60 border-[#FF5D83]/30 text-[#FF5D83]',
                    },
                    {
                      label: 'Monthly Savings',
                      val: '+₹90,700',
                      delta: '62.5% savings rate',
                      accent: 'from-[#635BFF]/25 to-[#151D3D]/60 border-[#635BFF]/30 text-[#A78BFA]',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className={`rounded-2xl border bg-slate-50 dark:bg-gradient-to-br ${kpi.accent} p-4`}
                    >
                      <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">{kpi.label}</p>
                      <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums">
                        {kpi.val}
                      </p>
                      <p className="mt-1 text-xs font-medium">{kpi.delta}</p>
                    </div>
                  ))}
                </div>
                <div className="h-72 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080D24]/70 p-4">
                  <p className="text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] mb-3">
                    6-Month Income vs Expenses (Sample Preview)
                  </p>
                  <ResponsiveContainer width="100%" height="88%">
                    <BarChart data={PREVIEW_CASHFLOW}>
                      <defs>
                        <linearGradient id="landInc" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#19A7FF" />
                          <stop offset="100%" stopColor="#00D6B3" />
                        </linearGradient>
                        <linearGradient id="landExp" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#635BFF" />
                          <stop offset="100%" stopColor="#A78BFA" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} />
                      <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0D1530',
                          borderColor: 'rgba(255,255,255,0.12)',
                          borderRadius: '12px',
                          color: '#F5F7FF',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="income" name="Income" fill="url(#landInc)" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="expenses" name="Expenses" fill="url(#landExp)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {previewTab === 'budgets' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PREVIEW_BUDGETS.map((b) => (
                  <div
                    key={b.name}
                    className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080D24]/70 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold">{b.name}</h3>
                      <span
                        className={`text-xs font-semibold ${
                          b.status === 'Exceeded'
                            ? 'text-[#FF5D83]'
                            : b.status === 'Warning'
                            ? 'text-[#FFB547]'
                            : 'text-[#00D6B3]'
                        }`}
                      >
                        {b.status} · {b.used}%
                      </span>
                    </div>
                    <div className="mt-3 h-2.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          b.status === 'Exceeded'
                            ? 'bg-[#FF5D83]'
                            : b.status === 'Warning'
                            ? 'bg-[#FFB547]'
                            : 'bg-gradient-to-r from-[#00D6B3] to-[#19A7FF]'
                        }`}
                        style={{ width: `${Math.min(100, b.used)}%` }}
                      />
                    </div>
                    <p className="mt-2.5 text-xs text-slate-500 dark:text-[#9AA9C8] tabular-nums">
                      {b.spent} spent of {b.limit} monthly limit
                    </p>
                  </div>
                ))}
              </div>
            )}

            {previewTab === 'analytics' && (
              <div className="h-80 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080D24]/70 p-5">
                <p className="text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] mb-3">
                  Monthly Net Savings Trajectory (Sample Preview)
                </p>
                <ResponsiveContainer width="100%" height="88%">
                  <AreaChart data={PREVIEW_CASHFLOW}>
                    <defs>
                      <linearGradient id="landSav" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#00D6B3" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#00D6B3" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#9AA9C8" opacity={0.14} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#9AA9C8' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0D1530',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '12px',
                        color: '#F5F7FF',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="savings"
                      name="Net Savings"
                      stroke="#00D6B3"
                      strokeWidth={2.5}
                      fill="url(#landSav)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Bento Capabilities */}
      <section id="features" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <div className="max-w-2xl mb-10 sm:mb-12">
          <p className="text-xs font-semibold text-purple-700 dark:text-[#A78BFA] mb-2">Core Capabilities</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F5F7FF]">
            Built for real personal accounting, not vanity charts
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 gs-card gs-card-hover p-5 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#19A7FF]/15 text-[#19A7FF] border border-[#19A7FF]/30 mb-4">
                <Wallet className="h-5 w-5" />
              </div>
              <h3 className="font-display text-xl font-bold">
                01. Multi-Account Double-Entry Discipline
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C8] leading-relaxed max-w-xl">
                Track Savings, Current, Cash, Credit Cards, Digital Wallets, Investments, and Loans in integer minor units. Transfers never inflate income or expenses, refunds reduce net spend accurately, and loan repayments track principal vs interest separately.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-white/[0.08] flex flex-wrap gap-3 sm:gap-6 text-xs text-slate-500 dark:text-[#9AA9C8]">
              <span>Atomic Firestore Transactions</span>
              <span>·</span>
              <span>Safe Archive & Account Migration</span>
              <span>·</span>
              <span>Multi-Currency Ready</span>
            </div>
          </div>

          <div className="gs-card gs-card-hover p-5 sm:p-7">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00D6B3]/15 text-[#00D6B3] border border-[#00D6B3]/30 mb-4">
              <ScanLine className="h-5 w-5" />
            </div>
            <h3 className="font-display text-xl font-bold">02. Browser Receipt OCR</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C8] leading-relaxed">
              Scan paper receipts directly in your browser using Tesseract.js. Extracts merchant, date, and total into an editable review form with zero cloud OCR fees.
            </p>
          </div>

          <div className="gs-card gs-card-hover p-5 sm:p-7">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#19A7FF]/15 text-[#19A7FF] border border-[#19A7FF]/30 mb-4">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="font-display text-xl font-bold">03. CSV & Excel Import</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C8] leading-relaxed">
              Parse bank statements locally, map columns interactively, detect duplicate entries before committing, and export clean CSV, Excel, or printable reports.
            </p>
          </div>

          <div className="md:col-span-2 gs-card gs-card-hover p-5 sm:p-7 border-purple-200 dark:border-[#635BFF]/35">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#635BFF]/20 text-[#A78BFA] border border-[#635BFF]/40 mb-4">
                  <Bot className="h-5 w-5" />
                </div>
                <h3 className="font-display text-xl font-bold">04. Local Rule-Based Finance Assistant</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C8] leading-relaxed">
                  Ask natural questions about monthly spending, top categories, budget headroom, upcoming bills, and savings scenarios. Answers are computed deterministically from your real records without sending data to third-party LLM APIs.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-[#635BFF]/30 bg-slate-50 dark:bg-[#080D24]/80 p-4 space-y-2.5 text-xs">
                <p className="font-semibold text-slate-800 dark:text-[#F5F7FF]">
                  “How much more can I save if I reduce shopping expenses?”
                </p>
                <p className="text-slate-600 dark:text-[#9AA9C8] leading-relaxed">
                  Computed from your current month ledger: Reducing Shopping by 20% saves an estimated{' '}
                  <span className="text-[#00D6B3] font-semibold">₹1,370/month</span> (₹16,440/year).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Security Section */}
      <section id="security" className="relative z-10 border-t border-slate-200 dark:border-white/[0.07] bg-[#0D1530] text-[#F5F7FF] py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-center">
          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-white/10 shadow-[0_20px_50px_-18px_rgba(99,91,255,0.35)]">
              <img
                src="/src/assets/images/feature_security_vault_1796729567199.jpg"
                alt="Layered security and user data isolation visual"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#00D6B3]">
              <ShieldCheck className="h-4 w-4" />
              <span>Privacy & Zero-Trust Architecture</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7FF]">
              Your ledger belongs strictly to your Firebase UID
            </h2>
            <p className="text-sm lg:text-base text-[#9AA9C8] leading-relaxed">
              GroovySmart AI never asks for bank passwords, UPI PINs, or card CVVs. Every account, transaction, budget, and goal is stored inside your private Firestore subcollections and protected by strict database-level security rules.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-2xl border border-white/10 bg-[#151D3D]/80 p-4">
                <Lock className="h-5 w-5 text-[#19A7FF] mb-2" />
                <p className="font-semibold text-sm">Verified UID Rules</p>
                <p className="text-xs text-[#9AA9C8] mt-1">
                  All private writes verify authentication, email verification, strict schema keys, and server timestamps.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#151D3D]/80 p-4">
                <TrendingUp className="h-5 w-5 text-[#00D6B3] mb-2" />
                <p className="font-semibold text-sm">Full Portability & Deletion</p>
                <p className="text-xs text-[#9AA9C8] mt-1">
                  Export your entire ledger to JSON/CSV anytime, or permanently wipe all records and delete your account.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-center mb-8 sm:mb-10">
          Frequently Asked Questions
        </h2>
        <div className="divide-y divide-slate-200 dark:divide-white/[0.08] border-y border-slate-200 dark:border-white/[0.08]">
          {FAQS.map((item, idx) => (
            <div key={item.q} className="py-5">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full flex items-center justify-between gap-4 text-left font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-[#F5F7FF]"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 dark:text-[#9AA9C8] transition-transform ${
                    openFaq === idx ? 'rotate-180 text-[#00D6B3]' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <p className="mt-3 text-sm text-slate-600 dark:text-[#9AA9C8] leading-relaxed">
                  {item.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#080D24] py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#9AA9C8]">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 sm:gap-4">
            <BrandMark />
            <span className="hidden sm:inline">·</span>
            <span>Free-first personal finance management</span>
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              className="hover:text-slate-900 dark:hover:text-[#00D6B3] transition-colors"
            >
              Switch to {resolvedTheme === 'dark' ? 'Light' : 'Dark'} Mode
            </button>
            {isLoggedIn ? (
              <Link to="/app/dashboard" className="hover:text-slate-900 dark:hover:text-[#00D6B3]">
                Open Dashboard
              </Link>
            ) : (
              authReady && (
                <>
                  <Link to="/login" className="hover:text-slate-900 dark:hover:text-[#F5F7FF]">
                    Login
                  </Link>
                  <Link to="/register" className="hover:text-slate-900 dark:hover:text-[#00D6B3]">
                    Create Account
                  </Link>
                </>
              )
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
