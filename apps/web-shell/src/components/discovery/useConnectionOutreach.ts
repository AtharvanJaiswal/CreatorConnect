'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../lib/api-client';
import { discoveryService } from '../../lib/discovery-service';

export interface ConnectionToastState {
  targetName: string | null;
  targetHandle?: string | undefined;
  state: 'idle' | 'undoable' | 'sending' | 'confirmed' | 'error';
  remainingQuota?: number | null | undefined;
  errorMessage?: string | null | undefined;
}

export function useConnectionOutreach(token?: string | null) {
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [toast, setToast] = useState<ConnectionToastState>({
    targetName: null,
    state: 'idle',
  });
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [limitDetail, setLimitDetail] = useState<string | null>(null);

  const clearTimers = useCallback(() => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (dismissTimerRef.current !== null) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const dismissToast = useCallback(() => {
    clearTimers();
    setToast({ targetName: null, state: 'idle' });
  }, [clearTimers]);

  const undoPendingRequest = useCallback(() => {
    clearTimers();
    setToast({ targetName: null, state: 'idle' });
  }, [clearTimers]);

  const sendConnection = useCallback(
    (target: { userId: string; name: string; handle?: string; note?: string }) => {
      clearTimers();

      setToast({
        targetName: target.name,
        targetHandle: target.handle,
        state: 'undoable',
      });

      // 2-second optimistic undo window before sending irreversible request to API
      undoTimerRef.current = setTimeout(async () => {
        undoTimerRef.current = null;
        setToast((prev) => ({ ...prev, state: 'sending' }));

        try {
          const res = await discoveryService.sendConnectionRequest(
            target.userId,
            target.note,
            token,
          );
          setToast({
            targetName: target.name,
            targetHandle: target.handle,
            state: 'confirmed',
            remainingQuota: res.remainingQuota,
          });
          dismissTimerRef.current = setTimeout(() => {
            setToast({ targetName: null, state: 'idle' });
          }, 3500);
        } catch (err: unknown) {
          if (err instanceof ApiError && err.status === 403) {
            setToast({ targetName: null, state: 'idle' });
            setLimitDetail(err.message);
            setLimitModalOpen(true);
            return;
          }
          setToast({
            targetName: target.name,
            targetHandle: target.handle,
            state: 'error',
            errorMessage: err instanceof Error ? err.message : 'Unable to send connection request.',
          });
        }
      }, 2000);
    },
    [clearTimers, token],
  );

  return {
    toast,
    limitModalOpen,
    limitDetail,
    closeLimitModal: () => setLimitModalOpen(false),
    sendConnection,
    undoPendingRequest,
    dismissToast,
  };
}
