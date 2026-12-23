'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  ApplicationResponse,
  AssignmentResponse,
  ProjectResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import {
  applicationsInvitesService,
  mapApplicationToViewModel,
} from '../../../lib/applications-invites-service';
import {
  canApplyRole,
  countApplicationsByTab,
  filterApplicationsByTab,
} from '../../../lib/applications-invites-utils';
import type { ApplicationTab, ApplicationViewModel } from '../../../types/applications-invites';
import { ModuleHSubnav } from '../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../components/applications-invites/ModuleStateView';
import { ApplicationCard } from '../../../components/applications-invites/ApplicationCard';
import { ApplicationStatusTimeline } from '../../../components/applications-invites/ApplicationStatusTimeline';
import { ActionConfirmationModal } from '../../../components/applications-invites/ActionConfirmationModal';

const TABS: ReadonlyArray<{ id: ApplicationTab; label: string }> = [
  { id: 'ACTIVE', label: 'Active' },
  { id: 'SHORTLISTED', label: 'Shortlisted' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'CLOSED', label: 'Closed' },
];

export default function MyApplicationsDashboardPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const canApply = !user || canApplyRole(user.roles);

  const [items, setItems] = useState<ApplicationViewModel[]>([]);
  const [activeTab, setActiveTab] = useState<ApplicationTab>('ACTIVE');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<ApplicationViewModel | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [openingChatId, setOpeningChatId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken || !canApply) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [apps, projects] = await Promise.all([
        applicationsInvitesService.listMyApplications(accessToken),
        applicationsInvitesService
          .listProjects('talent', accessToken)
          .catch(() => [] as ProjectResponse[]),
      ]);

      const projectByAssignmentId = new Map<string, string>();
      for (const p of projects) {
        projectByAssignmentId.set(p.assignmentId, p.id);
      }

      const uniqueAssignmentIds = Array.from(new Set(apps.map((a) => a.assignmentId)));
      const assignmentResults = await Promise.all(
        uniqueAssignmentIds.map((id) =>
          applicationsInvitesService.resolveAssignmentByIdOrSlug(id, accessToken).catch(() => null),
        ),
      );
      const assignmentsById = new Map<string, AssignmentResponse>();
      for (const brief of assignmentResults) {
        if (brief) assignmentsById.set(brief.id, brief);
      }

      const uniqueBrandIds = Array.from(
        new Set(
          Array.from(assignmentsById.values())
            .map((a) => a.brandId)
            .filter(Boolean),
        ),
      );
      const brandResults = await Promise.all(
        uniqueBrandIds.map((brandId) =>
          applicationsInvitesService.getPublicBrandProfile(brandId, accessToken).catch(() => null),
        ),
      );
      const brandsById = new Map<string, string>();
      brandResults.forEach((profile, idx) => {
        if (profile?.companyName) {
          brandsById.set(uniqueBrandIds[idx]!, profile.companyName);
        }
      });

      const mapped = apps.map((raw) => {
        const assignment = assignmentsById.get(raw.assignmentId);
        return mapApplicationToViewModel(raw, {
          assignment,
          brandName: assignment ? brandsById.get(assignment.brandId) : undefined,
          projectId: projectByAssignmentId.get(raw.assignmentId),
        });
      });

      setItems(mapped);
      const tabCounts = countApplicationsByTab(mapped);
      const initialTab: ApplicationTab =
        tabCounts.ACTIVE > 0
          ? 'ACTIVE'
          : tabCounts.SHORTLISTED > 0
            ? 'SHORTLISTED'
            : tabCounts.ACCEPTED > 0
              ? 'ACCEPTED'
              : 'CLOSED';
      setActiveTab(initialTab);
      setSelectedId((prev) => prev || mapped[0]?.id || null);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load your applications right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken, canApply]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(() => countApplicationsByTab(items), [items]);
  const visibleItems = useMemo(() => filterApplicationsByTab(items, activeTab), [items, activeTab]);
  const selectedItem = useMemo(
    () => visibleItems.find((i) => i.id === selectedId) || visibleItems[0] || items[0] || null,
    [visibleItems, selectedId, items],
  );

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget || !accessToken || withdrawing) return;
    setWithdrawing(true);
    try {
      const updatedRaw: ApplicationResponse = await applicationsInvitesService.withdrawApplication(
        withdrawTarget.id,
        accessToken,
      );
      setItems((prev) =>
        prev.map((item) =>
          item.id === withdrawTarget.id
            ? mapApplicationToViewModel(updatedRaw, {
                assignment: null,
                brandName: item.brandName,
                projectId: item.projectId,
              })
            : item,
        ),
      );
      setWithdrawTarget(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to withdraw proposal.');
      setWithdrawTarget(null);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleOpenChat = async (app: ApplicationViewModel) => {
    if (!app.brandId || !accessToken || openingChatId) return;
    setOpeningChatId(app.id);
    try {
      const conv = await applicationsInvitesService.startDirectChat(
        {
          recipientId: app.brandId,
          assignmentId: app.assignmentId,
          applicationId: app.id,
        },
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start brand chat.');
    } finally {
      setOpeningChatId(null);
    }
  };

  if (!canApply) {
    return (
      <div className="space-y-5">
        <ModuleHSubnav />
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-8 text-center space-y-3">
          <h1 className="text-[22px] font-black text-[#14110F]">Applicant Dashboard Only</h1>
          <p className="text-[13.5px] text-[#6F675E] max-w-md mx-auto">
            As a Brand account, review incoming talent proposals inside Manage Briefs instead.
          </p>
          <div className="pt-2">
            <Link
              href="/brand/briefs"
              className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] text-[13px] font-extrabold text-[#14110F]"
            >
              Manage Brand Briefs →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ModuleHSubnav />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-black tracking-[-0.025em] text-[#14110F]">
            My Applications
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-0.5">
            Monitor review progress, shortlisted pitches, and direct brand chats.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Application status filter">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            const pillStyle =
              tab.id === 'SHORTLISTED' && !active
                ? 'bg-[#FFF5DD] text-[#C98A16]'
                : tab.id === 'ACCEPTED' && !active
                  ? 'bg-[#E7F6EE] text-[#2E9E6B]'
                  : active
                    ? 'bg-[#14110F] text-white'
                    : 'bg-[#F2ECE1] text-[#14110F]';

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-bold transition-colors ${pillStyle}`}
              >
                {tab.label} ({counts[tab.id]})
              </button>
            );
          })}
        </div>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={items.length === 0}
        emptyTitle="No applications submitted yet"
        emptyDescription="Explore live paid briefs from verified Indian brands and submit your first pitch."
        emptyAction={
          <Link
            href="/assignments"
            className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] text-[13px] font-extrabold text-[#14110F]"
          >
            Browse Assignments
          </Link>
        }
        skeletonVariant="split"
        onRetry={() => void loadData()}
      >
        {visibleItems.length === 0 ? (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center space-y-2">
            <h2 className="text-[16px] font-black text-[#14110F]">
              No applications in this status tab
            </h2>
            <p className="text-[13px] text-[#6F675E]">
              Switch tabs above or browse active briefs to send a new proposal.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,1fr)_1.3fr] gap-5 items-start">
            <div className="space-y-3.5">
              {visibleItems.map((app) => (
                <ApplicationCard
                  key={app.id}
                  application={app}
                  selected={selectedItem?.id === app.id}
                  withdrawing={withdrawing && withdrawTarget?.id === app.id}
                  openingChat={openingChatId === app.id}
                  onSelect={(item) => setSelectedId(item.id)}
                  onWithdraw={(item) => setWithdrawTarget(item)}
                  onOpenChat={(item) => void handleOpenChat(item)}
                />
              ))}
            </div>

            {selectedItem ? (
              <ApplicationStatusTimeline
                briefTitle={selectedItem.briefTitle}
                brandName={selectedItem.brandName}
                status={selectedItem.status}
                steps={selectedItem.timeline}
                projectId={selectedItem.projectId}
                canOpenChat={selectedItem.canOpenChat}
                openingChat={openingChatId === selectedItem.id}
                onOpenChat={() => void handleOpenChat(selectedItem)}
                detailHref={`/applications/${encodeURIComponent(selectedItem.id)}`}
              />
            ) : null}
          </div>
        )}
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={withdrawTarget !== null}
        dialogId="DLG-50"
        brandName={withdrawTarget?.brandName}
        busy={withdrawing}
        onClose={() => setWithdrawTarget(null)}
        onConfirm={() => void handleConfirmWithdraw()}
      />
    </div>
  );
}
