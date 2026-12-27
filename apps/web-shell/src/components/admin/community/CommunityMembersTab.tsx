'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Check, RefreshCw, Shield, Unlock, X } from 'lucide-react';
import type {
  CommunityMemberItem,
  CommunityMemberRole,
  CommunityMemberStatus,
} from '@creatorconnect/contracts';
import { AdminCard } from '../ui/AdminCard';
import { AdminBadge } from '../ui/AdminBadge';
import { AdminButton } from '../ui/AdminButton';
import { AdminModal } from '../ui/AdminModal';
import { AdminErrorBanner } from '../ui/AdminErrorBanner';
import { communityService, formatCommunityAdminError } from '../../../lib/community-service';
import type { AdminErrorState } from '../../../lib/admin-error';

export interface CommunityMembersTabProps {
  communityId: string;
  accessToken: string | null;
  canDecideMembers: boolean;
  onMemberMutated?: () => void;
}

export function CommunityMembersTab({
  communityId,
  accessToken,
  canDecideMembers,
  onMemberMutated,
}: CommunityMembersTabProps) {
  const [members, setMembers] = useState<CommunityMemberItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [pendingTotal, setPendingTotal] = useState<number>(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [statusFilter, setStatusFilter] = useState<CommunityMemberStatus | 'ALL'>('PENDING');
  const [roleFilter, setRoleFilter] = useState<CommunityMemberRole | 'ALL'>('ALL');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [reasonModal, setReasonModal] = useState<{
    member: CommunityMemberItem;
    action: 'REJECT' | 'BAN' | 'UNBAN';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const [roleModal, setRoleModal] = useState<CommunityMemberItem | null>(null);
  const [nextRole, setNextRole] = useState<CommunityMemberRole>('MEMBER');

  const loadMembers = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorState(null);
    try {
      const [res, pendingRes] = await Promise.all([
        communityService.adminListCommunityMembers(
          communityId,
          {
            limit: 25,
            includeTotal: true,
            ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
            ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
          },
          accessToken,
        ),
        communityService.adminListCommunityMembers(
          communityId,
          { status: 'PENDING', limit: 1, includeTotal: true },
          accessToken,
        ),
      ]);
      setMembers(res.items ?? []);
      setTotal(res.total ?? null);
      setPendingTotal(pendingRes.total ?? pendingRes.items?.length ?? 0);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load community memberships.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, communityId, roleFilter, statusFilter]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleLoadMore = async () => {
    if (!accessToken || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await communityService.adminListCommunityMembers(
        communityId,
        {
          limit: 25,
          cursor: nextCursor,
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
          ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
        },
        accessToken,
      );
      setMembers((prev) => {
        const seen = new Set(prev.map((m) => m.membershipId));
        return [...prev, ...(res.items ?? []).filter((m) => !seen.has(m.membershipId))];
      });
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load more members.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const executeDecision = async (
    targetUserId: string,
    input: Parameters<typeof communityService.adminDecideMembership>[2],
    successMsg: string,
  ) => {
    if (!accessToken || !canDecideMembers) return;
    setBusyUserId(targetUserId);
    setNotice(null);
    setErrorState(null);
    try {
      await communityService.adminDecideMembership(communityId, targetUserId, input, accessToken);
      setNotice(successMsg);
      await loadMembers();
      onMemberMutated?.();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Membership decision failed.'));
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdminCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter members by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CommunityMemberStatus | 'ALL')}
              className="h-9 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-xs font-bold text-[#14110F]"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">PENDING (Requests)</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="BANNED">BANNED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="LEFT">LEFT</option>
            </select>

            <select
              aria-label="Filter members by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as CommunityMemberRole | 'ALL')}
              className="h-9 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-xs font-bold text-[#14110F]"
            >
              <option value="ALL">All Roles</option>
              <option value="MEMBER">MEMBER</option>
              <option value="MODERATOR">MODERATOR</option>
              <option value="COMMUNITY_ADMIN">COMMUNITY_ADMIN</option>
            </select>

            {total !== null ? (
              <span className="text-xs font-semibold text-[#6F675E] tabular-nums">
                {total} matching
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => setStatusFilter('PENDING')}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                pendingTotal > 0
                  ? 'bg-[#FFF5DD] border-[#EED096] text-[#9A6700]'
                  : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
              }`}
            >
              {pendingTotal} Pending Request{pendingTotal === 1 ? '' : 's'}
            </button>
          </div>

          <AdminButton
            size="sm"
            variant="secondary"
            onClick={() => void loadMembers()}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </AdminButton>
        </div>
      </AdminCard>

      {errorState ? (
        <AdminErrorBanner error={errorState} onRetry={() => void loadMembers()} />
      ) : null}
      {notice ? (
        <div
          role="status"
          className="rounded-xl border border-[#BDE5D2] bg-[#E7F6EE] px-4 py-2.5 text-xs font-bold text-[#1D7A52]"
        >
          {notice}
        </div>
      ) : null}

      <AdminCard className="p-0 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((k) => (
              <div key={k} className="h-14 rounded-xl bg-[#F5F1E9] animate-pulse" />
            ))}
          </div>
        ) : members.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6F675E]">
            No memberships found matching the current filters.
          </div>
        ) : (
          <div className="divide-y divide-[#EFE9DF]">
            {members.map((m) => {
              const isBusy = busyUserId === m.userId;
              return (
                <div
                  key={m.membershipId}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#FAF6EF]/60"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex w-7 h-7 rounded-full bg-[#14110F] text-[#FFD64A] text-[11px] font-bold items-center justify-center shrink-0">
                        {m.user.initials}
                      </span>
                      <span className="font-bold text-sm text-[#14110F]">{m.user.name}</span>
                      <AdminBadge
                        variant={
                          m.role === 'COMMUNITY_ADMIN'
                            ? 'warning'
                            : m.role === 'MODERATOR'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {m.role}
                      </AdminBadge>
                      <AdminBadge
                        variant={
                          m.status === 'ACTIVE'
                            ? 'success'
                            : m.status === 'PENDING'
                              ? 'warning'
                              : m.status === 'BANNED'
                                ? 'danger'
                                : 'neutral'
                        }
                      >
                        {m.status}
                      </AdminBadge>
                    </div>
                    {m.requestNote ? (
                      <p className="text-xs text-[#14110F] bg-[#FFFDF4] border border-[#EFE9DF] rounded-lg px-2.5 py-1.5">
                        <span className="font-semibold text-[#6F675E]">Request Note:</span>{' '}
                        {m.requestNote}
                      </p>
                    ) : null}
                    {m.moderationReason ? (
                      <p className="text-xs text-[#D8483C]">
                        <span className="font-semibold">Reason:</span> {m.moderationReason}
                      </p>
                    ) : null}
                    <p className="text-[11px] text-[#6F675E]">
                      Requested {new Date(m.requestedAt).toLocaleString()}
                      {m.joinedAt ? ` · Joined ${new Date(m.joinedAt).toLocaleString()}` : ''}
                    </p>
                  </div>

                  {canDecideMembers ? (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {m.status === 'PENDING' && (
                        <>
                          <AdminButton
                            size="sm"
                            variant="primary"
                            disabled={isBusy}
                            icon={<Check className="w-3.5 h-3.5" />}
                            onClick={() =>
                              void executeDecision(
                                m.userId,
                                { action: 'APPROVE' },
                                `Approved ${m.user.name}.`,
                              )
                            }
                          >
                            Approve
                          </AdminButton>
                          <AdminButton
                            size="sm"
                            variant="danger"
                            disabled={isBusy}
                            icon={<X className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setReasonModal({ member: m, action: 'REJECT' });
                              setReasonText('');
                              setReasonError(null);
                            }}
                          >
                            Reject
                          </AdminButton>
                        </>
                      )}

                      {m.status === 'ACTIVE' && (
                        <>
                          <AdminButton
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            icon={<Shield className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setRoleModal(m);
                              setNextRole(m.role);
                            }}
                          >
                            Change Role
                          </AdminButton>
                          <AdminButton
                            size="sm"
                            variant="danger"
                            disabled={isBusy}
                            icon={<Ban className="w-3.5 h-3.5" />}
                            onClick={() => {
                              setReasonModal({ member: m, action: 'BAN' });
                              setReasonText('');
                              setReasonError(null);
                            }}
                          >
                            Ban
                          </AdminButton>
                        </>
                      )}

                      {m.status === 'BANNED' && (
                        <AdminButton
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          icon={<Unlock className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setReasonModal({ member: m, action: 'UNBAN' });
                            setReasonText('');
                            setReasonError(null);
                          }}
                        >
                          Unban
                        </AdminButton>
                      )}
                    </div>
                  ) : null}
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
            onClick={() => void handleLoadMore()}
          >
            Load More Members
          </AdminButton>
        </div>
      ) : null}

      {/* Reason Modal for Reject / Ban / Unban */}
      <AdminModal
        isOpen={Boolean(reasonModal)}
        onClose={() => setReasonModal(null)}
        maxWidth="sm"
        titleVariant={reasonModal?.action === 'UNBAN' ? 'default' : 'danger'}
        title={
          reasonModal?.action === 'REJECT'
            ? `Reject ${reasonModal.member.user.name}`
            : reasonModal?.action === 'BAN'
              ? `Ban ${reasonModal.member.user.name}`
              : `Unban ${reasonModal?.member.user.name || ''}`
        }
        subtitle="Audit reason is recorded in administrative logs (minimum 3 characters)."
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setReasonModal(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant={reasonModal?.action === 'UNBAN' ? 'primary' : 'danger'}
              onClick={() => {
                if (!reasonModal) return;
                const reason = reasonText.trim();
                if (reason.length < 3) {
                  setReasonError('Please enter an audit reason (at least 3 characters).');
                  return;
                }
                const target = reasonModal;
                setReasonModal(null);
                void executeDecision(
                  target.member.userId,
                  { action: target.action, reason },
                  `${target.action} applied to ${target.member.user.name}.`,
                );
              }}
            >
              Confirm {reasonModal?.action}
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="member-decision-reason"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E]"
          >
            Reason *
          </label>
          <textarea
            id="member-decision-reason"
            rows={3}
            value={reasonText}
            onChange={(e) => {
              setReasonText(e.target.value);
              setReasonError(null);
            }}
            placeholder="Describe reason for membership decision..."
            className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F]"
          />
          {reasonError ? <p className="text-xs font-bold text-[#D8483C]">{reasonError}</p> : null}
        </div>
      </AdminModal>

      {/* Role Assignment Modal */}
      <AdminModal
        isOpen={Boolean(roleModal)}
        onClose={() => setRoleModal(null)}
        maxWidth="sm"
        title={`Assign Role — ${roleModal?.user.name || ''}`}
        subtitle="Promote or demote member permissions within this community."
        footer={
          <div className="flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setRoleModal(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              onClick={() => {
                if (!roleModal) return;
                const target = roleModal;
                setRoleModal(null);
                void executeDecision(
                  target.userId,
                  {
                    action: 'SET_ROLE',
                    role: nextRole,
                    reason: `Role updated to ${nextRole} via Admin Console.`,
                  },
                  `Updated ${target.user.name} role to ${nextRole}.`,
                );
              }}
            >
              Save Role
            </AdminButton>
          </div>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="member-role-select"
            className="block text-xs font-bold uppercase tracking-wider text-[#6F675E]"
          >
            Community Role
          </label>
          <select
            id="member-role-select"
            value={nextRole}
            onChange={(e) => setNextRole(e.target.value as CommunityMemberRole)}
            className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
          >
            <option value="MEMBER">MEMBER</option>
            <option value="MODERATOR">MODERATOR</option>
            <option value="COMMUNITY_ADMIN">COMMUNITY_ADMIN</option>
          </select>
        </div>
      </AdminModal>
    </div>
  );
}
