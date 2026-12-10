import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled =
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone));

const subscribers = new Set<() => void>();
let listenersAttached = false;

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function attachGlobalListeners() {
  if (listenersAttached || typeof window === 'undefined') return;
  listenersAttached = true;

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  const syncDisplayMode = () => {
    const standalone =
      mediaQuery.matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone !== globalIsInstalled) {
      globalIsInstalled = standalone;
      notifySubscribers();
    }
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    notifySubscribers();
  });

  mediaQuery.addEventListener('change', syncDisplayMode);
}

attachGlobalListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);

  useEffect(() => {
    attachGlobalListeners();
    const onChange = () => setTick((t) => t + 1);
    subscribers.add(onChange);
    return () => {
      subscribers.delete(onChange);
    };
  }, []);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const isMobile =
    isIOS || /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!globalDeferredPrompt) return 'unavailable';
    const promptEvent = globalDeferredPrompt;
    globalDeferredPrompt = null;
    notifySubscribers();
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      return outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    isInstallable: Boolean(globalDeferredPrompt) && !globalIsInstalled,
    isInstalled: globalIsInstalled,
    isIOS: isIOS && !globalIsInstalled,
    isMobile,
    isInIframe,
    install,
  };
}
