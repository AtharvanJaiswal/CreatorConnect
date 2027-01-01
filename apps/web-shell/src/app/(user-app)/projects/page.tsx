'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ProjectResponse, ProjectStatus } from '@creatorconnect/contracts';
import { ArrowRight, Briefcase, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { apiClient } from '../../../lib/api-client';
import { PROJECT_STATUS_BADGE_MAP, formatHashAssignmentCode } from '../../../lib/assignments-utils';
import { escrowService } from '../../../lib/monetization/escrow-service';
import { formatInrFromPaise } from '../../../lib/monetization/money-math';
import { sanitizeRemoteImageUrl } from '../../../lib/responsive-utils';
import { PageContainer } from '../../../components/layout/PageContainer';
import { ModuleStateView } from '../../../components/applications-invites/ModuleStateView';
import { AuthButton } from '../../../components/auth/AuthButton';

type RoleFilter = 'all' | 'client' | 'talent';
type StatusTab = 'ALL' | 'ACTIVE' | 'PENDING_ESCROW' | 'COMPLETED';

interface EnrichedProjectRow {
  project: ProjectResponse;
  escrowBalance: number | null;
}

export default function ProjectsDirectoryPage() {
  const { user, accessToken } = useAuth();
  const isDefaultBrand = Boolean(user?.roles?.includes('BRAND'));

  const [roleFilter, setRoleFilter] = useState<RoleFilter>(isDefaultBrand ? 'client' : 'talent');
  const [statusTab, setStatusTab] = useState<StatusTab>('ALL');
  const [rows, setRows] = useState<EnrichedProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.get<ProjectResponse[]>('/api/v1/projects', {
        token: accessToken,
        params: roleFilter === 'all' ? undefined : { role: roleFilter },
      });

      const projects = Array.isArray(list) ? list : [];
      const enriched = await Promise.all(
        projects.slice(0, 40).map(async (project) => {
          const escrow = await escrowService
            .getProjectEscrow(project.id, accessToken)
            .catch(() => null);
          return { project, escrowBalance: escrow ? escrow.balance : null };
        }),
      );
      setRows(enriched);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load your projects.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, roleFilter]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const filteredRows = useMemo(() => {
    return rows.filter(({ project, escrowBalance }) => {
      if (statusTab === 'ALL') return true;
      if (statusTab === 'COMPLETED') return project.status === 'COMPLETED';
      if (statusTab === 'PENDING_ESCROW') {
        return (
          project.status !== 'COMPLETED' &&
          project.status !== 'CANCELLED' &&
          (escrowBalance ?? 0) < project.totalAmount
        );
      }
      // ACTIVE: IN_PROGRESS | SUBMITTED | REVISION_REQUESTED | APPROVED | DISPUTED
      return project.status !== 'COMPLETED' && project.status !== 'CANCELLED';
    });
  }, [rows, statusTab]);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F] mb-1.5">
            ESCROW &amp; MILESTONES
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            Projects Workspace
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Track funded escrow milestones, brand deliverables, and completed project reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Project role perspective"
            className="inline-flex rounded-full border border-[#E7E0D5] bg-white p-1"
          >
            {[
              { key: 'talent' as const, label: 'Creator Work' },
              { key: 'client' as const, label: 'Brand Client' },
              { key: 'all' as const, label: 'All Projects' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRoleFilter(opt.key)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-extrabold transition-colors ${
                  roleFilter === opt.key
                    ? 'bg-[#14110F] text-white'
                    : 'text-[#6F675E] hover:text-[#14110F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Link href="/reviews">
            <AuthButton variant="outline" size="sm">
              Verified Reviews
            </AuthButton>
          </Link>
        </div>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D5] pb-2">
        {[
          { key: 'ALL' as const, label: 'All' },
          { key: 'ACTIVE' as const, label: 'Active' },
          { key: 'PENDING_ESCROW' as const, label: 'Pending Escrow' },
          { key: 'COMPLETED' as const, label: 'Completed' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatusTab(tab.key)}
            className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border transition-colors ${
              statusTab === tab.key
                ? 'bg-[#14110F] border-[#14110F] text-white'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && filteredRows.length === 0}
        emptyTitle="No matching projects found"
        emptyDescription="Projects appear automatically once a brief application or direct invitation is accepted."
        emptyAction={
          <Link href={roleFilter === 'client' ? '/brand/briefs' : '/assignments'}>
            <AuthButton variant="primary" size="sm">
              {roleFilter === 'client' ? 'View Brand Briefs →' : 'Browse Assignments →'}
            </AuthButton>
          </Link>
        }
        skeletonVariant="grid"
        onRetry={() => void loadProjects()}
      >
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredRows.map(({ project, escrowBalance }) => {
            const isViewerClient = user?.id === project.clientId;
            const counterpartyName = isViewerClient
              ? project.talentName || 'Hired Creator'
              : project.clientName || 'Brand Client';
            const counterpartyAvatar = sanitizeRemoteImageUrl(
              isViewerClient ? project.talentAvatarUrl : project.clientAvatarUrl,
            );
            const statusCfg = PROJECT_STATUS_BADGE_MAP[project.status as ProjectStatus];
            const assignmentCode = formatHashAssignmentCode(
              project.assignmentId,
              project.createdAt,
            );
            const needsEscrow =
              project.status !== 'COMPLETED' &&
              project.status !== 'CANCELLED' &&
              (escrowBalance ?? 0) < project.totalAmount;

            return (
              <article
                key={project.id}
                className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[22px] p-5 shadow-[0_3px_14px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-4 hover:border-[#14110F] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {counterpartyAvatar ? (
                        <img
                          src={counterpartyAvatar}
                          alt={counterpartyName}
                          className="w-10 h-10 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[12px] font-black text-[#14110F] shrink-0">
                          <Briefcase className="w-4 h-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-black text-[#14110F] truncate">
                          {counterpartyName}
                        </div>
                        <div className="text-[11px] font-mono font-bold text-[#6F675E]">
                          {assignmentCode}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {needsEscrow ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5DD] border border-[#EED096] text-[10.5px] font-extrabold text-[#C98A16]">
                          Pending Escrow
                        </span>
                      ) : null}
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${statusCfg.badgeClass}`}
                      >
                        {statusCfg.label}
                      </span>
                    </div>
                  </div>

                  <div>
                    <Link
                      href={`/projects/${encodeURIComponent(project.id)}`}
                      className="group block"
                    >
                      <h2 className="text-[16.5px] font-black text-[#14110F] group-hover:underline leading-snug">
                        {project.title}
                      </h2>
                    </Link>
                    {project.description ? (
                      <p className="text-[12.5px] text-[#6F675E] mt-1 line-clamp-2">
                        {project.description}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F0EAE0] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-3 text-[12px] tabular-nums">
                    <div>
                      <span className="text-[#6F675E]">Budget: </span>
                      <strong className="text-[#14110F]">
                        {formatInrFromPaise(project.totalAmount)}
                      </strong>
                    </div>
                    <div className="inline-flex items-center gap-1 text-[#2E9E6B] font-bold">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Escrow:{' '}
                        {escrowBalance !== null ? formatInrFromPaise(escrowBalance) : 'Pending'}
                      </span>
                    </div>
                  </div>

                  <Link href={`/projects/${encodeURIComponent(project.id)}`}>
                    <AuthButton variant="primary" size="sm">
                      <span>Open Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
