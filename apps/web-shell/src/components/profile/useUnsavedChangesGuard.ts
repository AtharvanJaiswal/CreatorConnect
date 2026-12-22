'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createNormalizedSnapshot, isSnapshotDirty } from '../../lib/profile-validation';

export function useUnsavedChangesGuard<T>(currentState: T) {
  const router = useRouter();
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const isDirty = isSnapshotDirty(currentState, savedSnapshot);

  const markSavedSnapshot = useCallback((stateSnapshot: T) => {
    setSavedSnapshot(createNormalizedSnapshot(stateSnapshot));
  }, []);

  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const navigateWithGuard = useCallback(
    (href: string) => {
      if (isDirty) {
        setPendingHref(href);
        return;
      }
      router.push(href);
    },
    [isDirty, router],
  );

  const keepEditing = useCallback(() => {
    setPendingHref(null);
  }, []);

  const discardAndNavigate = useCallback(() => {
    if (pendingHref) {
      const target = pendingHref;
      setPendingHref(null);
      router.push(target);
    }
  }, [pendingHref, router]);

  return {
    isDirty,
    modalOpen: Boolean(pendingHref),
    markSavedSnapshot,
    navigateWithGuard,
    keepEditing,
    discardAndNavigate,
  };
}
