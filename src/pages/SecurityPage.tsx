import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, KeyRound, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { useAuth } from '../contexts/AuthContext';
import { useFinance } from '../contexts/FinanceContext';
import { useToast } from '../contexts/ToastContext';
import { buildExportRows, exportJsonBackup, exportRowsToCsv } from '../services/exportService';
import { deleteAllUserDataAndAccount } from '../services/financeService';

export function SecurityPage() {
  const { user, isDemoMode, exitDemoMode, logout, sendResetEmail } = useAuth();
  const { profile, accounts, categories, transactions, budgets, savingsGoals, recurringPayments } =
    useFinance();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handlePasswordReset = async () => {
    if (!user?.email) {
      showToast('Unavailable in Demo Mode', 'info');
      return;
    }
    try {
      await sendResetEmail(user.email);
      showToast('Password reset link sent', 'success', `Check ${user.email} to update your password.`);
    } catch (err) {
      showToast('Reset failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleExportJson = () => {
    exportJsonBackup(
      {
        exportedAt: new Date().toISOString(),
        profile,
        accounts,
        categories,
        transactions,
        budgets,
        savingsGoals,
        recurringPayments,
      },
      `groovysmart-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    showToast('Full JSON backup downloaded', 'success');
  };

  const handleExportCsv = () => {
    const rows = buildExportRows(transactions, accounts, categories);
    exportRowsToCsv(rows, `groovysmart-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast('Transactions CSV downloaded', 'success');
  };

  const handleDeleteAccount = async () => {
    if (isDemoMode) {
      exitDemoMode();
      navigate('/');
      return;
    }
    if (!user) return;
    setDeleting(true);
    try {
      await deleteAllUserDataAndAccount(user.uid);
      showToast('Account and all financial records deleted', 'success');
      navigate('/');
    } catch (err) {
      showToast(
        'Re-authentication may be required',
        'error',
        err instanceof Error
          ? err.message
          : 'Please log out and sign back in recently before deleting your account.'
      );
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Security &amp; Privacy
        </h2>
        <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
          Manage credentials, export personal data, review privacy guarantees, or delete your account.
        </p>
      </div>

      {/* Privacy Guarantee Card */}
      <div className="gs-card rounded-2xl p-4 sm:p-6 space-y-3 bg-gradient-to-br from-emerald-50/50 via-white to-sky-50/40 dark:from-[#0C2B3B]/80 dark:via-[#151D3D]/95 dark:to-[#0E2246]/90 border-emerald-200/70 dark:border-[#00D6B3]/25">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-[#00D6B3] font-display font-bold text-sm">
          <ShieldCheck className="h-5 w-5" />
          <span>GroovySmart AI Free-First &amp; Zero-Credential Guarantee</span>
        </div>
        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-[#9AA9C8] leading-relaxed list-disc pl-4">
          <li>Every private Firestore document is isolated by your verified Firebase Authentication UID.</li>
          <li>GroovySmart AI never collects or stores banking passwords, UPI PINs, or card CVVs.</li>
          <li>Receipt OCR (Tesseract.js), CSV/Excel parsing, and financial insights run locally in your browser.</li>
          <li>Built on Firebase Spark free tier + Cloudflare Pages free tier without paid cloud functions.</li>
        </ul>
      </div>

      {/* Actions */}
      <div className="gs-card rounded-2xl divide-y divide-slate-200/70 dark:divide-white/10">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
              Change / Reset Password
            </p>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
              Send a Firebase Authentication password reset link to your verified email.
            </p>
          </div>
          <button
            type="button"
            onClick={handlePasswordReset}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5 shrink-0 self-start sm:self-auto"
          >
            <KeyRound className="h-4 w-4 text-[#19A7FF]" />
            Send Reset Email
          </button>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">
              Export Personal Data
            </p>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
              Download all accounts, transactions, budgets, goals, and bills in JSON or CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-white/10 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <Download className="h-3.5 w-3.5 text-[#19A7FF]" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-3.5 py-2 text-xs font-semibold text-[#080D24] shadow-md shadow-[#00D6B3]/15 hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              JSON Backup
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold text-slate-900 dark:text-[#F5F7FF]">Sign Out</p>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
              End your current authenticated session on this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              if (isDemoMode) exitDemoMode();
              else await logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5 shrink-0 self-start sm:self-auto"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>
        </div>

        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-sm font-bold text-rose-600 dark:text-[#FF5D83]">
              Delete Account &amp; All Financial Data
            </p>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
              Permanently deletes all Firestore subcollections, profile document, and your Firebase Auth account.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#FF5D83] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 shrink-0 self-start sm:self-auto"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteAccount}
        title="Permanently Delete Account?"
        description="This action cannot be undone. All accounts, transactions, budgets, savings goals, recurring bills, and your Firebase Auth credentials will be permanently removed."
        confirmLabel="Yes, Delete Everything"
        danger
        loading={deleting}
      />
    </div>
  );
}
