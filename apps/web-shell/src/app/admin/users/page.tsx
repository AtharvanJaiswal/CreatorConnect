'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CheckCircle2,
  Download,
  Flag,
  Inbox,
  RefreshCw,
  Search,
  Tag,
  UserPlus,
} from 'lucide-react';
import type { AdminUserListItem, AdminUserListResponse } from '@creatorconnect/contracts';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { sanitizeRemoteImageUrl } from '../../../lib/responsive-utils';
import {
  AddTagModal,
  DirectMessageModal,
  InviteUserModal,
  ReactivateUserModal,
  SuspendUserModal,
  type TargetUserSummary,
} from '../../../components/admin/users/AdminUserModals';
import {
  buildUsersCsvContent,
  downloadCsvFile,
  formatDateShort,
  formatRelativeTime,
  formatRoleLabel,
  getAccountStatusBadge,
  getMembershipBadge,
  getRoleBadgeVariant,
  getUserInitials,
  getVerificationBadge,
} from '../../../components/admin/users/user-ui-helpers';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';

export default function AdminUsersPage() {
  const router = useRouter();

  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [withReportsCount, setWithReportsCount] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [verificationFilter, setVerificationFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [hasReportsOnly, setHasReportsOnly] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [suspendTarget, setSuspendTarget] = useState<TargetUserSummary | null>(null);
  const [suspendBulkIds, setSuspendBulkIds] = useState<string[] | undefined>(undefined);
  const [suspendOpen, setSuspendOpen] = useState(false);

  const [reactivateTarget, setReactivateTarget] = useState<TargetUserSummary | null>(null);
  const [reactivateOpen, setReactivateOpen] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [bulkMessageOpen, setBulkMessageOpen] = useState(false);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params: Record<string, string | number | boolean> = { page, limit };
      if (debouncedSearch) params.search = debouncedSearch;
      if (roleFilter !== 'ALL') params.role = roleFilter;
      if (verificationFilter !== 'ALL') params.verificationStatus = verificationFilter;
      if (statusFilter !== 'ALL') params.accountStatus = statusFilter;
      if (planFilter !== 'ALL') params.membershipPlan = planFilter;
      if (hasReportsOnly) params.hasReports = true;

      const data = await apiClient.get<AdminUserListResponse>('/api/v1/admin/users', { params });
      setUsers(data?.items ?? []);
      setTotalUsers(data?.total ?? 0);
      setWithReportsCount(data?.facets?.withReportsCount ?? 0);
      setSelectedIds([]);
    } catch (err) {
      setUsers([]);
      setTotalUsers(0);
      setFetchError(parseAdminApiError(err, 'Failed to load user directory from backend API.'));
    } finally {
      setIsLoading(false);
    }
  }, [
    page,
    limit,
    debouncedSearch,
    roleFilter,
    verificationFilter,
    statusFilter,
    planFilter,
    hasReportsOnly,
  ]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setRoleFilter('ALL');
    setVerificationFilter('ALL');
    setStatusFilter('ALL');
    setPlanFilter('ALL');
    setHasReportsOnly(false);
    setPage(1);
  };

  const toTargetSummary = (u: AdminUserListItem): TargetUserSummary => ({
    id: u.id,
    displayName: u.displayName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email,
    handle: u.handle || `@${u.email.split('@')[0]}`,
    email: u.email,
  });

  const handleExportCsv = (rowsToExport: AdminUserListItem[]) => {
    if (rowsToExport.length === 0) {
      showToast('No user rows available to export');
      return;
    }
    const csv = buildUsersCsvContent(rowsToExport);
    downloadCsvFile(`creatorconnect-users-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    showToast(`Exported ${rowsToExport.length} user record(s) to CSV`);
  };

  const allSelected = users.length > 0 && users.every((u) => selectedIds.includes(u.id));
  const toggleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? users.map((u) => u.id) : []);
  };
  const toggleRowSelection = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id),
    );
  };

  const totalPages = Math.max(1, Math.ceil(totalUsers / limit));

  return (
    <div className="space-y-6 font-sans-body">
      {/* Live Toast Feedback */}
      <div aria-live="polite" aria-atomic="true" className="fixed bottom-6 right-6 z-40">
        {toastMessage && (
          <div
            role="status"
            className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#14110F] text-white text-xs font-bold shadow-[0_12px_36px_rgba(20,17,15,0.2)]"
          >
            <CheckCircle2 className="w-4 h-4 text-[#2E9E6B] shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
            Users (ADM-05)
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Manage all{' '}
            <span className="font-bold text-[#14110F] tabular-nums">
              {totalUsers.toLocaleString('en-IN')}
            </span>{' '}
            registered platform accounts across all roles
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <AdminButton
            variant="outline"
            size="sm"
            onClick={fetchUsers}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </AdminButton>
          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => handleExportCsv(users)}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            Export CSV
          </AdminButton>
          <PermissionGate permission="users.update">
            <AdminButton
              variant="dark"
              size="sm"
              onClick={() => setInviteOpen(true)}
              icon={<UserPlus className="w-3.5 h-3.5" />}
            >
              Add User
            </AdminButton>
          </PermissionGate>
        </div>
      </div>

      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchUsers} />}

      {/* Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 rounded-2xl bg-[#14110F] text-white text-xs">
          <div>
            <span className="font-extrabold text-[#FFD64A] tabular-nums">{selectedIds.length}</span>{' '}
            user{selectedIds.length === 1 ? '' : 's'} selected
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <PermissionGate permission="users.update">
              <button
                type="button"
                onClick={() => setBulkMessageOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/15 hover:bg-white/25 font-bold transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                Send Notification
              </button>
            </PermissionGate>
            <button
              type="button"
              onClick={() => handleExportCsv(users.filter((u) => selectedIds.includes(u.id)))}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/15 hover:bg-white/25 font-bold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <PermissionGate permission="users.suspend">
              <button
                type="button"
                onClick={() => {
                  setSuspendTarget(null);
                  setSuspendBulkIds(selectedIds);
                  setSuspendOpen(true);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/15 hover:bg-[#D8483C] font-bold transition-colors"
              >
                Suspend Selected
              </button>
            </PermissionGate>
            <PermissionGate permission="users.update">
              <button
                type="button"
                onClick={() => setBulkTagOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-white/15 hover:bg-white/25 font-bold transition-colors"
              >
                <Tag className="w-3.5 h-3.5" />
                Assign Tag
              </button>
            </PermissionGate>
          </div>
        </div>
      )}

      {/* Main Directory Table Card */}
      <AdminCard padding="none" className="overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-4 border-b border-[#E7E0D5] flex flex-wrap items-center gap-2.5 bg-white">
          <div className="relative flex-1 min-w-[230px] max-w-sm">
            <Search
              className="w-4 h-4 text-[#A39A8F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search users by name, handle, email, or last 4 phone digits"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, handle, email, phone (last 4)..."
              className="w-full h-9 pl-10 pr-4 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-xs font-medium text-[#14110F] placeholder:text-[#A39A8F] focus:outline-none focus:bg-white focus:border-[#14110F] focus:ring-2 focus:ring-[#FFD64A]"
            />
          </div>

          <select
            aria-label="Filter by Role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className={`h-9 px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
              roleFilter !== 'ALL'
                ? 'bg-[#FFD64A] border-[#F0C52F] text-[#14110F] font-bold'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:bg-[#FAF6EF]'
            }`}
          >
            <option value="ALL">All Roles</option>
            <option value="CREATOR">Role: Creator</option>
            <option value="PRODUCTION_PRO">Role: Production Pro</option>
            <option value="BRAND">Role: Brand</option>
            <option value="PODCASTER">Role: Podcaster</option>
            <option value="ADMIN">Role: Admin</option>
          </select>

          <select
            aria-label="Filter by Verification Status"
            value={verificationFilter}
            onChange={(e) => {
              setVerificationFilter(e.target.value);
              setPage(1);
            }}
            className={`h-9 px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
              verificationFilter !== 'ALL'
                ? 'bg-[#FFD64A] border-[#F0C52F] text-[#14110F] font-bold'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:bg-[#FAF6EF]'
            }`}
          >
            <option value="ALL">Verification: All</option>
            <option value="VERIFIED">Verification: Verified</option>
            <option value="PENDING">Verification: Pending</option>
            <option value="UNVERIFIED">Verification: Unverified</option>
          </select>

          <select
            aria-label="Filter by Account Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={`h-9 px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
              statusFilter !== 'ALL'
                ? 'bg-[#FFD64A] border-[#F0C52F] text-[#14110F] font-bold'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:bg-[#FAF6EF]'
            }`}
          >
            <option value="ALL">Status: All</option>
            <option value="ACTIVE">Status: Active</option>
            <option value="SUSPENDED">Status: Suspended</option>
            <option value="BANNED">Status: Banned</option>
            <option value="DEACTIVATED">Status: Deactivated</option>
          </select>

          <select
            aria-label="Filter by Membership Plan"
            value={planFilter}
            onChange={(e) => {
              setPlanFilter(e.target.value);
              setPage(1);
            }}
            className={`h-9 px-3.5 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
              planFilter !== 'ALL'
                ? 'bg-[#FFD64A] border-[#F0C52F] text-[#14110F] font-bold'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:bg-[#FAF6EF]'
            }`}
          >
            <option value="ALL">Plan: All</option>
            <option value="FREE">Plan: Free</option>
            <option value="PREMIUM">Plan: Premium</option>
            <option value="BRAND_PREMIUM">Plan: Brand Premium</option>
          </select>

          <button
            type="button"
            aria-pressed={hasReportsOnly}
            onClick={() => {
              setHasReportsOnly((prev) => !prev);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-xs font-bold transition-colors ${
              hasReportsOnly
                ? 'bg-[#FBE9E7] border-[#D8483C] text-[#C4362A]'
                : 'bg-white border-[#E7E0D5] text-[#D8483C] hover:bg-[#FBE9E7]/50'
            }`}
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Has Reports ({withReportsCount})</span>
          </button>

          <AdminButton variant="ghost" size="sm" onClick={handleResetFilters} className="ml-auto">
            Reset
          </AdminButton>
        </div>

        {/* Semantic Responsive Table Region */}
        <div
          role="region"
          aria-label="Users Directory Table"
          tabIndex={0}
          className="overflow-x-auto custom-scrollbar min-h-[420px]"
        >
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              Platform users directory with role, masked PII, verification, membership, and status
              controls
            </caption>
            <thead className="sticky top-0 z-10 bg-[#F2ECE1] border-b border-[#E7E0D5]">
              <tr className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
                <th scope="col" className="py-3.5 pl-5 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible users"
                    checked={allSelected}
                    onChange={(e) => toggleSelectAll(e.target.checked)}
                    className="w-4 h-4 accent-[#FFD64A] rounded cursor-pointer"
                  />
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  User
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Handle
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Role(s)
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Email
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Phone
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  City / State
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Verification
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Membership
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Joined
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Last Active
                </th>
                <th scope="col" className="py-3.5 px-3 whitespace-nowrap">
                  Status
                </th>
                <th scope="col" className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE9DF] text-xs">
              {isLoading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} aria-hidden="true" className="h-14">
                    <td colSpan={13} className="px-5 py-3">
                      <div className="h-4 w-full rounded bg-[#EFE9DF] animate-pulse motion-reduce:animate-none" />
                    </td>
                  </tr>
                ))
              ) : users.length === 0 ? (
                <tr className="h-[340px]">
                  <td colSpan={13} className="py-16 text-center text-[#6F675E]">
                    <div className="flex flex-col items-center gap-2" role="status">
                      <Inbox className="w-8 h-8 text-[#A39A8F]" aria-hidden="true" />
                      <span className="text-sm font-semibold">
                        No users match the selected filters.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((row) => {
                  const fullName =
                    row.displayName ||
                    [row.firstName, row.lastName].filter(Boolean).join(' ') ||
                    row.email;
                  const verBadge = getVerificationBadge(row.verificationStatus);
                  const statusBadge = getAccountStatusBadge(row);
                  const planBadge = getMembershipBadge(row.membershipPlan);
                  const isSuspendedOrBanned = row.status === 'SUSPENDED' || Boolean(row.isBanned);

                  return (
                    <tr
                      key={row.id}
                      onClick={() => router.push(`/admin/users/${row.id}`)}
                      className="cursor-pointer hover:bg-[#FCFAF7] transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-2" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${fullName}`}
                          checked={selectedIds.includes(row.id)}
                          onChange={(e) => toggleRowSelection(row.id, e.target.checked)}
                          className="w-4 h-4 accent-[#FFD64A] rounded cursor-pointer"
                        />
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-[#FFD64A] border border-[#14110F]/10 flex items-center justify-center font-extrabold text-[11px] text-[#14110F] shrink-0">
                            {sanitizeRemoteImageUrl(row.avatarUrl) ? (
                              <img
                                src={sanitizeRemoteImageUrl(row.avatarUrl)!}
                                alt={fullName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              getUserInitials(fullName)
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-[#14110F]">{fullName}</div>
                            <div className="text-[11px] text-[#6F675E]">
                              {row.categorySubtitle || 'CreatorConnect Member'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono-code text-[#14110F] whitespace-nowrap">
                        {row.handle || `@${row.email.split('@')[0]}`}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1">
                          {row.roles.map((r) => (
                            <AdminBadge key={r} variant={getRoleBadgeVariant(r)} size="sm">
                              {formatRoleLabel(r)}
                            </AdminBadge>
                          ))}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[#6F675E] whitespace-nowrap">
                        {row.maskedEmail || row.email}
                      </td>
                      <td className="py-3.5 px-3 text-[#6F675E] whitespace-nowrap font-mono-code">
                        {row.maskedPhone || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-[#6F675E] whitespace-nowrap">
                        {row.cityState || '—'}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <AdminBadge variant={verBadge.variant} size="sm" dot>
                          {verBadge.label}
                        </AdminBadge>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <AdminBadge variant={planBadge.variant} size="sm">
                            {planBadge.label}
                          </AdminBadge>
                          <Link
                            href={`/admin/subscriptions?tab=matrix&userId=${encodeURIComponent(row.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            title="Inspect subscription & grant feature override"
                            className="text-[10px] font-bold text-[#2B73C2] hover:underline"
                          >
                            Access
                          </Link>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[#6F675E] whitespace-nowrap">
                        {formatDateShort(row.createdAt)}
                      </td>
                      <td className="py-3.5 px-3 text-[#6F675E] whitespace-nowrap">
                        {formatRelativeTime(row.lastActiveAt || row.updatedAt)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <AdminBadge variant={statusBadge.variant} size="sm" dot>
                          {statusBadge.label}
                        </AdminBadge>
                      </td>
                      <td
                        className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/admin/users/${row.id}`}
                            className="px-3 py-1 rounded-full text-xs font-bold text-[#6F675E] hover:text-[#14110F] hover:bg-[#F2ECE1] transition-colors"
                          >
                            View
                          </Link>
                          {isSuspendedOrBanned ? (
                            <PermissionGate permission="users.reactivate">
                              <button
                                type="button"
                                onClick={() => {
                                  setReactivateTarget(toTargetSummary(row));
                                  setReactivateOpen(true);
                                }}
                                className="px-3 py-1 rounded-full text-xs font-bold text-[#2E9E6B] hover:bg-[#E6F4EC] transition-colors"
                              >
                                Lift
                              </button>
                            </PermissionGate>
                          ) : (
                            <PermissionGate permission="users.suspend">
                              <button
                                type="button"
                                onClick={() => {
                                  setSuspendBulkIds(undefined);
                                  setSuspendTarget(toTargetSummary(row));
                                  setSuspendOpen(true);
                                }}
                                className="px-3 py-1 rounded-full text-xs font-bold text-[#D8483C] hover:bg-[#FBE9E7] transition-colors"
                              >
                                Suspend
                              </button>
                            </PermissionGate>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#FAF6EF] border-t border-[#E7E0D5] text-xs font-semibold text-[#6F675E]">
          <div>
            Showing{' '}
            <span className="font-bold text-[#14110F] tabular-nums">
              {users.length === 0 ? 0 : (page - 1) * limit + 1}–{(page - 1) * limit + users.length}
            </span>{' '}
            of{' '}
            <span className="font-bold text-[#14110F] tabular-nums">
              {totalUsers.toLocaleString('en-IN')}
            </span>{' '}
            users
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 h-8 rounded-full border border-[#E7E0D5] bg-white text-xs font-bold text-[#14110F] disabled:opacity-40 hover:bg-[#F2ECE1]"
            >
              Previous
            </button>
            <span className="px-3 text-xs font-bold text-[#14110F] tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 h-8 rounded-full border border-[#E7E0D5] bg-white text-xs font-bold text-[#14110F] disabled:opacity-40 hover:bg-[#F2ECE1]"
            >
              Next
            </button>
          </div>
        </div>
      </AdminCard>

      {/* Modals */}
      <SuspendUserModal
        isOpen={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        targetUser={suspendTarget}
        {...(suspendBulkIds ? { bulkUserIds: suspendBulkIds } : {})}
        onSuccess={(msg) => {
          showToast(msg);
          fetchUsers();
        }}
      />

      <ReactivateUserModal
        isOpen={reactivateOpen}
        onClose={() => setReactivateOpen(false)}
        targetUser={reactivateTarget}
        onSuccess={(msg) => {
          showToast(msg);
          fetchUsers();
        }}
      />

      <InviteUserModal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onSuccess={(msg) => {
          showToast(msg);
          fetchUsers();
        }}
      />

      <DirectMessageModal
        isOpen={bulkMessageOpen}
        onClose={() => setBulkMessageOpen(false)}
        bulkUserIds={selectedIds}
        onSuccess={(msg) => {
          showToast(msg);
          setSelectedIds([]);
        }}
      />

      <AddTagModal
        isOpen={bulkTagOpen}
        onClose={() => setBulkTagOpen(false)}
        bulkUserIds={selectedIds}
        onSuccess={(msg) => {
          showToast(msg);
          setSelectedIds([]);
          fetchUsers();
        }}
      />
    </div>
  );
}
