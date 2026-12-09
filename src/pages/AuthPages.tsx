import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, Sparkles } from 'lucide-react';
import { BrandMark } from '../components/shared/BrandMark';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

function mapAuthError(err: unknown): { message: string; isProviderDisabled: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return {
      isProviderDisabled: true,
      message:
        'Google sign-in is not yet enabled in this Firebase project. Enable it in Firebase Console -> Authentication -> Sign-in method -> Google.',
    };
  }
  if (raw.includes('auth/email-already-in-use')) {
    return { isProviderDisabled: false, message: 'An account with this email already exists.' };
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return { isProviderDisabled: false, message: 'Invalid email or password.' };
  }
  if (raw.includes('auth/weak-password')) {
    return { isProviderDisabled: false, message: 'Password must be at least 6 characters.' };
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return { isProviderDisabled: false, message: 'Google sign-in popup was closed.' };
  }
  return { isProviderDisabled: false, message: raw };
}

const inputCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3.5 py-2.5 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#9AA9C8]/60 focus:outline-none focus:ring-2 focus:ring-[#00D6B3]/40 focus:border-[#00D6B3] transition-colors';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function AuthBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen flex items-center justify-center gs-ambient-canvas px-3 sm:px-4 py-8 sm:py-12 overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#19A7FF]/15 blur-3xl gs-float-orb"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#635BFF]/15 blur-3xl gs-float-orb"
      />
      <div className="relative w-full max-w-md">{children}</div>
    </div>
  );
}

export function LoginPage() {
  const { loginWithGoogle, enterDemoMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogle = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      showToast('Signed in with Google', 'success');
      navigate('/app/dashboard');
    } catch (err) {
      setErrorMsg(mapAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="gs-card rounded-2xl p-5 sm:p-8">
        <Link to="/" className="inline-block mb-6">
          <BrandMark />
        </Link>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Welcome to GroovySmart AI
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9AA9C8]">
          Sign in or sign up with Google to access your financial command center.
        </p>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[#FF5D83]/30 bg-[#FF5D83]/10 p-3 text-xs text-rose-700 dark:text-[#FF8FA8] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="mt-6 w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-3 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity disabled:opacity-50"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm">
            <GoogleIcon />
          </span>
          <span>{loading ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#9AA9C8]">
          <Link to="/" className="font-medium hover:text-slate-900 dark:hover:text-[#F5F7FF]">
            Back to home
          </Link>
          <button
            type="button"
            onClick={() => {
              enterDemoMode();
              navigate('/app/dashboard');
            }}
            className="inline-flex items-center gap-1 font-semibold text-[#635BFF] dark:text-[#A78BFA] hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Try Demo Sandbox
          </button>
        </div>
      </div>
    </AuthBackdrop>
  );
}

export function RegisterPage() {
  const { loginWithGoogle, enterDemoMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogle = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      showToast('Account ready', 'success');
      navigate('/onboarding');
    } catch (err) {
      setErrorMsg(mapAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="gs-card rounded-2xl p-5 sm:p-8">
        <Link to="/" className="inline-block mb-6">
          <BrandMark />
        </Link>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Create your GroovySmart AI account
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9AA9C8]">
          Get started instantly with your Google account.
        </p>

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-[#FF5D83]/30 bg-[#FF5D83]/10 p-3 text-xs text-rose-700 dark:text-[#FF8FA8] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={loading}
          className="mt-6 w-full flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-3 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 transition-opacity disabled:opacity-50"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-sm">
            <GoogleIcon />
          </span>
          <span>{loading ? 'Connecting to Google...' : 'Sign Up with Google'}</span>
        </button>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#9AA9C8]">
          <span>
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#19A7FF] hover:text-[#00D6B3]">
              Sign in
            </Link>
          </span>
          <button
            type="button"
            onClick={() => {
              enterDemoMode();
              navigate('/app/dashboard');
            }}
            className="inline-flex items-center gap-1 font-semibold text-[#635BFF] dark:text-[#A78BFA] hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Try Demo Sandbox
          </button>
        </div>
      </div>
    </AuthBackdrop>
  );
}

export function ForgotPasswordPage() {
  const { sendResetEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      await sendResetEmail(email.trim());
      setSent(true);
    } catch (err) {
      setErrorMsg(mapAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="gs-card rounded-2xl p-5 sm:p-8">
        <Link to="/" className="inline-block mb-6">
          <BrandMark />
        </Link>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Reset your password
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#9AA9C8]">
          Enter your registered email address and Firebase will send a password reset link.
        </p>

        {sent ? (
          <div className="mt-6 rounded-xl border border-[#00D6B3]/30 bg-[#00D6B3]/10 p-4 text-sm text-emerald-900 dark:text-[#00D6B3] flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Reset email sent</p>
              <p className="text-xs mt-1 text-slate-700 dark:text-[#9AA9C8]">
                Check your inbox (and spam folder) for the link to set a new password.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {errorMsg && (
              <div className="rounded-xl border border-[#FF5D83]/30 bg-[#FF5D83]/10 p-3 text-xs text-rose-700 dark:text-[#FF8FA8]">
                {errorMsg}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
            >
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-[#9AA9C8]">
          <Link to="/login" className="text-[#19A7FF] hover:text-[#00D6B3] font-semibold">
            Back to Login
          </Link>
        </p>
      </div>
    </AuthBackdrop>
  );
}

export function VerifyEmailPage() {
  const { user, resendVerification, reloadCurrentUser, loginWithGoogle, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const handleCheck = async () => {
    setBusy(true);
    try {
      const refreshed = await reloadCurrentUser();
      if (refreshed?.emailVerified) {
        showToast('Email verified', 'success');
        navigate('/onboarding');
      } else {
        showToast('Not verified yet', 'info', 'Click the verification link sent to your email inbox.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    try {
      await resendVerification();
      showToast('Verification email resent', 'success');
    } catch (err) {
      showToast('Could not resend', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthBackdrop>
      <div className="gs-card rounded-2xl p-5 sm:p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#19A7FF]/15 text-[#19A7FF] border border-[#19A7FF]/25">
          <Mail className="h-6 w-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
          Verify your email address
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#9AA9C8]">
          Our database security rules require a verified email before saving financial records. We sent a verification link to{' '}
          <span className="font-semibold text-slate-900 dark:text-[#F5F7FF]">{user?.email || 'your email'}</span>.
        </p>
        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={handleCheck}
            disabled={busy}
            className="w-full rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] py-2.5 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
          >
            {busy ? 'Checking...' : "I've Verified — Continue"}
          </button>
          <button
            type="button"
            onClick={handleResend}
            disabled={busy}
            className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] py-2.5 text-sm font-semibold text-slate-800 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
          >
            Resend Verification Email
          </button>
          <button
            type="button"
            onClick={async () => {
              await loginWithGoogle();
              navigate('/onboarding');
            }}
            className="w-full rounded-xl border border-[#635BFF]/30 bg-[#635BFF]/10 py-2.5 text-sm font-semibold text-[#635BFF] dark:text-[#A78BFA] hover:bg-[#635BFF]/20"
          >
            Or Continue with Google
          </button>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/login');
          }}
          className="mt-5 text-xs text-slate-500 dark:text-[#9AA9C8] hover:underline"
        >
          Sign out
        </button>
      </div>
    </AuthBackdrop>
  );
}
