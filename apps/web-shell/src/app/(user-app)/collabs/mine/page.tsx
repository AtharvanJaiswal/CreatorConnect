'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { CollabRequestResponse } from '@creatorconnect/contracts';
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

export default function MyCollabRequestsPage() {
  const { user, accessToken } = useAuth();
  const [items, setItems] = useState<CollabRequestResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const canCreate = hasEligibleCollabRole(user?.roles);

  const loadMine = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await collaborationsService.listMyRequests({ limit: 30 }, accessToken);
      setItems(res.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load your collab requests.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadMine();
  }, [loadMine]);

  const handleTransition = async (
    req: CollabRequestResponse,
    action: 'publish' | 'pause' | 'close',
  ) => {
    if (!accessToken) return;
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      const updated =
        action === 'publish'
          ? await collaborationsService.publishRequest(req.id, req.version, accessToken)
          : action === 'pause'
            ? await collaborationsService.pauseRequest(req.id, req.version, accessToken)
            : await collaborationsService.closeRequest(req.id, req.version, accessToken);
      setItems((prev) => prev.map((item) => (item.id === req.id ? updated : item)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update request status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div>
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F] mb-1.5">
          AUTHOR WORKSPACE
        </span>
        <h1 className="text-[28px] font-black text-[#14110F] leading-tight">
          My Collaboration Requests
        </h1>
        <p className="text-[13.5px] text-[#6F675E] mt-1">
          Manage your active collab boards, publish drafts, and review creator pitches.
        </p>
      </div>

      <CollabSubnav canCreate={canCreate} />

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && items.length === 0}
        emptyTitle="You have not posted a collaboration request yet"
        emptyDescription="Spin up a peer collaboration brief to assemble co-creators without brand contracts."
        emptyAction={
          canCreate ? (
            <Link href="/collabs/new">
              <AuthButton variant="primary" size="sm">
                Create Collab Request →
              </AuthButton>
            </Link>
          ) : undefined
        }
        skeletonVariant="grid"
        onRetry={() => void loadMine()}
      >
        <div className="space-y-3.5">
          {items.map((req) => (
            <article
              key={req.id}
              className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${getCollabStatusBadgeClass(
                      req.status,
                    )}`}
                  >
                    {req.status}
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#6F675E]">
                    {formatCollabWorkMode(req.workMode)}
                    {req.city ? ` · ${req.city}` : ''} · {req.interestCount} pitch
                    {req.interestCount === 1 ? '' : 'es'}
                  </span>
                </div>
                <Link href={`/collabs/${req.id}`} className="block group">
                  <h2 className="text-[16px] font-black text-[#14110F] group-hover:underline">
                    {req.title}
                  </h2>
                </Link>
                <p className="text-[12.5px] text-[#6F675E] truncate">{req.collaborationGoal}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(req.status === 'DRAFT' || req.status === 'PAUSED') && (
                  <AuthButton
                    variant="primary"
                    size="sm"
                    loading={busyId === req.id}
                    onClick={() => void handleTransition(req, 'publish')}
                  >
                    Publish
                  </AuthButton>
                )}
                {req.status === 'PUBLISHED' && (
                  <AuthButton
                    variant="outline"
                    size="sm"
                    loading={busyId === req.id}
                    onClick={() => void handleTransition(req, 'pause')}
                  >
                    Pause
                  </AuthButton>
                )}
                {(req.status === 'PUBLISHED' ||
                  req.status === 'PAUSED' ||
                  req.status === 'FILLED') && (
                  <AuthButton
                    variant="outline"
                    size="sm"
                    loading={busyId === req.id}
                    onClick={() => void handleTransition(req, 'close')}
                  >
                    Close
                  </AuthButton>
                )}
                <Link href={`/collabs/${req.id}`}>
                  <AuthButton variant="dark" size="sm">
                    Manage Pitches →
                  </AuthButton>
                </Link>
              </div>
            </article>
          ))}
        </div>
      </ModuleStateView>
    </PageContainer>
  );
}
