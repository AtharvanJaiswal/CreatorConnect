'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Trash2 } from 'lucide-react';
import type { SavedCreatorItem, SavedCreatorListResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { apiClient } from '../../../../lib/api-client';
import { StandardStateView } from '../../../../components/common/StandardStateView';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ResponsiveActionBar } from '../../../../components/layout/ResponsiveActionBar';
import { BrandCollaborationPanel } from '../../../../components/collaboration/brand-collaboration-panel';
import { sanitizeRemoteImageUrl } from '../../../../lib/responsive-utils';

/**
 * E12: Saved Profiles & Brand Shortlist Collections (/discover/saved).
 */
export default function SavedProfilesPage() {
  const { user, accessToken } = useAuth();
  const isBrand = Boolean(user?.roles?.includes('BRAND'));
  const [activeTab, setActiveTab] = useState<'profiles' | 'shortlists'>('profiles');
  const [items, setItems] = useState<SavedCreatorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<SavedCreatorItem | null>(null);

  const loadSaved = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient.get<SavedCreatorListResponse>('/api/v1/saved-creators', {
        token: accessToken,
        params: { limit: 50 },
      });
      setItems(res.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load saved profiles.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const handleRemove = async (saved: SavedCreatorItem) => {
    if (!accessToken) return;
    setItems((prev) => prev.filter((item) => item.creatorId !== saved.creatorId));
    setUndoTarget(saved);
    try {
      await apiClient.delete(`/api/v1/saved-creators/${encodeURIComponent(saved.creatorId)}`, {
        token: accessToken,
      });
    } catch (err: unknown) {
      setUndoTarget(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove saved profile.');
      await loadSaved();
    }
  };

  const handleUndo = async () => {
    if (!undoTarget || !accessToken) return;
    const target = undoTarget;
    setUndoTarget(null);
    try {
      await apiClient.post(
        '/api/v1/saved-creators',
        { creatorId: target.creatorId },
        { token: accessToken },
      );
      await loadSaved();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore saved profile.');
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <ResponsiveActionBar
        eyebrow={
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Discovery</span>
          </Link>
        }
        title="Saved Profiles"
        subtitle="Your bookmarked collaborators across CreatorPeep."
        actions={
          <Link
            href="/discover"
            className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12px] font-extrabold text-[#14110F]"
          >
            Browse Creators
          </Link>
        }
      />

      <div
        role="tablist"
        aria-label="Saved workspace tabs"
        className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D5] pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'profiles'}
          onClick={() => setActiveTab('profiles')}
          className={`px-4 py-2 rounded-full text-[12px] font-extrabold border transition-colors ${
            activeTab === 'profiles'
              ? 'bg-[#14110F] border-[#14110F] text-white'
              : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
          }`}
        >
          Saved Profiles ({items.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'shortlists'}
          onClick={() => setActiveTab('shortlists')}
          className={`px-4 py-2 rounded-full text-[12px] font-extrabold border transition-colors ${
            activeTab === 'shortlists'
              ? 'bg-[#14110F] border-[#14110F] text-white'
              : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
          }`}
        >
          {isBrand ? 'Shortlists & Invitations' : 'Collections & Shortlists'}
        </button>
      </div>

      {activeTab === 'shortlists' ? (
        <BrandCollaborationPanel />
      ) : (
        <>
          {undoTarget ? (
            <div
              role="status"
              className="rounded-[14px] bg-[#14110F] text-white px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px] font-bold"
            >
              <span>Removed {undoTarget.creator.displayName} from saved profiles.</span>
              <button
                type="button"
                onClick={handleUndo}
                className="px-3 py-1 rounded-full bg-[#FFD64A] text-[#14110F] text-[11.5px] font-extrabold"
              >
                Undo
              </button>
            </div>
          ) : null}

          <StandardStateView
            loading={loading}
            error={errorMsg}
            isEmpty={items.length === 0}
            emptyTitle="No saved profiles yet"
            emptyDescription="Bookmark creators or production pros while browsing Discover so you can invite them later."
            emptyAction={
              <Link
                href="/discover"
                className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
              >
                Discover Talent →
              </Link>
            }
            onRetry={loadSaved}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-[#E7E0D5] rounded-[20px] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-[#FFD64A] border border-[#14110F] grid place-items-center text-[15px] font-black shrink-0 overflow-hidden">
                        {sanitizeRemoteImageUrl(item.creator.avatarUrl) ? (
                          <img
                            src={sanitizeRemoteImageUrl(item.creator.avatarUrl)!}
                            alt={item.creator.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          item.creator.displayName.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/profile/${encodeURIComponent(item.creatorId)}`}
                          className="text-[14.5px] font-extrabold text-[#14110F] hover:underline truncate block"
                        >
                          {item.creator.displayName}{' '}
                          {item.creator.creatorProfile?.isVerified ? (
                            <span className="text-[#2E9E6B]">✓</span>
                          ) : null}
                        </Link>
                        <div className="text-[12px] text-[#6F675E] truncate">
                          {item.creator.creatorProfile?.locationCity || 'India'}
                        </div>
                      </div>
                    </div>

                    <Bookmark className="w-4 h-4 text-[#14110F] fill-[#FFD64A] shrink-0" />
                  </div>

                  {item.creator.creatorProfile?.tagline ? (
                    <p className="text-[12.5px] text-[#6F675E] line-clamp-2">
                      {item.creator.creatorProfile.tagline}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFE9DF]">
                    <Link
                      href={`/profile/${encodeURIComponent(item.creatorId)}`}
                      className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                    >
                      Open Profile →
                    </Link>
                    <AuthButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleRemove(item)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#D8483C]" aria-hidden="true" />
                      <span>Remove</span>
                    </AuthButton>
                  </div>
                </div>
              ))}
            </div>
          </StandardStateView>
        </>
      )}
    </div>
  );
}
