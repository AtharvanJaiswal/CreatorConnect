'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Edit3,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Pin,
  Trash2,
  Users,
} from 'lucide-react';
import type { CommunityPost } from '../../types/community';
import {
  formatRelativeTimeShort,
  getAuthorBadgeMeta,
  getPostCardAccentClass,
  getPostTypeBadgeMeta,
} from '../../lib/community-utils';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface CommunityPostCardProps {
  post: CommunityPost;
  currentUserId?: string | null | undefined;
  onApplaud?: ((postId: string) => void) | undefined;
  onDeleteRequest?: ((post: CommunityPost) => void) | undefined;
  onEditRequest?: ((post: CommunityPost) => void) | undefined;
  onReportRequest?: ((post: CommunityPost) => void) | undefined;
  onConvertToAssignment?: ((post: CommunityPost) => void) | undefined;
  onRsvpClick?: ((post: CommunityPost) => void) | undefined;
  compact?: boolean | undefined;
}

export const CommunityPostCard = React.memo(function CommunityPostCard({
  post,
  currentUserId,
  onApplaud,
  onDeleteRequest,
  onEditRequest,
  onReportRequest,
  onConvertToAssignment,
  onRsvpClick,
  compact = false,
}: CommunityPostCardProps) {
  const accentClass = getPostCardAccentClass(post.uiType, post.isPinned);
  const badgeMeta = getPostTypeBadgeMeta(post.uiType);
  const isOwner = Boolean(currentUserId && currentUserId === post.authorId);
  const isBrandAuthor = post.author?.role?.toUpperCase() === 'BRAND';
  const authorBadgeMeta = getAuthorBadgeMeta(post.authorBadge);

  const applyHref = post.linkedAssignmentId
    ? `/assignments/${post.linkedAssignmentId}/apply`
    : `/community/posts/${post.id}`;

  const eventHref = post.linkedEventId
    ? `/community/events/${post.linkedEventId}`
    : `/community/posts/${post.id}`;

  return (
    <article
      data-testid={`community-post-card-${post.id}`}
      className={`rounded-[20px] border-[1.5px] p-[18px] shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col h-full transition-shadow hover:shadow-[0_6px_18px_rgba(20,17,15,0.07)] ${accentClass}`}
    >
      {/* Top Pinned / Linked Event Header */}
      {post.isPinned && post.linkedEvent ? (
        <div className="rounded-[14px] bg-[#14110F] text-white px-3.5 py-2.5 mb-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-black tracking-wide text-[#FFD64A]">
            <Pin className="w-3 h-3" aria-hidden="true" />
            <span>
              PINNED ·{' '}
              {new Date(post.linkedEvent.eventDate).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              })}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-extrabold">
            <Users className="w-3 h-3" aria-hidden="true" />
            <span>{post.linkedEvent.rsvpCount} going</span>
          </span>
        </div>
      ) : null}

      {/* Author Header */}
      <div className="flex items-start justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {sanitizeRemoteImageUrl(post.author?.avatarUrl) ? (
            <img
              src={sanitizeRemoteImageUrl(post.author?.avatarUrl)!}
              alt={post.author?.name || 'Author'}
              className="w-9 h-9 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] shrink-0">
              {post.author?.initials || 'CC'}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[12.5px] font-black text-[#14110F] truncate">
                {post.author?.name || 'CreatorPeep Member'}
              </span>
              {post.author?.isVerified ? (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black text-[#14110F]">
                  {isBrandAuthor ? 'BRAND ✓' : 'VERIFIED ✓'}
                </span>
              ) : null}
              {authorBadgeMeta ? (
                <span
                  data-testid="post-author-role-badge"
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] font-black ${authorBadgeMeta.className}`}
                >
                  {authorBadgeMeta.label}
                </span>
              ) : null}
            </div>
            <div className="text-[10.5px] font-semibold text-[#A39A8F] truncate">
              {post.city} · {formatRelativeTimeShort(post.createdAt)}
            </div>
          </div>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold shrink-0 ${badgeMeta.className}`}
        >
          {badgeMeta.label}
        </span>
      </div>

      {/* Linked Assignment Pills for Opportunity */}
      {post.uiType === 'OPPORTUNITY' && post.linkedAssignment ? (
        <div className="flex flex-wrap gap-1.5 mb-2">
          <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[10.5px] font-extrabold">
            ₹{Math.round(post.linkedAssignment.budgetMax / 100).toLocaleString('en-IN')} Fixed
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#6F675E] text-[10.5px] font-extrabold">
            <MapPin className="w-3 h-3" aria-hidden="true" />
            <span>{post.city}</span>
          </span>
        </div>
      ) : null}

      {/* Title & Body */}
      <Link href={`/community/posts/${post.id}`} className="group block">
        <h3 className="text-[15px] font-black text-[#14110F] leading-snug group-hover:underline">
          {post.title}
        </h3>
      </Link>

      <p
        className={`text-[12.5px] text-[#6F675E] leading-relaxed mt-1.5 ${
          compact ? 'line-clamp-2' : 'line-clamp-3'
        }`}
      >
        {post.body}
      </p>

      {sanitizeRemoteImageUrl(post.mediaUrl) ? (
        <Link href={`/community/posts/${post.id}`} className="block mt-3">
          <img
            src={sanitizeRemoteImageUrl(post.mediaUrl)!}
            alt={post.title}
            className="w-full max-h-52 object-cover rounded-[14px] border border-[#E7E0D5]"
          />
        </Link>
      ) : null}

      {/* Tags */}
      {Array.isArray(post.tags) && post.tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {post.tags.slice(0, 5).map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full bg-[#F2ECE1] text-[#6F675E] text-[10.5px] font-bold"
            >
              #{tag}
            </span>
          ))}
        </div>
      ) : null}

      {/* Footer Actions */}
      <div className="mt-auto pt-3.5 mt-3 border-t border-[#EFE9DF] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onApplaud?.(post.id)}
            aria-pressed={post.hasApplauded}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-colors ${
              post.hasApplauded
                ? 'bg-[#FDECEB] border-[#F2BCB8] text-[#D8483C]'
                : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            <Heart
              className={`w-3 h-3 ${post.hasApplauded ? 'fill-[#D8483C]' : ''}`}
              aria-hidden="true"
            />
            <span>{post.applaudsCount} Applause</span>
          </button>

          <Link
            href={`/community/posts/${post.id}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#FAF6EF] border border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]"
          >
            <MessageSquare className="w-3 h-3" aria-hidden="true" />
            <span>{post.commentsCount} Replies</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          {isOwner &&
          post.uiType === 'OPPORTUNITY' &&
          !post.linkedAssignmentId &&
          onConvertToAssignment ? (
            <button
              type="button"
              onClick={() => onConvertToAssignment(post)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white border border-[#14110F] text-[#14110F] text-[11px] font-extrabold hover:bg-[#FAF6EF]"
            >
              <span>Convert</span>
            </button>
          ) : null}

          {post.uiType === 'OPPORTUNITY' ? (
            <Link
              href={applyHref}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[#14110F] text-white text-[11px] font-extrabold hover:bg-[#2A2521]"
            >
              <span>{post.linkedAssignmentId ? 'Apply Now' : 'View Brief'}</span>
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
            </Link>
          ) : post.uiType === 'EVENT' || post.linkedEvent ? (
            onRsvpClick ? (
              <button
                type="button"
                onClick={() => onRsvpClick(post)}
                className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[11px] font-extrabold hover:bg-[#F0C52F]"
              >
                <Calendar className="w-3 h-3" aria-hidden="true" />
                <span>RSVP Open</span>
              </button>
            ) : (
              <Link
                href={eventHref}
                className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[11px] font-extrabold"
              >
                <span>RSVP Open</span>
              </Link>
            )
          ) : (
            <Link
              href={`/community/posts/${post.id}`}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-full bg-[#F2ECE1] border border-[#E7E0D5] text-[#14110F] text-[11px] font-extrabold hover:bg-[#E7E0D5]/70"
            >
              <span>Open Thread →</span>
            </Link>
          )}

          {isOwner && onEditRequest ? (
            <button
              type="button"
              onClick={() => onEditRequest(post)}
              aria-label="Edit post"
              className="w-7 h-7 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[#14110F] grid place-items-center hover:border-[#14110F]"
            >
              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}

          {isOwner && onDeleteRequest ? (
            <button
              type="button"
              onClick={() => onDeleteRequest(post)}
              aria-label="Delete post"
              className="w-7 h-7 rounded-full border border-[#F2BCB8] bg-[#FDECEB] text-[#D8483C] grid place-items-center hover:bg-[#fbd7d4]"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}

          {!isOwner && onReportRequest ? (
            <button
              type="button"
              onClick={() => onReportRequest(post)}
              aria-label="Report post"
              className="w-7 h-7 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[#6F675E] hover:text-[#14110F] grid place-items-center"
            >
              <Flag className="w-3 h-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {post.uiType === 'OPPORTUNITY' && post.linkedAssignment ? (
        <div className="mt-2 flex items-center gap-1 text-[10.5px] font-extrabold text-[#2E9E6B]">
          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
          <span>Verified Brief</span>
        </div>
      ) : null}
    </article>
  );
});
