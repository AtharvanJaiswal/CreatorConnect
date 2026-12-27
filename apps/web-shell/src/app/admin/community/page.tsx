'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import type {
  CommunityItem,
  CommunityStatus,
  CommunityVisibility,
} from '@creatorconnect/contracts';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminTable, type Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { CommunityFormModal } from '../../../components/admin/community/CommunityFormModal';
import { communityService, formatCommunityAdminError } from '../../../lib/community-service';
import { resolveCommunityScope } from '../../../lib/community-utils';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../lib/admin-permissions';
import type { CommunityScope, ManagedCommunity } from '../../../types/community';
import { useAuth } from '../../../providers/auth-provider';
import type { AdminErrorState } from '../../../lib/admin-error';

const COMMUNITY_READ_PERMISSIONS = [
  'users.read',
  'settings.read',
  'reports.review',
  'reports.resolve',
  'reviews.moderate',
  'projects.moderate',
] as const;

const COMMUNITY_MANAGE_PERMISSIONS = [
  'settings.manage',
  'projects.moderate',
  'reports.resolve',
] as const;

interface CommunityKpis {
  total: number | null;
  active: number | null;
  draft: number | null;
  archived: number | null;
}

export default function AdminCommunitiesPage() {
  const { user, accessToken } = useAuth();
  const adminUser = user as AdminUserLike | null | undefined;
  const canRead = hasAnyAdminPermission(adminUser, COMMUNITY_READ_PERMISSIONS);
  const canManage = hasAnyAdminPermission(adminUser, COMMUNITY_MANAGE_PERMISSIONS);

  const [communities, setCommunities] = useState<ManagedCommunity[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [kpis, setKpis] = useState<CommunityKpis>({
    total: null,
    active: null,
    draft: null,
    archived: null,
  });

  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<CommunityScope | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<CommunityStatus | 'ALL'>('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState<CommunityVisibility | 'ALL'>('ALL');
  const [cityFilter, setCityFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingCommunity, setEditingCommunity] = useState<CommunityItem | null>(null);
  const [archiveConfirmTarget, setArchiveConfirmTarget] = useState<CommunityItem | null>(null);

  const loadKpis = useCallback(async () => {
    if (!accessToken || !canRead) return;
    const [allRes, activeRes, draftRes, archivedRes] = await Promise.allSettled([
      communityService.adminListCommunities({ limit: 1, includeTotal: true }, accessToken),
      communityService.adminListCommunities(
        { status: 'ACTIVE', limit: 1, includeTotal: true },
        accessToken,
      ),
      communityService.adminListCommunities(
        { status: 'DRAFT', limit: 1, includeTotal: true },
        accessToken,
      ),
      communityService.adminListCommunities(
        { status: 'ARCHIVED', limit: 1, includeTotal: true },
        accessToken,
      ),
    ]);

    setKpis({
      total:
        allRes.status === 'fulfilled' ? (allRes.value.total ?? allRes.value.items.length) : null,
      active:
        activeRes.status === 'fulfilled'
          ? (activeRes.value.total ?? activeRes.value.items.length)
          : null,
      draft:
        draftRes.status === 'fulfilled'
          ? (draftRes.value.total ?? draftRes.value.items.length)
          : null,
      archived:
        archivedRes.status === 'fulfilled'
          ? (archivedRes.value.total ?? archivedRes.value.items.length)
          : null,
    });
  }, [accessToken, canRead]);

  const loadCommunities = useCallback(async () => {
    if (!accessToken || !canRead) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorState(null);
    try {
      const [listRes] = await Promise.all([
        communityService.adminListCommunities(
          {
            limit: 20,
            includeTotal: true,
            ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
            ...(visibilityFilter !== 'ALL' ? { visibility: visibilityFilter } : {}),
            ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}),
            ...(search.trim() ? { search: search.trim() } : {}),
          },
          accessToken,
        ),
        loadKpis(),
      ]);

      setCommunities(listRes.items ?? []);
      setNextCursor(listRes.nextCursor ?? null);
      setHasMore(Boolean(listRes.hasMore));
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load managed communities.'));
      setCommunities([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, canRead, cityFilter, loadKpis, search, statusFilter, visibilityFilter]);

  useEffect(() => {
    void loadCommunities();
  }, [loadCommunities]);

  const handleLoadMore = async () => {
    if (!accessToken || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const more = await communityService.adminListCommunities(
        {
          limit: 20,
          cursor: nextCursor,
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
          ...(visibilityFilter !== 'ALL' ? { visibility: visibilityFilter } : {}),
          ...(cityFilter.trim() ? { city: cityFilter.trim() } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
        accessToken,
      );
      setCommunities((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...(more.items ?? []).filter((c) => !seen.has(c.id))];
      });
      setNextCursor(more.nextCursor ?? null);
      setHasMore(Boolean(more.hasMore));
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load additional communities.'));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleQuickPatch = async (
    target: CommunityItem,
    patch: Parameters<typeof communityService.adminUpdateCommunity>[1],
    successMessage: string,
  ) => {
    if (!accessToken || !canManage) return;
    setBusyId(target.id);
    setNotice(null);
    setErrorState(null);
    try {
      const updated = await communityService.adminUpdateCommunity(target.id, patch, accessToken);
      setCommunities((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setNotice(successMessage);
      await loadKpis();
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to update community settings.'));
    } finally {
      setBusyId(null);
    }
  };

  const displayedCommunities = communities.filter((c) => {
    if (scopeFilter === 'ALL') return true;
    return resolveCommunityScope(c) === scopeFilter;
  });

  const columns: Column<ManagedCommunity>[] = [
    {
      key: 'name',
      header: 'Community',
      render: (row) => {
        const scope = resolveCommunityScope(row);
        return (
          <div className="min-w-[200px]">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={`/admin/community/${row.id}`}
                className="font-bold text-[#14110F] hover:underline"
              >
                {row.name}
              </Link>
              <AdminBadge variant={scope === 'NATIONAL' ? 'warning' : 'neutral'}>
                {scope === 'NATIONAL' ? 'All-India' : 'Local'}
              </AdminBadge>
              {row.isOfficial && <AdminBadge variant="warning">OFFICIAL</AdminBadge>}
            </div>
            <div className="text-[11px] font-mono text-[#6F675E] mt-0.5">/{row.slug}</div>
            {row.owner ? (
              <div className="text-[11px] text-[#6F675E] mt-0.5">
                Owner: <strong className="text-[#14110F]">{row.owner.name}</strong>
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'typeLocation',
      header: 'Type & Location',
      render: (row) => (
        <div className="space-y-1">
          <span className="inline-block rounded-md bg-[#FAF6EF] border border-[#E7E0D5] px-2 py-0.5 text-[10px] font-bold text-[#14110F]">
            {row.communityType}
          </span>
          <div className="text-xs text-[#6F675E]">
            {row.city}
            {row.state ? `, ${row.state}` : ''} · {row.country}
          </div>
        </div>
      ),
    },
    {
      key: 'access',
      header: 'Access & Discovery',
      render: (row) => (
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <AdminBadge variant={row.visibility === 'PUBLIC' ? 'info' : 'neutral'}>
              {row.visibility === 'PUBLIC' ? (
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" /> PUBLIC
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <EyeOff className="w-3 h-3" /> PRIVATE
                </span>
              )}
            </AdminBadge>
            <AdminBadge variant={row.joinPolicy === 'OPEN' ? 'success' : 'warning'}>
              {row.joinPolicy === 'OPEN' ? 'Anyone Can Join' : 'Approval Required'}
            </AdminBadge>
          </div>
          <div className="text-[11px] text-[#6F675E]">
            {row.isDiscoverable ? 'Discoverable in directory' : 'Unlisted from directory'}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <AdminBadge
          variant={
            row.status === 'ACTIVE' ? 'success' : row.status === 'DRAFT' ? 'warning' : 'neutral'
          }
        >
          {row.status}
        </AdminBadge>
      ),
    },
    {
      key: 'engagement',
      header: 'Metrics',
      render: (row) => (
        <div className="text-xs text-[#14110F] tabular-nums space-y-0.5">
          <div className="font-semibold">{row.membersCount.toLocaleString('en-IN')} members</div>
          <div className="text-[#6F675E]">{row.postsCount.toLocaleString('en-IN')} posts</div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Controls',
      render: (row) => {
        const isBusy = busyId === row.id;
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <Link
              href={`/admin/community/${row.id}`}
              className="inline-flex items-center gap-1 rounded-xl bg-[#14110F] text-[#FFD64A] px-2.5 py-1.5 text-xs font-bold hover:bg-[#2A2521]"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Manage
            </Link>

            {canManage && (
              <>
                {row.status === 'DRAFT' || row.status === 'ARCHIVED' ? (
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() =>
                      void handleQuickPatch(
                        row,
                        { status: 'ACTIVE' },
                        `"${row.name}" is now ACTIVE and published.`,
                      )
                    }
                    icon={<CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" />}
                  >
                    Publish
                  </AdminButton>
                ) : (
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    disabled={isBusy}
                    onClick={() => setArchiveConfirmTarget(row)}
                    icon={<Archive className="w-3.5 h-3.5 text-[#6F675E]" />}
                  >
                    Archive
                  </AdminButton>
                )}

                <AdminButton
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={() =>
                    void handleQuickPatch(
                      row,
                      {
                        joinPolicy: row.joinPolicy === 'OPEN' ? 'APPROVAL_REQUIRED' : 'OPEN',
                      },
                      `Updated "${row.name}" join policy to ${
                        row.joinPolicy === 'OPEN' ? 'Approval Required' : 'Anyone Can Join'
                      }.`,
                    )
                  }
                  icon={
                    row.joinPolicy === 'OPEN' ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {row.joinPolicy === 'OPEN' ? 'Require Approval' : 'Make Open'}
                </AdminButton>

                <AdminButton
                  size="sm"
                  variant="ghost"
                  disabled={isBusy}
                  onClick={() => {
                    setFormMode('edit');
                    setEditingCommunity(row);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </AdminButton>
              </>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <PermissionGate
      permissions={[...COMMUNITY_READ_PERMISSIONS]}
      showLockedPlaceholder
      lockedRole="alert"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#14110F] tracking-tight">
              Dynamic{' '}
              <span className="font-serif-title italic font-normal text-[#14110F]">
                Communities
              </span>
            </h1>
            <p className="text-sm text-[#6F675E] mt-1">
              Create, configure, publish, and govern 100% dashboard-driven creator communities.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href="/admin/community/queue"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D5] bg-white px-3.5 py-2 text-xs font-bold text-[#14110F] hover:bg-[#FAF6EF]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#C98A16]" />
              Reports Queue
            </Link>
            <AdminButton
              variant="secondary"
              size="sm"
              onClick={() => void loadCommunities()}
              icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
            >
              Refresh
            </AdminButton>
            {canManage && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => {
                  setFormMode('create');
                  setEditingCommunity(null);
                  setFormOpen(true);
                }}
                icon={<Plus className="w-4 h-4" />}
              >
                Create Community
              </AdminButton>
            )}
          </div>
        </div>

        {errorState ? (
          <AdminErrorBanner error={errorState} onRetry={() => void loadCommunities()} />
        ) : null}

        {notice ? (
          <div
            role="status"
            className="rounded-2xl border border-[#BDE5D2] bg-[#E7F6EE] px-4 py-3 text-xs font-bold text-[#1D7A52] flex items-center justify-between gap-2"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="underline text-[#14110F]"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* KPI Summary Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <AdminCard className="p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6F675E]">
              <Globe className="w-3.5 h-3.5" />
              Total Communities
            </div>
            <div className="mt-2 text-2xl font-bold text-[#14110F] tabular-nums">
              {kpis.total !== null ? kpis.total.toLocaleString('en-IN') : '—'}
            </div>
          </AdminCard>

          <AdminCard className="p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2E9E6B]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Active
            </div>
            <div className="mt-2 text-2xl font-bold text-[#14110F] tabular-nums">
              {kpis.active !== null ? kpis.active.toLocaleString('en-IN') : '—'}
            </div>
          </AdminCard>

          <AdminCard className="p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C98A16]">
              <Users className="w-3.5 h-3.5" />
              Draft
            </div>
            <div className="mt-2 text-2xl font-bold text-[#14110F] tabular-nums">
              {kpis.draft !== null ? kpis.draft.toLocaleString('en-IN') : '—'}
            </div>
          </AdminCard>

          <AdminCard className="p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6F675E]">
              <Archive className="w-3.5 h-3.5" />
              Archived
            </div>
            <div className="mt-2 text-2xl font-bold text-[#14110F] tabular-nums">
              {kpis.archived !== null ? kpis.archived.toLocaleString('en-IN') : '—'}
            </div>
          </AdminCard>
        </div>

        {/* Search & Filter Bar */}
        <AdminCard className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#A39A8F] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search communities"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, slug, city..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] text-sm text-[#14110F]"
              />
            </div>

            <select
              aria-label="Filter by scope"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as CommunityScope | 'ALL')}
              className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="ALL">All Scopes</option>
              <option value="NATIONAL">All-India (NATIONAL)</option>
              <option value="LOCAL">Local City (LOCAL)</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CommunityStatus | 'ALL')}
              className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="DRAFT">DRAFT</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>

            <select
              aria-label="Filter by visibility"
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value as CommunityVisibility | 'ALL')}
              className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm font-semibold text-[#14110F]"
            >
              <option value="ALL">All Visibilities</option>
              <option value="PUBLIC">PUBLIC</option>
              <option value="PRIVATE">PRIVATE</option>
            </select>

            <input
              type="text"
              aria-label="Filter by exact city"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Filter exact city (e.g. Noida)"
              className="h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-sm text-[#14110F]"
            />
          </div>
        </AdminCard>

        {/* Communities Table */}
        <AdminTable
          columns={columns}
          data={displayedCommunities}
          isLoading={loading}
          emptyMessage="No communities found. Create your first dynamic community to get started."
        />

        {hasMore && nextCursor ? (
          <div className="flex justify-center">
            <AdminButton
              variant="secondary"
              loading={loadingMore}
              onClick={() => void handleLoadMore()}
            >
              Load More Communities
            </AdminButton>
          </div>
        ) : null}

        {/* Create / Edit Community Modal */}
        <CommunityFormModal
          isOpen={formOpen}
          mode={formMode}
          community={editingCommunity}
          accessToken={accessToken}
          onClose={() => setFormOpen(false)}
          onSaved={(saved) => {
            setNotice(
              formMode === 'create'
                ? `Created community "${saved.name}" (${saved.status}).`
                : `Updated "${saved.name}".`,
            );
            void loadCommunities();
          }}
        />

        {/* Archive Confirmation Modal */}
        <AdminModal
          isOpen={Boolean(archiveConfirmTarget)}
          onClose={() => setArchiveConfirmTarget(null)}
          maxWidth="sm"
          titleVariant="danger"
          title="Archive Community?"
          subtitle={
            archiveConfirmTarget
              ? `Archiving "${archiveConfirmTarget.name}" turns it read-only and hides it from public discovery.`
              : undefined
          }
          footer={
            <div className="flex justify-end gap-2">
              <AdminButton
                variant="secondary"
                onClick={() => setArchiveConfirmTarget(null)}
                disabled={Boolean(busyId)}
              >
                Cancel
              </AdminButton>
              <AdminButton
                variant="danger"
                loading={Boolean(archiveConfirmTarget && busyId === archiveConfirmTarget.id)}
                onClick={() => {
                  if (!archiveConfirmTarget) return;
                  const target = archiveConfirmTarget;
                  setArchiveConfirmTarget(null);
                  void handleQuickPatch(
                    target,
                    { status: 'ARCHIVED' },
                    `Archived "${target.name}".`,
                  );
                }}
              >
                Confirm Archive
              </AdminButton>
            </div>
          }
        >
          <p className="text-sm text-[#6F675E]">
            Members will retain read access to past history only if reactivated later. You can
            re-publish an archived community at any time.
          </p>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
