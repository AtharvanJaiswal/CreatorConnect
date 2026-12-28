'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { AdminReportListItem } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { communityService } from '../../../../lib/community-service';
import { canModerateCommunity } from '../../../../lib/community-utils';
import { AdminCard } from '../../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../../components/admin/ui/AdminButton';
import { AdminErrorBanner } from '../../../../components/admin/ui/AdminErrorBanner';
import { parseAdminApiError, type AdminErrorState } from '../../../../lib/admin-error';
import { CommunityActionModal } from '../../../../components/community/CommunityActionModal';

const COMMUNITY_REPORT_TYPES = new Set([
  'COMMUNITY_POST',
  'COMMUNITY_COMMENT',
  'COMMUNITY_EVENT',
  'COMMUNITY',
]);

export default function AdminCommunityModeratorQueuePage() {
  const { user, accessToken } = useAuth();
  const allowed = canModerateCommunity(user);

  const [reports, setReports] = useState<AdminReportListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [directPostId, setDirectPostId] = useState('');
  const [selectedReport, setSelectedReport] = useState<AdminReportListItem | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedTitle, setSelectedTitle] = useState<string>('');
  const [moderating, setModerating] = useState(false);

  const loadQueue = useCallback(async () => {
    if (!accessToken || !allowed) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorState(null);
    try {
      const data = await communityService.adminListCommunityReports({ limit: 50 }, accessToken);
      const communityScoped = (data?.items || []).filter((r) =>
        COMMUNITY_REPORT_TYPES.has(String(r.targetType).toUpperCase()),
      );
      setReports(communityScoped);
    } catch (err: unknown) {
      setErrorState(parseAdminApiError(err, 'Failed to load community moderation queue.'));
    } finally {
      setLoading(false);
    }
  }, [accessToken, allowed]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const counts = useMemo(() => {
    let flagged = 0;
    let pending = 0;
    let resolved = 0;
    for (const r of reports) {
      if (r.status === 'PENDING') flagged += 1;
      else if (r.status === 'INVESTIGATING') pending += 1;
      else if (r.status === 'RESOLVED' || r.status === 'DISMISSED') resolved += 1;
    }
    return { flagged, pending, resolved };
  }, [reports]);

  if (!allowed) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-8 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-full bg-[#FDECEB] text-[#D8483C] grid place-items-center">
          <ShieldAlert className="w-7 h-7" aria-hidden="true" />
        </div>
        <h1 className="text-[20px] font-black text-[#14110F]">Moderator Role Required</h1>
        <p className="text-[13px] text-[#6F675E]">
          Screen J10 is strictly restricted to HUB_CURATOR, CITY_MODERATOR, or SUPER_ADMIN staff
          accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#14110F] text-[#FFD64A] text-[10.5px] font-black">
              J10 · ADMIN ONLY
            </span>
          </div>
          <h1 className="text-[24px] font-black text-[#14110F]">Community Moderator Queue</h1>
          <p className="text-[13px] text-[#6F675E]">
            Review flagged city hub posts, execute Hide / Restore / Delete actions, and write audit
            logs.
          </p>
        </div>

        <AdminButton variant="secondary" size="sm" onClick={() => void loadQueue()}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
          <span>Refresh Queue</span>
        </AdminButton>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-[18px] bg-[#FDECEB] border border-[#F3C3BF] p-4 text-center">
          <div className="text-[24px] font-black text-[#D8483C]">{counts.flagged}</div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D8483C]">
            Flagged
          </div>
        </div>
        <div className="rounded-[18px] bg-[#FFF5DD] border border-[#EED096] p-4 text-center">
          <div className="text-[24px] font-black text-[#C98A16]">{counts.pending}</div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#C98A16]">
            Pending Review
          </div>
        </div>
        <div className="rounded-[18px] bg-[#E7F6EE] border border-[#B6E09B] p-4 text-center">
          <div className="text-[24px] font-black text-[#2E9E6B]">{counts.resolved}</div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#2E9E6B]">
            Resolved
          </div>
        </div>
      </div>

      {/* Direct Post ID Moderation Lookup */}
      <AdminCard>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const id = directPostId.trim();
            if (!id) return;
            setSelectedReport(null);
            setSelectedPostId(id);
            setSelectedTitle(`Post ${id.slice(0, 8)}...`);
          }}
          className="flex flex-wrap items-center gap-3"
        >
          <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px]">
            <Search
              className="w-4 h-4 text-[#A39A8F] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={directPostId}
              onChange={(e) => setDirectPostId(e.target.value)}
              placeholder="Moderate a community post directly by UUID..."
              aria-label="Community post UUID"
              className="w-full h-10 pl-10 pr-4 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[13px]"
            />
          </div>
          <AdminButton type="submit" variant="primary" size="sm">
            Moderate Post ID
          </AdminButton>
        </form>
      </AdminCard>

      {errorState ? <AdminErrorBanner error={errorState} onRetry={() => void loadQueue()} /> : null}

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] px-4 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <AdminCard>
        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 rounded-[14px] bg-[#FAF6EF]" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <ShieldCheck className="w-8 h-8 mx-auto text-[#2E9E6B]" aria-hidden="true" />
            <h2 className="text-[16px] font-black text-[#14110F]">
              No Open Community Post Reports
            </h2>
            <p className="text-[12.5px] text-[#6F675E]">
              Flagged community posts, comments, and events appear here automatically. You can also
              moderate any post by UUID above.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="rounded-[16px] border border-[#F3C3BF] border-l-4 border-l-[#D8483C] bg-[#FFF6F5] p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 flex-1 min-w-0 sm:min-w-[240px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <AdminBadge variant="danger">{report.category}</AdminBadge>
                    <AdminBadge variant="neutral">{report.targetType}</AdminBadge>
                    <span className="text-[11px] font-mono text-[#6F675E]">
                      Target: {report.targetId}
                    </span>
                  </div>
                  <p className="text-[13px] font-bold text-[#14110F]">{report.details}</p>
                  <p className="text-[11px] text-[#6F675E]">
                    Reported by {report.reporterEmail} · Status: {report.status}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <AdminButton
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setSelectedReport(report);
                      setSelectedPostId(report.targetId);
                      setSelectedTitle(report.details.slice(0, 64));
                    }}
                  >
                    Hide / Moderate
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await communityService.adminDismissReport(
                          report.id,
                          'Reviewed by city community moderator — no violation found.',
                          accessToken,
                        );
                        setNoticeMsg('Report dismissed.');
                        await loadQueue();
                      } catch (err: unknown) {
                        setErrorState(parseAdminApiError(err, 'Failed to dismiss report.'));
                      }
                    }}
                  >
                    Dismiss
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      {/* DLG-A7 Remove / Hide / Restore Content */}
      <CommunityActionModal
        isOpen={Boolean(selectedPostId)}
        dialogId="DLG-A7"
        busy={moderating}
        adminTargetTitle={selectedTitle}
        onClose={() => {
          setSelectedPostId(null);
          setSelectedReport(null);
        }}
        onConfirmAdminModerate={async ({ action, reason }) => {
          if (!selectedPostId || !accessToken) return;
          setModerating(true);
          try {
            await communityService.moderatePost(selectedPostId, action, reason, accessToken);
            if (selectedReport) {
              await communityService.adminResolveReport(
                selectedReport.id,
                action === 'UNHIDE' ? 'NO_ACTION' : 'CONTENT_REMOVED',
                reason,
                accessToken,
              );
            }
            setNoticeMsg(
              `Executed ${action} on post ${selectedPostId.slice(0, 8)} with audit log.`,
            );
            setSelectedPostId(null);
            setSelectedReport(null);
            await loadQueue();
          } catch (err: unknown) {
            setErrorState(parseAdminApiError(err, 'Failed to execute community moderation.'));
          } finally {
            setModerating(false);
          }
        }}
      />
    </div>
  );
}
