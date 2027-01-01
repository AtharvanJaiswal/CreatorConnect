'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { NotificationItem } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { dashboardService } from '../../../lib/dashboard-service';
import { NOTIFICATION_TABS, type NotificationFilterTab } from '../../../lib/discovery-config';
import { deduplicateCardsById } from '../../../lib/discovery-utils';
import { NotificationRow } from '../../../components/discovery/NotificationRow';
import { AuthButton } from '../../../components/auth/AuthButton';
import { NotificationPreferencesPanel } from '../../../components/notifications/NotificationPreferencesPanel';

function isApplicationOrNetworkNotification(n: NotificationItem): boolean {
  return (
    n.type.startsWith('APPLICATION_') ||
    n.type.startsWith('COLLAB_') ||
    n.type === 'ASSIGNMENT_OFFER' ||
    n.type.startsWith('INVITATION_') ||
    n.type.startsWith('FOLLOW') ||
    n.type.startsWith('CONNECTION')
  );
}

export default function NotificationsInboxPage() {
  const { accessToken } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('ALL');
  const [showPreferences, setShowPreferences] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await dashboardService.listNotifications({ limit: 20 }, accessToken);
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await dashboardService.listNotifications(
        { cursor: nextCursor, limit: 20 },
        accessToken,
      );
      setItems((prev) => deduplicateCardsById(prev, res.items));
      setUnreadCount(res.unreadCount);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load older notifications.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    setMarkingId(id);
    try {
      const updated = await dashboardService.markNotificationRead(id, accessToken);
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await dashboardService.markAllNotificationsRead(accessToken);
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt || nowIso })));
      setUnreadCount(0);
      setToastMsg('All notifications marked as read.');
      setTimeout(() => setToastMsg(null), 3000);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to mark all read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const visibleItems = useMemo(() => {
    if (activeTab === 'APPLICATIONS') {
      return items.filter(isApplicationOrNetworkNotification);
    }
    if (activeTab === 'SYSTEM') {
      return items.filter((n) => !isApplicationOrNetworkNotification(n));
    }
    return items;
  }, [items, activeTab]);

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)] space-y-5 max-w-[960px] mx-auto min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cc-h1 font-black tracking-[-0.025em] text-[#14110F]">Notifications</h1>
          <p className="text-[12.5px] font-semibold text-[#6F675E]">
            {unreadCount} unread {unreadCount === 1 ? 'notification' : 'notifications'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowPreferences((prev) => !prev)}
            className="text-[12.5px] font-bold text-[#14110F] rounded-full border border-[#E7E0D5] bg-white px-3 py-1.5 hover:border-[#14110F]"
          >
            {showPreferences ? 'Hide Preferences' : 'Push & Quiet Hours'}
          </button>
          <button
            type="button"
            disabled={unreadCount === 0 || markingAll}
            onClick={handleMarkAllRead}
            className="text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] underline disabled:opacity-40"
          >
            {markingAll ? 'Marking read…' : 'Mark all read'}
          </button>
        </div>
      </div>

      {showPreferences ? <NotificationPreferencesPanel /> : null}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {NOTIFICATION_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                active
                  ? 'bg-[#14110F] text-white'
                  : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
              }`}
            >
              {tab.label}
              {tab.id === 'ALL' ? ` (${items.length})` : ''}
            </button>
          );
        })}
      </div>

      {toastMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] px-4 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {toastMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C] flex items-center justify-between gap-2"
        >
          <span>{errorMsg}</span>
          <AuthButton variant="outline" size="sm" onClick={loadInitial}>
            Retry
          </AuthButton>
        </div>
      ) : null}

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading notifications…</span>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-[18px] border-[1.5px] border-dashed border-[#E7E0D5] bg-[#FAF6EF] p-10 text-center">
          <div className="text-[15px] font-extrabold text-[#14110F]">All caught up</div>
          <p className="text-[12.5px] text-[#6F675E] mt-1">
            No notifications found in this filter view.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => (
            <NotificationRow
              key={item.id}
              notification={item}
              marking={markingId === item.id}
              onMarkRead={handleMarkRead}
            />
          ))}
        </div>
      )}

      {hasMore && nextCursor ? (
        <div className="pt-2 text-center">
          <AuthButton variant="outline" size="sm" disabled={loadingMore} onClick={handleLoadMore}>
            {loadingMore ? 'Loading more…' : 'Load earlier notifications'}
          </AuthButton>
        </div>
      ) : null}
    </div>
  );
}
