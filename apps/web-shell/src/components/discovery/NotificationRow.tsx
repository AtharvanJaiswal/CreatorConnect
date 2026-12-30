'use client';

import React from 'react';
import Link from 'next/link';
import type { NotificationItem } from '@creatorconnect/contracts';
import { formatRelativeTime } from '../../lib/discovery-utils';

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

  const deepLinkCandidate =
    (notification as NotificationItem & { deepLink?: string | null }).deepLink ??
    (typeof notification.data?.deepLink === 'string' ? notification.data.deepLink : null);
  const safeDeepLink =
    deepLinkCandidate && deepLinkCandidate.startsWith('/') ? deepLinkCandidate : null;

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
