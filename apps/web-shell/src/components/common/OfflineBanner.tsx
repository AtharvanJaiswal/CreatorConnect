'use client';

import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * DLG-10: Offline / No Connection Banner.
 * Keeps cached/loaded UI visible while notifying the user.
 */
export function OfflineBanner({ onRetry }: { onRetry?: (() => void) | undefined }) {
  const [isOffline, setIsOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOffline(!window.navigator.onLine);

    const onOffline = () => {
      setIsOffline(true);
      setDismissed(false);
    };
    const onOnline = () => {
      setIsOffline(false);
      setDismissed(false);
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!isOffline || dismissed) return null;

  return (
    <div
      role="status"
      className="bg-[#14110F] text-white px-4 py-2 text-[12px] font-bold flex flex-wrap items-center justify-center gap-3 border-b border-white/10"
    >
      <span className="inline-flex items-center gap-1.5 text-[#FFD64A]">
        <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
        <span>You&apos;re offline — showing cached data where available.</span>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (onRetry) onRetry();
            else if (typeof window !== 'undefined') window.location.reload();
          }}
          className="px-2.5 py-0.5 rounded-full bg-[#FFD64A] text-[#14110F] text-[11px] font-extrabold"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-white/75 hover:text-white underline text-[11px]"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
