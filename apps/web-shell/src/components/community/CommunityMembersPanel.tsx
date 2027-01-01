'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { CommunityMemberItem, CommunityMemberRole } from '@creatorconnect/contracts';
import { CheckCircle2, Users } from 'lucide-react';
import { communityService } from '../../lib/community-service';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';
import { AuthButton } from '../auth/AuthButton';

export interface CommunityMembersPanelProps {
  communityIdOrSlug: string | null | undefined;
  communityName?: string | null | undefined;
  accessToken?: string | null | undefined;
}

const ROLE_FILTERS: Array<{ value: CommunityMemberRole | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'All Members' },
  { value: 'COMMUNITY_ADMIN', label: 'Admins' },
  { value: 'MODERATOR', label: 'Moderators' },
  { value: 'MEMBER', label: 'Creators & Brands' },
];

export function CommunityMembersPanel({
  communityIdOrSlug,
  communityName,
  accessToken,
}: CommunityMembersPanelProps) {
  const [roleFilter, setRoleFilter] = useState<CommunityMemberRole | 'ALL'>('ALL');
  const [members, setMembers] = useState<CommunityMemberItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    if (!accessToken || !communityIdOrSlug) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await communityService.listCommunityMembers(
        communityIdOrSlug,
        {
          ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
          status: 'ACTIVE',
          limit: 24,
          includeTotal: true,
        },
        accessToken,
      );
      setMembers(res.items || []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
      setTotal(res.total ?? null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load hub members.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, communityIdOrSlug, roleFilter]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleLoadMore = async () => {
    if (!accessToken || !communityIdOrSlug || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await communityService.listCommunityMembers(
        communityIdOrSlug,
        {
          ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
          status: 'ACTIVE',
          cursor: nextCursor,
          limit: 24,
        },
        accessToken,
      );
      setMembers((prev) => {
        const seen = new Set(prev.map((m) => m.membershipId));
        return [...prev, ...(res.items || []).filter((m) => !seen.has(m.membershipId))];
      });
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } finally {
      setLoadingMore(false);
    }
  };

  if (!communityIdOrSlug) {
    return (
      <div className="rounded-[20px] border border-[#E7E0D5] bg-white p-6 text-center space-y-2">
        <Users className="w-6 h-6 text-[#6F675E] mx-auto" aria-hidden="true" />
        <h2 className="text-[15px] font-black text-[#14110F]">Select an Active Community Hub</h2>
        <p className="text-[12.5px] text-[#6F675E]">
          Open a specific city or national hub to browse verified members.
        </p>
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <div className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15.5px] font-black text-[#14110F]">
            {communityName ? `${communityName} Directory` : 'Hub Members'}
            {total !== null ? ` (${total.toLocaleString('en-IN')})` : ''}
          </h2>
          <p className="text-[12px] text-[#6F675E]">
            Active members participating in this community hub.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ROLE_FILTERS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRoleFilter(opt.value)}
              className={`px-3 py-1 rounded-full text-[11.5px] font-extrabold border transition-colors ${
                roleFilter === opt.value
                  ? 'bg-[#14110F] border-[#14110F] text-white'
                  : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[#F2BCB8] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-bold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true">
          <div className="h-20 rounded-[18px] bg-white border border-[#E7E0D5] animate-pulse" />
          <div className="h-20 rounded-[18px] bg-white border border-[#E7E0D5] animate-pulse" />
        </div>
      ) : members.length === 0 ? (
        <div className="rounded-[20px] border border-[#E7E0D5] bg-white p-6 text-center text-[13px] text-[#6F675E]">
          No active members matched this role filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {members.map((member) => {
            const safeAvatar = sanitizeRemoteImageUrl(member.user.avatarUrl);
            return (
              <div
                key={member.membershipId}
                className="rounded-[18px] border-[1.5px] border-[#E7E0D5] bg-white p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {safeAvatar ? (
                    <img
                      src={safeAvatar}
                      alt={member.user.name}
                      className="w-10 h-10 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] shrink-0">
                      {member.user.initials || member.user.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13.5px] font-black text-[#14110F] truncate">
                        {member.user.name}
                      </span>
                      {member.user.isVerified ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" aria-hidden="true" />
                      ) : null}
                    </div>
                    <div className="text-[11.5px] text-[#6F675E]">
                      {member.user.role || 'Member'}
                      {member.joinedAt
                        ? ` · Joined ${new Date(member.joinedAt).toLocaleDateString('en-IN')}`
                        : ''}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                    member.role === 'COMMUNITY_ADMIN'
                      ? 'bg-[#14110F] text-[#FFD64A]'
                      : member.role === 'MODERATOR'
                        ? 'bg-[#FFD64A] border border-[#14110F] text-[#14110F]'
                        : 'bg-[#FAF6EF] border border-[#E7E0D5] text-[#6F675E]'
                  }`}
                >
                  {member.role === 'COMMUNITY_ADMIN'
                    ? 'Admin'
                    : member.role === 'MODERATOR'
                      ? 'Moderator'
                      : 'Member'}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {hasMore ? (
        <div className="flex justify-center pt-1">
          <AuthButton
            variant="outline"
            size="sm"
            loading={loadingMore}
            onClick={() => void handleLoadMore()}
          >
            Load More Members
          </AuthButton>
        </div>
      ) : null}
    </section>
  );
}
