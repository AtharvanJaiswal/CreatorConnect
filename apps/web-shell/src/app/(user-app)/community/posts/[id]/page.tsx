'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CornerDownRight,
  Edit3,
  Flag,
  Heart,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../../../providers/auth-provider';
import { communityService } from '../../../../../lib/community-service';
import {
  enrichCommunityPost,
  formatRelativeTimeShort,
  getAuthorBadgeMeta,
  getPostCardAccentClass,
  getPostTypeBadgeMeta,
} from '../../../../../lib/community-utils';
import type { CommunityPost, CommunityReply } from '../../../../../types/community';
import { ModuleStateView } from '../../../../../components/applications-invites/ModuleStateView';
import { sanitizeRemoteImageUrl } from '../../../../../lib/responsive-utils';
import { CommunityActionModal } from '../../../../../components/community/CommunityActionModal';
import { ReportAbuseDialog } from '../../../../../components/messaging/report-abuse-dialog';
import { ProfileModal } from '../../../../../components/profile/ProfileModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { ExternalLinkCards } from '../../../../../components/media/ExternalLinkCards';

export default function CommunityPostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const postId = params?.id ? decodeURIComponent(params.id) : '';

  const [post, setPost] = useState<CommunityPost | null>(null);
  const [comments, setComments] = useState<CommunityReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [replyParent, setReplyParent] = useState<CommunityReply | null>(null);
  const [replying, setReplying] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [hiddenModalOpen, setHiddenModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [modalBusy, setModalBusy] = useState(false);
  const [editPostOpen, setEditPostOpen] = useState(false);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostBody, setEditPostBody] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);

  const loadPostDetail = useCallback(async () => {
    if (!accessToken || !postId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [postRes, commentsRes] = await Promise.all([
        communityService.getPostById(postId, accessToken),
        communityService.listComments(postId, { limit: 100 }, accessToken),
      ]);
      const enriched = enrichCommunityPost(postRes);
      setPost(enriched);
      setComments(commentsRes.items || []);
      if (enriched.status === 'HIDDEN' && enriched.authorId === user?.id) {
        setHiddenModalOpen(true);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load discussion post.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, postId, user?.id]);

  useEffect(() => {
    void loadPostDetail();
  }, [loadPostDetail]);

  const handleApplaudPost = async () => {
    if (!post || !accessToken) return;
    try {
      const res = await communityService.applaudPost(post.id, accessToken);
      setPost((prev) =>
        prev ? { ...prev, hasApplauded: res.applauded, applaudsCount: res.applaudsCount } : prev,
      );
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to applaud post.');
    }
  };

  const handleApplaudComment = async (commentId: string) => {
    if (!accessToken) return;
    try {
      const res = await communityService.applaudComment(commentId, accessToken);
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, hasApplauded: res.applauded, applaudsCount: res.applaudsCount }
            : c,
        ),
      );
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to applaud reply.');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!accessToken) return;
    try {
      await communityService.deleteComment(commentId, accessToken);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setPost((prev) =>
        prev ? { ...prev, commentsCount: Math.max(0, prev.commentsCount - 1) } : prev,
      );
      setNoticeMsg('Reply deleted.');
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to delete reply.');
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !post || !accessToken || replying) return;
    setReplying(true);
    try {
      const created = await communityService.replyToPost(
        post.id,
        trimmed,
        replyParent?.id,
        accessToken,
      );
      setComments((prev) => [...prev, created]);
      setPost((prev) => (prev ? { ...prev, commentsCount: prev.commentsCount + 1 } : prev));
      setReplyText('');
      setReplyParent(null);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Unable to publish reply.');
    } finally {
      setReplying(false);
    }
  };

  // Group threaded replies cleanly under top-level comments
  const { topLevelComments, childRepliesMap } = useMemo(() => {
    const top: CommunityReply[] = [];
    const childMap = new Map<string, CommunityReply[]>();
    for (const c of comments) {
      if (!c.parentCommentId) {
        top.push(c);
      } else {
        const list = childMap.get(c.parentCommentId) || [];
        list.push(c);
        childMap.set(c.parentCommentId, list);
      }
    }
    return { topLevelComments: top, childRepliesMap: childMap };
  }, [comments]);

  const isOwner = Boolean(user?.id && post && user.id === post.authorId);

  return (
    <div className="space-y-5 max-w-[960px] mx-auto min-w-0">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/community"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to City Community</span>
        </Link>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
          J05 · THREAD
        </span>
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && !post}
        emptyTitle="Post not found"
        emptyDescription="This post may have been deleted or belongs to a private community."
        emptyAction={
          <Link
            href="/community"
            className="inline-flex items-center justify-center h-9 px-5 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[12.5px] font-extrabold"
          >
            Return to City Hub
          </Link>
        }
        skeletonVariant="detail"
        onRetry={() => void loadPostDetail()}
      >
        {post ? (
          <div className="space-y-5">
            {post.status === 'HIDDEN' ? (
              <div className="rounded-[16px] border border-[#F2BCB8] bg-[#FDECEB] p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#D8483C]">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>This post was hidden by moderation.</span>
                </span>
                {isOwner ? (
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setHiddenModalOpen(true)}
                  >
                    View Reason &amp; Appeal
                  </AuthButton>
                ) : null}
              </div>
            ) : null}

            {/* Main Post Card */}
            <article
              className={`rounded-[22px] border-[1.5px] p-6 shadow-[0_2px_12px_rgba(20,17,15,0.04)] ${getPostCardAccentClass(post.uiType, post.isPinned)}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  {sanitizeRemoteImageUrl(post.author?.avatarUrl) ? (
                    <img
                      src={sanitizeRemoteImageUrl(post.author?.avatarUrl)!}
                      alt={post.author?.name || 'Author'}
                      className="w-10 h-10 rounded-full object-cover border-2 border-[#14110F]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-2 border-[#14110F] grid place-items-center text-[12px] font-black text-[#14110F]">
                      {post.author?.initials || 'CC'}
                    </div>
                  )}
                  <div>
                    <div className="text-[14px] font-black text-[#14110F] flex items-center gap-1.5 flex-wrap">
                      <span>{post.author?.name}</span>
                      {post.author?.isVerified ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10px] font-black">
                          PRO ✓
                        </span>
                      ) : null}
                      {getAuthorBadgeMeta(post.authorBadge) ? (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            getAuthorBadgeMeta(post.authorBadge)!.className
                          }`}
                        >
                          {getAuthorBadgeMeta(post.authorBadge)!.label}
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[11px] font-semibold text-[#A39A8F]">
                      {post.city} Hub · {formatRelativeTimeShort(post.createdAt)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${getPostTypeBadgeMeta(post.uiType).className}`}
                  >
                    {getPostTypeBadgeMeta(post.uiType).label}
                  </span>
                  {!isOwner ? (
                    <button
                      type="button"
                      onClick={() => setReportOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F2ECE1] border border-[#E7E0D5] text-[11.5px] font-extrabold text-[#14110F]"
                    >
                      <Flag className="w-3 h-3" aria-hidden="true" />
                      <span>Report</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditPostTitle(post.title);
                          setEditPostBody(post.body);
                          setEditPostOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
                      >
                        <Edit3 className="w-3 h-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteModalOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FDECEB] border border-[#F2BCB8] text-[11.5px] font-extrabold text-[#D8483C]"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <h1 className="text-[20px] sm:text-[22px] font-black text-[#14110F] leading-snug mb-2">
                {post.title}
              </h1>
              <p className="text-[13.5px] text-[#6F675E] leading-relaxed whitespace-pre-wrap">
                {post.body}
              </p>
              {sanitizeRemoteImageUrl(post.mediaUrl) ? (
                <div className="mt-3">
                  <img
                    src={sanitizeRemoteImageUrl(post.mediaUrl)!}
                    alt={post.title}
                    className="w-full max-h-[420px] object-contain rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF]"
                  />
                </div>
              ) : null}
              <ExternalLinkCards text={post.body} />

              {post.tags?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-4">
                  {post.tags.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#6F675E] text-[11px] font-bold"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="mt-5 pt-4 border-t border-[#EFE9DF] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleApplaudPost()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-extrabold border ${
                      post.hasApplauded
                        ? 'bg-[#FDECEB] border-[#F2BCB8] text-[#D8483C]'
                        : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${post.hasApplauded ? 'fill-[#D8483C]' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{post.applaudsCount} Applause</span>
                  </button>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[12px] font-extrabold text-[#6F675E]">
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{post.commentsCount} Replies</span>
                  </span>
                </div>

                {post.linkedAssignmentId ? (
                  <Link
                    href={`/assignments/${post.linkedAssignmentId}/apply`}
                    className="inline-flex items-center h-8 px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold"
                  >
                    Apply to Brief →
                  </Link>
                ) : null}
              </div>
            </article>

            {/* Threaded Replies Section */}
            <section
              aria-label="Threaded replies"
              className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 space-y-4"
            >
              <h2 className="text-[15px] font-black text-[#14110F]">Replies ({comments.length})</h2>

              {topLevelComments.length === 0 ? (
                <p className="text-[12.5px] text-[#6F675E] py-3">
                  No replies yet. Start the discussion below!
                </p>
              ) : (
                <div className="space-y-3">
                  {topLevelComments.map((comment) => {
                    const isCommentAuthor = comment.authorId === post.authorId;
                    const isOwnComment = comment.authorId === user?.id;
                    const nested = childRepliesMap.get(comment.id) || [];

                    return (
                      <div key={comment.id} className="space-y-2">
                        <div className="rounded-[14px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3.5">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2 text-[12px]">
                              <strong className="text-[#14110F]">{comment.author?.name}</strong>
                              {isCommentAuthor ? (
                                <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black">
                                  AUTHOR
                                </span>
                              ) : null}
                              <span className="text-[#A39A8F] text-[11px]">
                                {formatRelativeTimeShort(comment.createdAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setReplyParent(comment)}
                                className="text-[11px] font-extrabold text-[#6F675E] hover:text-[#14110F]"
                              >
                                Reply
                              </button>
                              {isOwnComment ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(comment.id);
                                      setEditCommentText(comment.content);
                                    }}
                                    aria-label="Edit reply"
                                    className="text-[11px] font-extrabold text-[#14110F] hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(comment.id)}
                                    aria-label="Delete reply"
                                    className="text-[11px] font-extrabold text-[#D8483C]"
                                  >
                                    Delete
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </div>

                          {editingCommentId === comment.id ? (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                if (!accessToken || !editCommentText.trim()) return;
                                setSavingCommentEdit(true);
                                try {
                                  const updated = await communityService.updateComment(
                                    comment.id,
                                    { content: editCommentText.trim() },
                                    accessToken,
                                  );
                                  setComments((prev) =>
                                    prev.map((c) => (c.id === updated.id ? updated : c)),
                                  );
                                  setEditingCommentId(null);
                                  setNoticeMsg('Reply updated.');
                                } catch (err: unknown) {
                                  setNoticeMsg(
                                    err instanceof Error ? err.message : 'Unable to update reply.',
                                  );
                                } finally {
                                  setSavingCommentEdit(false);
                                }
                              }}
                              className="space-y-2 mt-2"
                            >
                              <textarea
                                rows={2}
                                required
                                value={editCommentText}
                                onChange={(e) => setEditCommentText(e.target.value)}
                                className="w-full rounded-[10px] border border-[#E7E0D5] bg-white p-2 text-[12.5px] text-[#14110F]"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingCommentId(null)}
                                  className="text-[11px] font-bold text-[#6F675E]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={savingCommentEdit}
                                  className="px-3 py-1 rounded-full bg-[#14110F] text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {savingCommentEdit ? 'Saving…' : 'Save'}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="text-[12.5px] text-[#6F675E]">{comment.content}</p>
                          )}

                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleApplaudComment(comment.id)}
                              className={`text-[11px] font-bold ${
                                comment.hasApplauded ? 'text-[#D8483C]' : 'text-[#A39A8F]'
                              }`}
                            >
                              ♥ {comment.applaudsCount}
                            </button>
                          </div>
                        </div>

                        {/* Nested Child Replies */}
                        {nested.map((child) => (
                          <div
                            key={child.id}
                            className="ml-6 rounded-[14px] border-[1.5px] border-[#FFD64A] bg-[#FFFDF4] p-3"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1 text-[12px]">
                              <div className="flex items-center gap-1.5">
                                <CornerDownRight
                                  className="w-3.5 h-3.5 text-[#C98A16]"
                                  aria-hidden="true"
                                />
                                <strong className="text-[#14110F]">{child.author?.name}</strong>
                                {child.authorId === post.authorId ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black">
                                    AUTHOR
                                  </span>
                                ) : null}
                                <span className="text-[#A39A8F] text-[11px]">
                                  {formatRelativeTimeShort(child.createdAt)}
                                </span>
                              </div>
                              {child.authorId === user?.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteComment(child.id)}
                                  className="text-[11px] font-extrabold text-[#D8483C]"
                                >
                                  Delete
                                </button>
                              ) : null}
                            </div>
                            <p className="text-[12.5px] text-[#6F675E] pl-5">{child.content}</p>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Reply Form */}
              <form onSubmit={handleSendReply} className="pt-2 space-y-2">
                {replyParent ? (
                  <div className="flex items-center justify-between rounded-full bg-[#FFF5DD] px-3 py-1 text-[11.5px] font-bold text-[#6E5118]">
                    <span>Replying to {replyParent.author?.name}</span>
                    <button
                      type="button"
                      onClick={() => setReplyParent(null)}
                      className="underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}

                <div className="flex items-center gap-2">
                  <label htmlFor="community-reply-input" className="sr-only">
                    Add a helpful reply
                  </label>
                  <input
                    id="community-reply-input"
                    type="text"
                    required
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Add a helpful reply…"
                    className="flex-1 h-10 px-4 rounded-full border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
                  />
                  <AuthButton type="submit" variant="primary" size="sm" loading={replying}>
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reply</span>
                  </AuthButton>
                </div>
              </form>
            </section>
          </div>
        ) : null}
      </ModuleStateView>

      {/* DLG-69 Delete Post */}
      <CommunityActionModal
        isOpen={deleteModalOpen}
        dialogId="DLG-69"
        busy={modalBusy}
        onClose={() => setDeleteModalOpen(false)}
        onConfirmDeletePost={async () => {
          if (!post || !accessToken) return;
          setModalBusy(true);
          try {
            await communityService.deletePost(post.id, accessToken);
            router.replace('/community');
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to delete post.');
          } finally {
            setModalBusy(false);
          }
        }}
      />

      {/* DLG-70 Post Hidden Notice */}
      <CommunityActionModal
        isOpen={hiddenModalOpen}
        dialogId="DLG-70"
        busy={modalBusy}
        hiddenRuleBroken={post?.ruleBroken || 'Community safety guidelines'}
        onClose={() => setHiddenModalOpen(false)}
        onSubmitAppeal={async (note) => {
          if (!post || !accessToken) return;
          setModalBusy(true);
          try {
            await communityService.submitHiddenPostAppeal(post.id, note, accessToken);
            setNoticeMsg('Appeal submitted to city moderators via support ticketing.');
            setHiddenModalOpen(false);
          } catch (err: unknown) {
            setNoticeMsg(err instanceof Error ? err.message : 'Unable to submit appeal.');
          } finally {
            setModalBusy(false);
          }
        }}
      />

      {/* Shared DLG-95 Report Sheet */}
      {post ? (
        <ReportAbuseDialog
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          targetType="COMMUNITY_POST"
          targetId={post.id}
          targetName={post.title}
          onSubmitReport={async (input) => {
            return await communityService.submitPostReport(input, accessToken);
          }}
        />
      ) : null}

      <ProfileModal
        isOpen={editPostOpen}
        onClose={() => setEditPostOpen(false)}
        title="Edit Post"
        description="Refine your post title or body."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!post || !accessToken || !editPostTitle.trim() || !editPostBody.trim()) return;
            setModalBusy(true);
            try {
              const updated = await communityService.updatePost(
                post.id,
                { title: editPostTitle.trim(), body: editPostBody.trim() },
                accessToken,
              );
              setPost(enrichCommunityPost(updated));
              setEditPostOpen(false);
              setNoticeMsg('Post updated.');
            } catch (err: unknown) {
              setNoticeMsg(err instanceof Error ? err.message : 'Unable to update post.');
            } finally {
              setModalBusy(false);
            }
          }}
          className="space-y-3"
        >
          <input
            type="text"
            required
            maxLength={200}
            value={editPostTitle}
            onChange={(e) => setEditPostTitle(e.target.value)}
            aria-label="Edit post title"
            className="w-full h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13.5px] font-bold text-[#14110F]"
          />
          <textarea
            rows={5}
            required
            maxLength={10000}
            value={editPostBody}
            onChange={(e) => setEditPostBody(e.target.value)}
            aria-label="Edit post content"
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />
          <div className="flex justify-end gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditPostOpen(false)}
            >
              Cancel
            </AuthButton>
            <AuthButton type="submit" variant="primary" size="sm" loading={modalBusy}>
              Save Changes
            </AuthButton>
          </div>
        </form>
      </ProfileModal>
    </div>
  );
}
