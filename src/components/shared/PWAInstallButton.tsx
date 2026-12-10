import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  ExternalLink,
  Laptop,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'header-mobile' | 'drawer' | 'hero';
  onActionDone?: () => void;
}

export function PWAInstallButton({ variant = 'header', onActionDone }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isMobile, isInIframe, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== 'unavailable') {
        onActionDone?.();
        return;
      }
    }
    setShowGuideModal(true);
  };

  const guideModal =
    showGuideModal && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-[#040714]/80 backdrop-blur-xs p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuideModal(false);
            }}
          >
            <div className="w-full max-w-md max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1530] p-5 sm:p-6 shadow-2xl text-slate-900 dark:text-[#F5F7FF]">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D6B3]/20 to-[#19A7FF]/20 border border-[#00D6B3]/30 text-[#00D6B3]">
                    {isMobile ? <Smartphone className="h-5 w-5" /> : <Laptop className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <h2 id="pwa-install-guide-title" className="font-display text-base font-bold truncate">
                      Install GroovySmart AI
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#9AA9C8]">
                      {isIOS
                        ? 'Add to your iPhone or iPad Home Screen'
                        : 'Install as a mobile app on your device'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Close install instructions"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:text-[#9AA9C8] dark:hover:text-white shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isInIframe && !isInstallable ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-xl border border-[#19A7FF]/30 bg-[#19A7FF]/10 p-4 text-sm text-slate-700 dark:text-[#F5F7FF]/90 leading-relaxed">
                    Browsers block app installation while running inside an embedded preview frame. Open GroovySmart AI in its own browser tab, then tap <strong>Install</strong> to add it to your Home Screen.
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowGuideModal(false)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] py-2.5 px-4 text-sm font-bold text-[#080D24] hover:opacity-95 transition-opacity"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Open in New Tab</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setShowGuideModal(false)}
                      className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] py-2.5 px-4 text-sm font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {isIOS ? (
                    <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-[#F5F7FF]/90">
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#19A7FF]/20 text-xs font-bold text-[#19A7FF]">
                          1
                        </span>
                        <span className="flex items-center gap-1.5 flex-wrap">
                          Tap the <Share className="inline h-4 w-4 text-[#19A7FF]" /> <strong>Share</strong> button in Safari&apos;s toolbar.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#635BFF]/20 text-xs font-bold text-[#A78BFA]">
                          2
                        </span>
                        <span className="flex items-center gap-1.5 flex-wrap">
                          Scroll down and tap <PlusSquare className="inline h-4 w-4 text-[#00D6B3]" /> <strong>Add to Home Screen</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00D6B3]/20 text-xs font-bold text-[#00D6B3]">
                          3
                        </span>
                        <span>
                          Tap <strong>Add</strong> in the top-right corner to launch GroovySmart AI like a native app.
                        </span>
                      </li>
                    </ol>
                  ) : (
                    <ol className="mt-5 space-y-3 text-sm text-slate-700 dark:text-[#F5F7FF]/90">
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#19A7FF]/20 text-xs font-bold text-[#19A7FF]">
                          1
                        </span>
                        <span className="flex items-center gap-1.5 flex-wrap">
                          Open your browser menu <MoreVertical className="inline h-4 w-4 text-[#19A7FF]" /> in the top-right corner of Chrome or Edge.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#635BFF]/20 text-xs font-bold text-[#A78BFA]">
                          2
                        </span>
                        <span className="flex items-center gap-1.5 flex-wrap">
                          Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#151D3D]/70 p-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00D6B3]/20 text-xs font-bold text-[#00D6B3]">
                          3
                        </span>
                        <span>
                          Confirm <strong>Install</strong> to add GroovySmart AI to your home screen with offline support.
                        </span>
                      </li>
                    </ol>
                  )}

                  <div className="mt-5 flex items-center gap-2.5">
                    {isInstallable && (
                      <button
                        type="button"
                        onClick={async () => {
                          await install();
                          setShowGuideModal(false);
                          onActionDone?.();
                        }}
                        className="flex-1 rounded-xl bg-gradient-to-r from-[#00D6B3] to-[#19A7FF] py-2.5 text-sm font-bold text-[#080D24] hover:opacity-95 transition-opacity"
                      >
                        Install Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowGuideModal(false)}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] py-2.5 text-sm font-semibold text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-200 dark:hover:bg-white/10 transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {variant === 'drawer' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#00D6B3] bg-[#00D6B3]/10 border border-[#00D6B3]/25 hover:bg-[#00D6B3]/20 transition-colors min-h-[44px]"
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Install Mobile App</span>
        </button>
      ) : variant === 'hero' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#00D6B3]/40 bg-[#00D6B3]/10 px-4 py-3 text-sm font-semibold text-teal-800 dark:text-[#00D6B3] hover:bg-[#00D6B3]/20 transition-colors whitespace-nowrap min-h-[44px]"
        >
          <Download className="h-4 w-4 shrink-0" />
          <span>Install App</span>
        </button>
      ) : variant === 'header-mobile' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install GroovySmart AI mobile app"
          className="inline-flex items-center gap-1 rounded-xl border border-[#00D6B3]/40 bg-[#00D6B3]/12 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:text-[#00D6B3] hover:bg-[#00D6B3]/20 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install GroovySmart AI mobile app"
          title="Install Mobile App"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D6B3]/35 bg-[#00D6B3]/10 px-2.5 py-2 text-xs font-semibold text-teal-800 dark:text-[#00D6B3] hover:bg-[#00D6B3]/20 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Install</span>
        </button>
      )}

      {guideModal}
    </>
  );
}
