'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Sparkles, X } from 'lucide-react';
import type { NotificationItem } from '@creatorconnect/contracts';
import { useAuth } from './auth-provider';
import { dashboardService } from '../lib/dashboard-service';
import {
  useFirebaseNotifications,
  type PushPermissionState,
} from '../hooks/useFirebaseNotifications';
import {
  applyIncomingNotificationToBellState,
  filterBellNotifications,
} from '../components/notifications/NotificationBellDropdown';

export interface NotificationsContextValue {
  unreadCount: number;
  items: NotificationItem[];
  loading: boolean;
  markingAll: boolean;
  error: string | null;
  isConfigured: boolean;
  permission: PushPermissionState;
  registering: boolean;
  fetchNotifications: () => Promise<void>;
  markItemRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  enableBrowserPush: () => Promise<string | null>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

export function useNotificationsOptional(): NotificationsContextValue | null {
  return useContext(NotificationsContext);
}

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { user, accessToken } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const inflightFetchRef = useRef<Promise<void> | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!accessToken || !user?.id) {
      setItems([]);
      setUnreadCount(0);
      setError(null);
      return;
    }
    if (inflightFetchRef.current) {
      return inflightFetchRef.current;
    }

    setLoading(true);
    const run = (async () => {
      try {
        const res = await dashboardService.listNotifications({ limit: 8 }, accessToken);
        const bellItems = filterBellNotifications(res.items || []);
        for (const item of bellItems) {
          knownIdsRef.current.add(item.id);
        }
        setItems(bellItems);
        setUnreadCount(res.unreadCount ?? 0);
        setError(null);
      } catch (err) {
        console.warn('[notifications] Failed to load bell alerts:', err);
        setError(err instanceof Error ? err.message : 'Unable to load notifications.');
      } finally {
        setLoading(false);
      }
    })();

    inflightFetchRef.current = run.finally(() => {
      if (inflightFetchRef.current === run) {
        inflightFetchRef.current = null;
      }
    });
    return inflightFetchRef.current;
  }, [accessToken, user?.id]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const handleNotificationNew = useCallback((incoming: NotificationItem) => {
    setItems((prev) => {
      const next = applyIncomingNotificationToBellState(prev, 0, incoming, knownIdsRef.current);
      if (incoming.id && !incoming.readAt) {
        setUnreadCount((prevCount) => {
          // knownIdsRef already updated when filter passes; recompute delta safely below
          return prevCount;
        });
      }
      return next.items;
    });
  }, []);

  const handleIncomingNotification = useCallback((incoming: NotificationItem) => {
    let unreadDelta = 0;
    setItems((prev) => {
      const prevKnown = knownIdsRef.current.has(incoming.id);
      const next = applyIncomingNotificationToBellState(prev, 0, incoming, knownIdsRef.current);
      unreadDelta = incoming.type !== 'CHAT_MESSAGE' && !prevKnown && !incoming.readAt ? 1 : 0;
      return next.items;
    });
    if (unreadDelta > 0) {
      setUnreadCount((prev) => prev + unreadDelta);
    }
  }, []);

  const handleNotificationUpdated = useCallback((updated: NotificationItem) => {
    if (updated.type === 'CHAT_MESSAGE') return;
    knownIdsRef.current.add(updated.id);
    setItems((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (!exists) return [updated, ...prev].slice(0, 8);
      return prev.map((item) => (item.id === updated.id ? updated : item));
    });
  }, []);

  // Silence unused handleNotificationNew lint without removing typed helper
  void handleNotificationNew;

  const {
    isConfigured,
    permission,
    registering,
    foregroundToast,
    dismissToast,
    enableBrowserPush,
  } = useFirebaseNotifications({
    userId: user?.id,
    accessToken,
    onNotificationNew: handleIncomingNotification,
    onNotificationUpdated: handleNotificationUpdated,
  });

  const markItemRead = useCallback(
    async (id: string) => {
      if (!accessToken) return;
      setItems((prev) =>
        prev.map((row) =>
          row.id === id ? { ...row, readAt: row.readAt || new Date().toISOString() } : row,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await dashboardService.markNotificationRead(id, accessToken);
      } catch (err) {
        console.warn('[notifications] Failed to mark item read:', err);
      }
    },
    [accessToken],
  );

  const markAllRead = useCallback(async () => {
    if (!accessToken || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await dashboardService.markAllNotificationsRead(accessToken);
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((row) => (row.readAt ? row : { ...row, readAt: nowIso })));
      setUnreadCount(0);
    } catch (err) {
      console.warn('[notifications] Failed to mark all notifications read:', err);
      setError(err instanceof Error ? err.message : 'Unable to mark notifications read.');
    } finally {
      setMarkingAll(false);
    }
  }, [accessToken, unreadCount]);

  return (
    <NotificationsContext.Provider
      value={{
        unreadCount,
        items,
        loading,
        markingAll,
        error,
        isConfigured,
        permission,
        registering,
        fetchNotifications,
        markItemRead,
        markAllRead,
        enableBrowserPush,
      }}
    >
      {children}

      {foregroundToast ? (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 max-w-xs w-full rounded-[16px] border-[1.5px] border-[#14110F] bg-white p-3.5 shadow-lg flex items-start gap-2.5"
        >
          <Sparkles className="w-4 h-4 text-[#C98A16] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-extrabold text-[#14110F] truncate">
              {foregroundToast.title}
            </div>
            <p className="text-[12px] text-[#6F675E] line-clamp-2 mt-0.5">{foregroundToast.body}</p>
            <Link
              href={foregroundToast.deepLink}
              onClick={dismissToast}
              className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-bold text-[#14110F] underline"
            >
              View now
            </Link>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss alert"
            className="text-[#8E8479] hover:text-[#14110F] p-0.5"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </NotificationsContext.Provider>
  );
}
