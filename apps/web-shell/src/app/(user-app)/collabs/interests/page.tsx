'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { CollabInterestResponse } from '@creatorconnect/contracts';
import { MessageSquare } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import {
  collaborationsService,
  formatCollabWorkMode,
  getCollabStatusBadgeClass,
  hasEligibleCollabRole,
} from '../../../../lib/collaborations-service';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { CollabSubnav } from '../../../../components/collabs/CollabSubnav';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function MyCollabInterestsPage() {
  const { user, accessToken } = useAuth();
  const [items, setItems] = useState<CollabInterestResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const canCreate = hasEligibleCollabRole(user?.roles);

  const loadInterests = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await collaborationsService.listMyInterests({ limit: 40 }, accessToken);
      setItems(res.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load your submitted interests.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadInterests();
  }, [loadInterests]);

  const handleWithdraw = async (interestId: string) => {
    if (!accessToken) return;
    setBusyId(interestId);
    setErrorMsg(null);
    try {
      const updated = await collaborationsService.withdrawInterest(interestId, accessToken);
      setItems((prev) => prev.map((item) => (item.id === interestId ? updated : item)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to withdraw interest.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div>
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F] mb-1.5">
          PITCH TRACKER
        </span>
        <h1 className="text-[28px] font-black text-[#14110F] leading-tight">
          My Collaboration Pitches
        </h1>
        <p className="text-[13.5px] text-[#6F675E] mt-1">
          Track shortlisted, selected, or pending creator collaboration pitches.
        </p>
      </div>

      <CollabSubnav canCreate={canCreate} />

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && items.length === 0}
        emptyTitle="No collaboration pitches submitted yet"
        emptyDescription="Browse open creator collaboration boards to pitch your role skills and portfolio."
        emptyAction={
          <Link href="/collabs">
            <AuthButton variant="primary" size="sm">
              Browse Collab Requests →
            </AuthButton>
          </Link>
        }
        skeletonVariant="grid"
        onRetry={() => void loadInterests()}
      >
        <div className="space-y-3.5">
          {items.map((item) => {
            const canWithdraw =
              item.status === 'SUBMITTED' ||
              item.status === 'UNDER_REVIEW' ||
              item.status === 'SHORTLISTED';
            return (
              <article
                key={item.id}
                className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${getCollabStatusBadgeClass(
                        item.status,
                      )}`}
                    >
                      {item.status}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[10.5px] font-bold text-[#14110F]">
                      Role: {item.roleTitle}
                    </span>
                    {item.requestSummary ? (
                      <span className="text-[11px] font-semibold text-[#6F675E]">
                        {formatCollabWorkMode(item.requestSummary.workMode)}
                      </span>
                    ) : null}
                  </div>

                  <Link href={`/collabs/${item.requestId}`} className="block group">
                    <h2 className="text-[16px] font-black text-[#14110F] group-hover:underline">
                      {item.requestSummary?.title || 'Collaboration Request'}
                    </h2>
                  </Link>

                  <p className="text-[12.5px] text-[#6F675E] line-clamp-2">{item.pitch}</p>
                  {item.authorDecisionNote ? (
                    <p className="text-[12px] font-semibold text-[#14110F] bg-[#FAF6EF] rounded-[10px] px-3 py-1.5 inline-block">
                      Author note: {item.authorDecisionNote}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.conversationId ? (
                    <Link href={`/messages/${encodeURIComponent(item.conversationId)}`}>
                      <AuthButton variant="primary" size="sm">
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Chat</span>
                      </AuthButton>
                    </Link>
                  ) : null}
                  {canWithdraw ? (
                    <AuthButton
                      variant="outline"
                      size="sm"
                      loading={busyId === item.id}
                      onClick={() => void handleWithdraw(item.id)}
                    >
                      Withdraw
                    </AuthButton>
                  ) : null}
                  <Link href={`/collabs/${item.requestId}`}>
                    <AuthButton variant="outline" size="sm">
                      View Brief
                    </AuthButton>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </ModuleStateView>
    </PageContainer>
  );
}
