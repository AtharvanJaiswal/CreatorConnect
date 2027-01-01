'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, CheckCheck, ChevronRight, Sparkles, X } from 'lucide-react';
import type { NotificationItem } from '@creatorconnect/contracts';
import { useAuth } from '../../providers/auth-provider';
import { dashboardService } from '../../lib/dashboard-service';
import { useFirebaseNotifications } from '../../hooks/useFirebaseNotifications';
import { resolveNotificationDeepLink } from '../discovery/NotificationRow';

export function shouldIncludeInNotificationBell(item: Pick<NotificationItem, 'type'>): boolean {
  return item.type !== 'CHAT_MESSAGE';
}

export function filterBellNotifications(
  items: ReadonlyArray<NotificationItem>,
): NotificationItem[] {
  return items.filter(shouldIncludeInNotificationBell);
}

export function applyIncomingNotificationToBellState(
  prevItems: ReadonlyArray<NotificationItem>,
  prevUnreadCount: number,
  incoming: NotificationItem,
  knownIds: Set<string>,
): { items: NotificationItem[]; unreadCount: number } {
  if (!shouldIncludeInNotificationBell(incoming)) {
    return { items: [...prevItems], unreadCount: prevUnreadCount };
  }
  const alreadyKnown = knownIds.has(incoming.id);
  knownIds.add(incoming.id);
  const filtered = prevItems.filter((item) => item.id !== incoming.id);
  return {
    items: [incoming, ...filtered].slice(0, 8),
    unreadCount: alreadyKnown || incoming.readAt ? prevUnreadCount : prevUnreadCount + 1,
  };
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.floor(diffMs / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function NotificationBellDropdown() {
  const { user, accessToken } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const knownIdsRef = useRef<Set<string>>(new Set());

  const isNotificationsActive = pathname === '/notifications';

  const fetchNotifications = useCallback(async () => {
    if (!accessToken || !user?.id) return;
    setLoading(true);
    try {
      const res = await dashboardService.listNotifications({ limit: 8 }, accessToken);
      const bellItems = filterBellNotifications(res.items || []);
      for (const item of bellItems) {
        knownIdsRef.current.add(item.id);
      }
      setItems(bellItems);
      setUnreadCount(res.unreadCount ?? 0);
    } catch {
      // Non-blocking navbar fetch
    } finally {
      setLoading(false);
    }
  }, [accessToken, user?.id]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const handleNotificationNew = useCallback((incoming: NotificationItem) => {
    if (!shouldIncludeInNotificationBell(incoming)) return;
    const isDuplicate = knownIdsRef.current.has(incoming.id);
    knownIdsRef.current.add(incoming.id);
    setItems((prev) => {
      const filtered = prev.filter((item) => item.id !== incoming.id);
      return [incoming, ...filtered].slice(0, 8);
    });
    if (!isDuplicate && !incoming.readAt) {
      setUnreadCount((prev) => prev + 1);
    }
  }, []);

  const handleNotificationUpdated = useCallback((updated: NotificationItem) => {
    if (!shouldIncludeInNotificationBell(updated)) return;
    knownIdsRef.current.add(updated.id);
    setItems((prev) => {
      const exists = prev.some((item) => item.id === updated.id);
      if (!exists) return [updated, ...prev].slice(0, 8);
      return prev.map((item) => (item.id === updated.id ? updated : item));
    });
  }, []);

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
    onNotificationNew: handleNotificationNew,
    onNotificationUpdated: handleNotificationUpdated,
  });

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  const handleItemClick = async (item: NotificationItem) => {
    setOpen(false);
    if (!item.readAt && accessToken) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row,
        ),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await dashboardService.markNotificationRead(item.id, accessToken);
      } catch {
        // Already updated optimistically
      }
    }
    router.push(resolveNotificationDeepLink(item));
  };

  const handleMarkAllRead = async () => {
    if (!accessToken || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await dashboardService.markAllNotificationsRead(accessToken);
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((row) => (row.readAt ? row : { ...row, readAt: nowIso })));
      setUnreadCount(0);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void fetchNotifications();
        }}
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative w-9 h-9 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
          isNotificationsActive || open
            ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
            : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            data-testid="notification-bell-badge"
            className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D8483C] text-white text-[10px] font-extrabold leading-[17px] text-center border border-white tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {foregroundToast && !open ? (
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

      {open ? (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-[18px] border border-[#E7E0D5] bg-white shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[#EFE8DC] flex items-center justify-between gap-2 bg-[#FAF6EF]">
            <div>
              <div className="text-[13px] font-extrabold text-[#14110F]">Notifications</div>
              <div className="text-[11px] text-[#6F675E] font-mono">{unreadCount} unread</div>
            </div>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={markingAll || unreadCount === 0}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border border-[#E7E0D5] bg-white text-[#14110F] hover:border-[#14110F] disabled:opacity-40"
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>

          {isConfigured && permission === 'default' ? (
            <div className="px-4 py-2.5 bg-[#FFF8DC] border-b border-[#F2E3AA] flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-[#5D4912]">
                Enable browser alerts for messages & collabs
              </span>
              <button
                type="button"
                disabled={registering}
                onClick={() => void enableBrowserPush()}
                className="shrink-0 rounded-full bg-[#FFD64A] border border-[#14110F] px-2.5 py-1 text-[11px] font-extrabold text-[#14110F] hover:brightness-95 disabled:opacity-50"
              >
                {registering ? 'Enabling…' : 'Enable'}
              </button>
            </div>
          ) : null}

          <div className="max-h-[360px] overflow-y-auto divide-y divide-[#F3EDE3]">
            {loading && items.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6F675E]">Loading alerts…</div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#6F675E]">
                You are all caught up.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => void handleItemClick(item)}
                  className={`w-full text-left px-4 py-3 flex items-start gap-2.5 hover:bg-[#FAF6EF] transition-colors ${
                    !item.readAt ? 'bg-[#FFFDF5]' : 'bg-white'
                  }`}
                >
                  <span
                    className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                      !item.readAt ? 'bg-[#FFD64A] border border-[#14110F]' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[#14110F] truncate">
                        {item.title}
                      </span>
                      <span className="text-[10.5px] font-mono text-[#8E8479] shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#6F675E] line-clamp-2 mt-0.5">{item.body}</p>
                  </div>
                </button>
              ))
            )}
          </div>

          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="px-4 py-2.5 border-t border-[#EFE8DC] bg-[#FAF6EF] flex items-center justify-between text-[12px] font-bold text-[#14110F] hover:bg-[#F3EDE3]"
          >
            <span>Open full Notification Center</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
