'use client';

import { useCallback, useEffect, useState } from 'react';
import type { MyEntitlementsResponse } from '@creatorconnect/contracts';
import { monetizationService } from '../lib/monetization/monetization-service';
import { useAuth } from '../providers/auth-provider';

export interface UseEntitlementsResult {
  entitlements: MyEntitlementsResponse | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useEntitlements(): UseEntitlementsResult {
  const { user, accessToken } = useAuth();
  const [entitlements, setEntitlements] = useState<MyEntitlementsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEntitlements = useCallback(
    async (signal?: AbortSignal) => {
      if (!user || !accessToken) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await monetizationService.getMyEntitlements(accessToken, signal);
        if (!signal?.aborted) {
          setEntitlements(res);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load feature entitlements.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [user, accessToken],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchEntitlements(controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchEntitlements]);

  const refresh = useCallback(async () => {
    await fetchEntitlements();
  }, [fetchEntitlements]);

  return {
    entitlements,
    loading,
    error,
    refresh,
  };
}
