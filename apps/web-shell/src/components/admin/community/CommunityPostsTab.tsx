'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Megaphone, Pin, PinOff, RefreshCw, Trash2 } from 'lucide-react';
import type { CommunityItem, CommunityPostItem } from '@creatorconnect/contracts';
import { AdminCard } from '../ui/AdminCard';
import { AdminBadge } from '../ui/AdminBadge';
import { AdminButton } from '../ui/AdminButton';
import { AdminModal } from '../ui/AdminModal';
import { AdminErrorBanner } from '../ui/AdminErrorBanner';
import { communityService, formatCommunityAdminError } from '../../../lib/community-service';
import type { AdminErrorState } from '../../../lib/admin-error';

export interface CommunityPostsTabProps {
  community: CommunityItem;
  accessToken: string | null;
  canModerate: boolean;
  canManage: boolean;
  onPostMutated?: () => void;
}

export function CommunityPostsTab({
  community,
  accessToken,
  canModerate,
  canManage,
  onPostMutated,
}: CommunityPostsTabProps) {
  const [posts, setPosts] = useState<CommunityPostItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Official Announcement composer state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinOnPublish, setPinOnPublish] = useState(true);
  const [publishing, setPublishing] = useState(false);

  // Pin / Moderation reason modal
  const [actionModal, setActionModal] = useState<{
    post: CommunityPostItem;
    kind: 'PIN' | 'UNPIN' | 'HIDE' | 'UNHIDE' | 'DELETE';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorState(null);
    try {
      const res = await communityService.adminListCommunityPosts(
        community.id,
        { limit: 25, includeTotal: true },
        accessToken,
      );
      setPosts(res.items ?? []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load community posts.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, community.id]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || (!canManage && !canModerate)) return;

    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (trimmedTitle.length < 3 || trimmedBody.length < 10) {
      setNotice('Announcement title (min 3 chars) and body (min 10 chars) are required.');
      return;
    }

    setPublishing(true);
    setErrorState(null);
    setNotice(null);
    try {
      const created = await communityService.adminCreateAnnouncement(
        community.id,
        { title: trimmedTitle, body: trimmedBody },
        accessToken,
      );

      if (pinOnPublish && canModerate) {
        await communityService.adminPinPost(
          community.id,
          created.id,
          true,
          'Pinned official announcement on publish.',
          accessToken,
        );
      }

      setTitle('');
      setBody('');
      setNotice('Official announcement published.');
      await loadPosts();
      onPostMutated?.();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to publish announcement.'));
    } finally {
      setPublishing(false);
    }
  };

  const executePostAction = async () => {
    if (!actionModal || !accessToken || !canModerate) return;
    const reason = reasonText.trim();
    if (reason.length < 3) {
      setReasonError('Audit reason must be at least 3 characters.');
      return;
    }

    const { post, kind } = actionModal;
    setActionModal(null);
    setBusyId(post.id);
    setErrorState(null);
    setNotice(null);
    try {
      if (kind === 'PIN' || kind === 'UNPIN') {
        await communityService.adminPinPost(
          community.id,
          post.id,
          kind === 'PIN',
          reason,
          accessToken,
        );
        setNotice(kind === 'PIN' ? `Pinned "${post.title}".` : `Unpinned "${post.title}".`);
      } else {
        await communityService.moderatePost(post.id, kind, reason, accessToken);
        setNotice(`Applied ${kind} to "${post.title}".`);
      }
      await loadPosts();
      onPostMutated?.();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to moderate post.'));
    } finally {
      setBusyId(null);
    }
  };

  const canPublishAnnouncement = (canManage || canModerate) && community.status === 'ACTIVE';

  return (
    <div className="space-y-5">
      {/* Official Announcement Composer */}
      {(canManage || canModerate) && (
        <AdminCard className="p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#C98A16]" />
              <h3 className="text-sm font-bold text-[#14110F]">Publish Official Announcement</h3>
            </div>
            {community.status !== 'ACTIVE' && (
              <AdminBadge variant="warning">Requires ACTIVE status</AdminBadge>
            )}
          </div>

          <form onSubmit={handlePublishAnnouncement} className="space-y-3">
            <input
              type="text"
              value={title}
              disabled={!canPublishAnnouncement || publishing}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement headline (e.g., Welcome to our Official Hub Rules)"
              className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
            />
            <textarea
              rows={3}
              value={body}
              disabled={!canPublishAnnouncement || publishing}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share official community guidelines, seasonal updates, or pinned announcements..."
              className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F] disabled:opacity-60"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              {canModerate ? (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#14110F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinOnPublish}
                    disabled={!canPublishAnnouncement}
                    onChange={(e) => setPinOnPublish(e.target.checked)}
                    className="w-4 h-4 accent-[#14110F]"
                  />
                  <span>Pin announcement to top of community feed</span>
                </label>
              ) : (
                <span />
              )}

              <AdminButton
                type="submit"
                variant="primary"
                size="sm"
                loading={publishing}
                disabled={!canPublishAnnouncement}
              >
                Publish Announcement
              </AdminButton>
            </div>
          </form>
        </AdminCard>
      )}

      {errorState ? <AdminErrorBanner error={errorState} onRetry={() => void loadPosts()} /> : null}
      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-[#BDE5D2] bg-[#E7F6EE] px-4 py-2.5 text-xs font-bold text-[#1D7A52]"
        >
          {notice}
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#14110F]">Community Posts ({posts.length})</h3>
        <AdminButton
          size="sm"
          variant="secondary"
          onClick={() => void loadPosts()}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh Posts
        </AdminButton>
      </div>

      <AdminCard className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-16 rounded-xl bg-[#F5F1E9] animate-pulse" />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6F675E]">
            No posts published inside this community yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EFE9DF]">
            {posts.map((post) => {
              const isBusy = busyId === post.id;
              return (
                <div
                  key={post.id}
                  className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AdminBadge variant={post.type === 'ANNOUNCEMENT' ? 'warning' : 'info'}>
                        {post.type}
                      </AdminBadge>
                      {post.isPinned && <AdminBadge variant="warning">PINNED</AdminBadge>}
                      <AdminBadge
                        variant={
                          post.status === 'ACTIVE'
                            ? 'success'
                            : post.status === 'HIDDEN'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {post.status}
                      </AdminBadge>
                      <span className="text-xs text-[#6F675E]">by {post.author.name}</span>
                    </div>
                    <h4 className="font-bold text-sm text-[#14110F]">{post.title}</h4>
                    <p className="text-xs text-[#544F47] line-clamp-2">{post.body}</p>
                    <p className="text-[11px] text-[#6F675E]">
                      {post.applaudsCount} applauds · {post.commentsCount} replies ·{' '}
                      {new Date(post.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {canModerate && (
                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <AdminButton
                        size="sm"
                        variant="secondary"
                        disabled={isBusy}
                        icon={
                          post.isPinned ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() => {
                          setActionModal({ post, kind: post.isPinned ? 'UNPIN' : 'PIN' });
                          setReasonText(
                            post.isPinned
                              ? 'Unpinned from top announcement slot.'
                              : 'Pinned official post to top of community.',
                          );
                          setReasonError(null);
                        }}
                      >
                        {post.isPinned ? 'Unpin' : 'Pin'}
                      </AdminButton>

                      <AdminButton
                        size="sm"
                        variant="ghost"
                        disabled={isBusy}
                        icon={
                          post.status === 'HIDDEN' ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )
                        }
                        onClick={() => {
                          setActionModal({
                            post,
                            kind: post.status === 'HIDDEN' ? 'UNHIDE' : 'HIDE',
                          });
                          setReasonText('');
                          setReasonError(null);
                        }}
                      >
                        {post.status === 'HIDDEN' ? 'Unhide' : 'Hide'}
                      </AdminButton>

                      <AdminButton
                        size="sm"
                        variant="danger"
                        disabled={isBusy || post.status === 'DELETED'}
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setActionModal({ post, kind: 'DELETE' });
                          setReasonText('');
                          setReasonError(null);
                        }}
                      >
                        Delete
                      </AdminButton>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </AdminCard>

      {hasMore && nextCursor ? (
        <div className="flex justify-center">
          <AdminButton
            variant="secondary"
            loading={loadingMore}
            onClick={async () => {
              if (!accessToken || !nextCursor || loadingMore) return;
              setLoadingMore(true);
              try {
                const res = await communityService.adminListCommunityPosts(
                  community.id,
                  { limit: 25, cursor: nextCursor },
                  accessToken,
                );
                setPosts((prev) => {
                  const seen = new Set(prev.map((p) => p.id));
                  return [...prev, ...(res.items ?? []).filter((p) => !seen.has(p.id))];
                });
                setNextCursor(res.nextCursor ?? null);
                setHasMore(Boolean(res.hasMore));
              } finally {
                setLoadingMore(false);
              }
            }}
          >
            Load More Posts
          </AdminButton>
        </div>
      ) : null}

      <AdminModal
        isOpen={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        maxWidth="sm"
        titleVariant={actionModal?.kind === 'DELETE' ? 'danger' : 'default'}
        title={actionModal ? `${actionModal.kind} Post` : 'Moderate Post'}
        subtitle={actionModal?.post.title}
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setActionModal(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant={actionModal?.kind === 'DELETE' ? 'danger' : 'primary'}
              onClick={() => void executePostAction()}
            >
              Confirm {actionModal?.kind}
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="post-mod-reason"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E]"
          >
            Audit Reason *
          </label>
          <textarea
            id="post-mod-reason"
            rows={3}
            value={reasonText}
            onChange={(e) => {
              setReasonText(e.target.value);
              setReasonError(null);
            }}
            placeholder="Reason required for audit log (minimum 3 characters)..."
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
          {reasonError ? <p className="text-xs font-bold text-[#D8483C]">{reasonError}</p> : null}
        </div>
      </AdminModal>
    </div>
  );
}
