import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: 'md' | 'lg' | 'xl' | '2xl';
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthCls = {
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
  }[maxWidth];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040714]/75 backdrop-blur-sm p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${widthCls} rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#151D3D] shadow-2xl my-auto max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] flex flex-col text-slate-900 dark:text-[#F5F7FF]`}
      >
        <div className="flex items-start justify-between gap-3 sm:gap-4 border-b border-slate-200 dark:border-white/[0.08] px-4 sm:px-6 py-3.5 sm:py-4 shrink-0">
          <div className="min-w-0">
            <h2 id="modal-title" className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-[#F5F7FF] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-[#9AA9C8] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 dark:text-[#9AA9C8] hover:bg-slate-100 dark:hover:bg-white/[0.08] hover:text-slate-900 dark:hover:text-[#F5F7FF] transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">{children}</div>
      </div>
    </div>
  );
}
