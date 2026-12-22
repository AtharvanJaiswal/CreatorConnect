'use client';

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { AuthButton } from '../auth/AuthButton';

export interface StandardStateViewProps {
  loading: boolean;
  error?: string | null | undefined;
  isEmpty?: boolean | undefined;
  emptyTitle?: string | undefined;
  emptyDescription?: string | undefined;
  emptyAction?: React.ReactNode | undefined;
  skeletonCount?: number | undefined;
  onRetry?: (() => void) | undefined;
  children: React.ReactNode;
}

/**
 * Enforces the Catalogue Standard States on list/data views:
 * - Loading: skeleton blocks (never blank)
 * - Error: plain message + Retry (preserves children if offline/already loaded only when error is suppressed)
 * - Empty: helpful message + primary next CTA
 */
export function StandardStateView({
  loading,
  error,
  isEmpty = false,
  emptyTitle = 'Nothing here yet',
  emptyDescription = 'Items will appear here once available.',
  emptyAction,
  skeletonCount = 3,
  onRetry,
  children,
}: StandardStateViewProps) {
  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading content"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <div
            key={idx}
            className="h-44 rounded-[20px] bg-white border border-[#E7E0D5] p-5 space-y-3 animate-pulse"
          >
            <div className="h-4 w-1/3 rounded-full bg-[#F2ECE1]" />
            <div className="h-5 w-3/4 rounded-full bg-[#F2ECE1]" />
            <div className="h-3 w-full rounded-full bg-[#FAF6EF]" />
            <div className="h-3 w-2/3 rounded-full bg-[#FAF6EF]" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-[20px] border border-[#F6C4C0] bg-[#FDECEB] p-6 text-center space-y-3"
      >
        <p className="text-[14px] font-extrabold text-[#D8483C]">{error}</p>
        {onRetry ? (
          <AuthButton type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </AuthButton>
        ) : null}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="rounded-[20px] border border-[#E7E0D5] bg-white p-10 text-center space-y-3">
        <h2 className="text-[18px] font-black text-[#14110F]">{emptyTitle}</h2>
        <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">{emptyDescription}</p>
        {emptyAction ? <div className="pt-2 flex justify-center">{emptyAction}</div> : null}
      </div>
    );
  }

  return <>{children}</>;
}
