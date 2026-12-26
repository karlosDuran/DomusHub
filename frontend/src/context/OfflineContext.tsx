import React, { createContext, useContext, useEffect, useState } from 'react';
import { subscribeServerUnavailable } from '../api/client';

interface OfflineContextValue {
  isOffline: boolean;
  isServerSleeping: boolean;
  dismissSleepScreen: boolean;
  setDismissSleepScreen: (v: boolean) => void;
  retryConnection: () => Promise<boolean>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [isServerSleeping, setIsServerSleeping] = useState(false);
  const [dismissSleepScreen, setDismissSleepScreen] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const unsub = subscribeServerUnavailable((unavailable) => {
      setIsServerSleeping(unavailable);
      if (!unavailable) {
        setDismissSleepScreen(false);
      }
    });

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      unsub();
    };
  }, []);

  const retryConnection = async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        setIsServerSleeping(false);
        setIsOffline(false);
        setDismissSleepScreen(false);
        return true;
      }
    } catch {
      // still unavailable
    }
    return false;
  };

  return (
    <OfflineContext.Provider
      value={{
        isOffline,
        isServerSleeping,
        dismissSleepScreen,
        setDismissSleepScreen,
        retryConnection
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error('useOffline must be used inside OfflineProvider');
  return ctx;
}
