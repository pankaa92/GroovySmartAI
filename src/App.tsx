import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { OfflineIndicator } from './components/shared/OfflineIndicator';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FinanceProvider, useFinance } from './contexts/FinanceContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { AccountsPage } from './pages/AccountsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AssistantPage } from './pages/AssistantPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  VerifyEmailPage,
} from './pages/AuthPages';
import { BillsPage } from './pages/BillsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { DashboardPage } from './pages/DashboardPage';
import { GoalsPage } from './pages/GoalsPage';
import { ImportPage } from './pages/ImportPage';
import { LandingPage } from './pages/LandingPage';
import { MonthlyDashboardPage } from './pages/MonthlyDashboardPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReportsPage } from './pages/ReportsPage';
import { SecurityPage } from './pages/SecurityPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, authReady, isDemoMode } = useAuth();
  const { profile, loading } = useFinance();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center gs-ambient-canvas text-sm text-slate-600 dark:text-[#9AA9C8]">
        Initializing GroovySmart AI...
      </div>
    );
  }

  if (isDemoMode) {
    return <AppShell>{children}</AppShell>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.emailVerified) {
    return <Navigate to="/verify-email" replace />;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gs-ambient-canvas text-sm text-slate-600 dark:text-[#9AA9C8]">
        Loading your financial ledger...
      </div>
    );
  }

  if (!profile || !profile.onboardingCompleted) {
    return <Navigate to="/onboarding" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function OnboardingGuard({ children }: { children: ReactNode }) {
  const { user, authReady } = useAuth();
  const { profile, loading } = useFinance();

  if (!authReady || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gs-ambient-canvas text-sm text-slate-600 dark:text-[#9AA9C8]">
        Checking account status...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!user.emailVerified) return <Navigate to="/verify-email" replace />;
  if (profile?.onboardingCompleted) return <Navigate to="/app/dashboard" replace />;

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <FinanceProvider>
              <BrowserRouter>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route
                    path="/onboarding"
                    element={
                      <OnboardingGuard>
                        <OnboardingPage />
                      </OnboardingGuard>
                    }
                  />

                  {/* Protected Application Routes */}
                  <Route
                    path="/app/dashboard"
                    element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/monthly"
                    element={
                      <ProtectedRoute>
                        <MonthlyDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/transactions"
                    element={
                      <ProtectedRoute>
                        <TransactionsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/accounts"
                    element={
                      <ProtectedRoute>
                        <AccountsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/budgets"
                    element={
                      <ProtectedRoute>
                        <BudgetsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/goals"
                    element={
                      <ProtectedRoute>
                        <GoalsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/analytics"
                    element={
                      <ProtectedRoute>
                        <AnalyticsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/bills"
                    element={
                      <ProtectedRoute>
                        <BillsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/assistant"
                    element={
                      <ProtectedRoute>
                        <AssistantPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/import"
                    element={
                      <ProtectedRoute>
                        <ImportPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/reports"
                    element={
                      <ProtectedRoute>
                        <ReportsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/profile"
                    element={
                      <ProtectedRoute>
                        <ProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/settings"
                    element={
                      <ProtectedRoute>
                        <SettingsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/app/security"
                    element={
                      <ProtectedRoute>
                        <SecurityPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="/app" element={<Navigate to="/app/dashboard" replace />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
              <OfflineIndicator />
            </FinanceProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
