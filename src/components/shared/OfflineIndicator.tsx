import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[#FFB547]/40 bg-[#0D1530]/95 backdrop-blur-xl px-4 py-3 text-xs text-[#F5F7FF] shadow-2xl flex items-center gap-3"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFB547]/15 text-[#FFB547]">
        <WifiOff className="h-4 w-4" />
      </div>
      <p className="leading-snug text-[#F5F7FF]/90">
        <span className="font-semibold text-[#FFB547]">Offline mode</span> — cached views remain available. Data will sync automatically once reconnected.
      </p>
    </div>
  );
}
