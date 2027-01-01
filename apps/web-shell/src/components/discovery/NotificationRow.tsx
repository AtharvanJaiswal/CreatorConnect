'use client';

import React from 'react';
import Link from 'next/link';
import type { NotificationItem, NotificationType } from '@creatorconnect/contracts';
import { formatRelativeTime } from '../../lib/discovery-utils';

export const NOTIFICATION_FALLBACK_ROUTE_MAP: Partial<Record<NotificationType, string>> = {
  MESSAGE_RECEIVED: '/messages',
  CHAT_MESSAGE: '/messages',
  CHAT_MENTION: '/messages',
  MESSAGE_REQUEST_RECEIVED: '/messages/requests',
  MESSAGE_REQUEST_ACCEPTED: '/messages',
  MESSAGE_REQUEST_DECLINED: '/messages/requests',
  APPLICATION_SUBMITTED: '/brand/briefs',
  APPLICATION_SHORTLISTED: '/assignments/applications',
  APPLICATION_ACCEPTED: '/assignments/applications',
  APPLICATION_REJECTED: '/assignments/applications',
  ASSIGNMENT_OFFER: '/assignments',
  PROJECT_CREATED: '/assignments/applications',
  DELIVERABLE_SUBMITTED: '/brand/briefs',
  DELIVERABLE_APPROVED: '/assignments/applications',
  REVISION_REQUESTED: '/assignments/applications',
  PAYMENT_INTENT_SUCCEEDED: '/membership?tab=wallet',
  PAYMENT_INTENT_FAILED: '/membership?tab=invoices',
  ESCROW_RELEASED: '/membership?tab=wallet',
  REFUND_PROCESSED: '/membership?tab=invoices',
  PAYOUT_UPDATED: '/membership?tab=wallet',
  PAYOUT_COMPLETED: '/membership?tab=wallet',
  PAYOUT_FAILED: '/membership?tab=wallet',
  DISPUTE_OPENED: '/assignments/applications',
  DISPUTE_STATUS_UPDATED: '/assignments/applications',
  DISPUTE_RESOLVED: '/assignments/applications',
  CANCELLATION_REQUESTED: '/assignments/applications',
  CANCELLATION_RESOLVED: '/assignments/applications',
  REVIEW_RECEIVED: '/profile/setup',
  REVIEW_REPORTED: '/profile/setup',
  REVIEW_MODERATED: '/profile/setup',
  INVITATION_RECEIVED: '/invites',
  INVITATION_ACCEPTED: '/invites/sent',
  INVITATION_DECLINED: '/invites/sent',
  INVITATION_WITHDRAWN: '/invites',
  COLLAB_INTEREST_RECEIVED: '/discover/collabs',
  COLLAB_INTEREST_SHORTLISTED: '/discover/collabs',
  COLLAB_INTEREST_SELECTED: '/discover/collabs',
  COLLAB_INTEREST_DECLINED: '/discover/collabs',
  COLLAB_REQUEST_FILLED: '/discover/collabs',
  COLLAB_REQUEST_CLOSED: '/discover/collabs',
  COLLAB_REQUEST_CANCELLED: '/discover/collabs',
  COLLAB_REQUEST: '/discover/collabs',
  COLLAB_ACCEPTED: '/discover/collabs',
  FOLLOW: '/discover',
  FOLLOW_REQUEST: '/discover',
  FOLLOW_ACCEPTED: '/discover',
  COMMUNITY_LIKE: '/community',
  COMMUNITY_COMMENT: '/community',
  COMMUNITY_REPLY: '/community',
  COMMUNITY_POST_NEW: '/community',
  ACCOUNT_VERIFIED: '/profile/verification',
  KYC_VERIFIED: '/membership?tab=accounts',
  KYC_REJECTED: '/membership?tab=accounts',
  BROADCAST_ANNOUNCEMENT: '/notifications',
  SYSTEM_ANNOUNCEMENT: '/notifications',
  SYSTEM_ALERT: '/notifications',
};

