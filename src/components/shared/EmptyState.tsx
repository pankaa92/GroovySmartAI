import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="gs-card flex flex-col items-center justify-center border-dashed border-slate-300 dark:border-white/15 px-6 py-12 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#19A7FF]/20 via-[#635BFF]/20 to-[#00D6B3]/20 border border-slate-200 dark:border-white/10 text-blue-600 dark:text-[#00D6B3]">
        {icon}
      </div>
      <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F5F7FF]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-[#9AA9C8] leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#635BFF] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(25,167,255,0.28)] hover:opacity-95 transition-opacity"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
