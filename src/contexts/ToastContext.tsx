import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (title: string, type?: ToastType, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, type: ToastType = 'info', message?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
      setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 inset-x-3 z-50 flex flex-col gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:w-full max-w-sm mx-auto md:mx-0 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-xl backdrop-blur-md transition-all ${
              t.type === 'success'
                ? 'bg-white/95 dark:bg-[#151D3D]/95 border-emerald-200 dark:border-[#00D6B3]/35 text-slate-900 dark:text-[#F5F7FF]'
                : t.type === 'error'
                ? 'bg-white/95 dark:bg-[#151D3D]/95 border-red-200 dark:border-[#FF5D83]/40 text-slate-900 dark:text-[#F5F7FF]'
                : 'bg-white/95 dark:bg-[#151D3D]/95 border-slate-200 dark:border-[#19A7FF]/35 text-slate-900 dark:text-[#F5F7FF]'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 className="h-5 w-5 text-[#00D6B3] shrink-0 mt-0.5" />}
            {t.type === 'error' && <AlertTriangle className="h-5 w-5 text-[#FF5D83] shrink-0 mt-0.5" />}
            {t.type === 'info' && <Info className="h-5 w-5 text-[#19A7FF] shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{t.title}</p>
              {t.message && <p className="text-xs text-slate-600 dark:text-[#9AA9C8] mt-0.5">{t.message}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 dark:text-[#9AA9C8] hover:text-slate-600 dark:hover:text-[#F5F7FF] p-0.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