export function resolveNotificationDeepLink(notification: NotificationItem): string {
  const withLink = notification as NotificationItem & { deepLink?: string | null };
  if (withLink.deepLink && withLink.deepLink.startsWith('/')) {
    return withLink.deepLink;
  }
  const data = (notification.data || {}) as Record<string, unknown>;
  if (typeof data.deepLink === 'string' && data.deepLink.startsWith('/')) {
    return data.deepLink;
  }
  if (typeof data.conversationId === 'string' && data.conversationId) {
    return `/messages/${encodeURIComponent(data.conversationId)}`;
  }
  if (typeof data.projectId === 'string' && data.projectId) {
    return `/projects/${encodeURIComponent(data.projectId)}`;
  }
  if (typeof data.assignmentId === 'string' && data.assignmentId) {
    return `/assignments/${encodeURIComponent(data.assignmentId)}`;
  }
  if (notification.entityType === 'Project' && notification.entityId) {
    return `/projects/${encodeURIComponent(notification.entityId)}`;
  }
  if (notification.entityType === 'Assignment' && notification.entityId) {
    return `/assignments/${encodeURIComponent(notification.entityId)}`;
  }
  return NOTIFICATION_FALLBACK_ROUTE_MAP[notification.type] ?? '/notifications';
}

export interface NotificationRowProps {
  notification: NotificationItem;
  onMarkRead: (id: string) => void;
  marking?: boolean;
}

export function NotificationRow({
  notification,
  onMarkRead,
  marking = false,
}: NotificationRowProps) {
  const isUnread = !notification.readAt;
  const isVerificationOrSuccess =
    notification.type.includes('APPROVED') ||
    notification.type.includes('ACCEPTED') ||
    notification.type.includes('SELECTED') ||
    notification.type.includes('SUCCEEDED');

  const safeDeepLink = resolveNotificationDeepLink(notification);

  return (
    <div
      className={`rounded-[14px] border p-3.5 transition-colors flex flex-wrap items-start justify-between gap-3 ${
        isUnread
          ? `bg-[#FFFDF7] border-[#E7E0D5] border-l-4 ${
              isVerificationOrSuccess ? 'border-l-[#2E9E6B]' : 'border-l-[#FFD64A]'
            }`
          : 'bg-[#FAF6EF] border-[#E7E0D5]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="px-2 py-0.5 rounded-full bg-[#F2ECE1] text-[10px] font-extrabold uppercase tracking-wide text-[#6F675E]">
            {notification.type.replace(/_/g, ' ')}
          </span>
          {isUnread ? (
            <span className="px-2 py-0.5 rounded-full bg-[#FFF8E6] text-[#C98A16] text-[10px] font-extrabold uppercase">
              Unread
            </span>
          ) : null}
          <span className="text-[11px] font-semibold text-[#A39A8F]">
            {formatRelativeTime(notification.createdAt)}
          </span>
        </div>

        <div
          className={`text-[13.5px] ${isUnread ? 'font-extrabold' : 'font-bold'} text-[#14110F]`}
        >
          {notification.title}
        </div>
        <p className="text-[12.5px] text-[#6F675E] mt-0.5">{notification.body}</p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {safeDeepLink ? (
          <Link
            href={safeDeepLink}
            onClick={() => {
              if (isUnread && !marking) onMarkRead(notification.id);
            }}
            className="px-3 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] hover:brightness-95 text-[11.5px] font-bold text-[#14110F] shrink-0"
          >
            View
          </Link>
        ) : null}
        {isUnread ? (
          <button
            type="button"
            disabled={marking}
            onClick={() => onMarkRead(notification.id)}
            className="px-3 py-1 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[11.5px] font-bold text-[#14110F] shrink-0 disabled:opacity-50"
          >
            {marking ? 'Saving…' : 'Mark read'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
