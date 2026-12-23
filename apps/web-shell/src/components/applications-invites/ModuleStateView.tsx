'use client';

import React from 'react';
import { StandardStateView } from '../common/StandardStateView';

export interface ModuleStateViewProps {
  loading: boolean;
  error?: string | null | undefined;
  isEmpty?: boolean | undefined;
  emptyTitle?: string | undefined;
  emptyDescription?: string | undefined;
  emptyAction?: React.ReactNode | undefined;
  skeletonVariant?: 'grid' | 'split' | 'detail' | undefined;
  onRetry?: (() => void) | undefined;
  children: React.ReactNode;
}

/**
 * Reusable Standard State wrapper (Catalogue §0: Loading skeleton, Error + Retry, Empty CTA)
 * with Module H layout-matched split-pane and detail skeletons.
 */
export function ModuleStateView({
  loading,
  error,
  isEmpty = false,
  emptyTitle,
  emptyDescription,
  emptyAction,
  skeletonVariant = 'split',
  onRetry,
  children,
}: ModuleStateViewProps) {
  if (loading && skeletonVariant === 'split') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading workspace"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <div className="space-y-3.5">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-40 rounded-[20px] bg-white border border-[#E7E0D5] p-5 space-y-3 animate-pulse"
            >
              <div className="flex justify-between gap-2">
                <div className="h-4 w-32 rounded-full bg-[#F2ECE1]" />
                <div className="h-5 w-24 rounded-full bg-[#FFF5DD]" />
              </div>
              <div className="h-5 w-2/3 rounded-full bg-[#F2ECE1]" />
              <div className="h-3 w-full rounded-full bg-[#FAF6EF]" />
            </div>
          ))}
        </div>
        <div className="h-[420px] rounded-[20px] bg-white border border-[#E7E0D5] p-6 space-y-4 animate-pulse">
          <div className="h-6 w-1/2 rounded-full bg-[#F2ECE1]" />
          <div className="h-4 w-1/3 rounded-full bg-[#FAF6EF]" />
          <div className="h-24 w-full rounded-[14px] bg-[#FAF6EF]" />
          <div className="space-y-3 pt-2">
            <div className="h-10 w-3/4 rounded-full bg-[#F2ECE1]" />
            <div className="h-10 w-2/3 rounded-full bg-[#F2ECE1]" />
          </div>
        </div>
      </div>
    );
  }

  if (loading && skeletonVariant === 'detail') {
    return (
      <div
        aria-busy="true"
        aria-label="Loading detail view"
        className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5"
      >
        <div className="h-[380px] rounded-[20px] bg-white border border-[#E7E0D5] p-6 space-y-4 animate-pulse">
          <div className="h-6 w-1/2 rounded-full bg-[#F2ECE1]" />
          <div className="h-32 w-full rounded-[14px] bg-[#FAF6EF]" />
          <div className="h-12 w-full rounded-[13px] bg-[#F2ECE1]" />
        </div>
        <div className="h-[320px] rounded-[20px] bg-[#FFFDF7] border border-[#14110F]/20 p-6 space-y-4 animate-pulse">
          <div className="h-4 w-1/3 rounded-full bg-[#FFF5DD]" />
          <div className="h-6 w-3/4 rounded-full bg-[#F2ECE1]" />
          <div className="h-24 w-full rounded-[14px] bg-white border border-[#E7E0D5]" />
          <div className="h-10 w-full rounded-full bg-[#FFD64A]/40" />
        </div>
      </div>
    );
  }

  return (
    <StandardStateView
      loading={loading}
      error={error}
      isEmpty={isEmpty}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyAction={emptyAction}
      onRetry={onRetry}
    >
      {children}
    </StandardStateView>
  );
}
