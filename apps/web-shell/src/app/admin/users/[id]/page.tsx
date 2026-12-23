'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Key,
  MessageSquare,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';
import { sanitizeRemoteImageUrl } from '../../../../lib/responsive-utils';
import type {
  AdminUserActivityTabResponse,
  AdminUserAssignmentsTabResponse,
  AdminUserDetailsResponse,
  AdminUserPaymentsTabResponse,
  AdminUserPortfolioTabResponse,
  AdminUserProfileTabData,
  AdminUserReportsTabResponse,
  AdminUserReviewsTabResponse,
  AdminUserRolesTabResponse,
  AdminUserSocialTabResponse,
  AdminUserTabKey,
} from '@creatorconnect/contracts';
import { AdminCard } from '../../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../../components/admin/ui/AdminModal';
import { AdminErrorBanner } from '../../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../../components/admin/ui/PermissionGate';
import { AdminUserDetailTabs } from '../../../../components/admin/users/AdminUserDetailTabs';
import {
  AddTagModal,
  BanUserModal,
  DirectMessageModal,
  ReactivateUserModal,
  SuspendUserModal,
  type TargetUserSummary,
} from '../../../../components/admin/users/AdminUserModals';
import {
  formatRoleLabel,
  getAccountStatusBadge,
  getMembershipBadge,
  getUserInitials,
  getVerificationBadge,
} from '../../../../components/admin/users/user-ui-helpers';
import { apiClient } from '../../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../../lib/admin-error';
import { useAuth } from '../../../../providers/auth-provider';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../../lib/admin-permissions';

export default function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: userId } = use(params);
  const { user: authUser } = useAuth();
  const canReadUsers = hasAnyAdminPermission(authUser as AdminUserLike | null | undefined, [
    'users.read',
  ]);

  const [details, setDetails] = useState<AdminUserDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  const [activeTab, setActiveTab] = useState<AdminUserTabKey>('profile');
  const [tabLoading, setTabLoading] = useState(false);
  const [tabError, setTabError] = useState<AdminErrorState | null>(null);

  // Per-tab cached state
  const [profileTab, setProfileTab] = useState<AdminUserProfileTabData | null>(null);
  const [rolesTab, setRolesTab] = useState<AdminUserRolesTabResponse | null>(null);
  const [socialTab, setSocialTab] = useState<AdminUserSocialTabResponse | null>(null);
  const [portfolioTab, setPortfolioTab] = useState<AdminUserPortfolioTabResponse | null>(null);
  const [assignmentsTab, setAssignmentsTab] = useState<AdminUserAssignmentsTabResponse | null>(
    null,
  );
  const [reviewsTab, setReviewsTab] = useState<AdminUserReviewsTabResponse | null>(null);
  const [paymentsTab, setPaymentsTab] = useState<AdminUserPaymentsTabResponse | null>(null);
  const [activityTab, setActivityTab] = useState<AdminUserActivityTabResponse | null>(null);
  const [reportsTab, setReportsTab] = useState<AdminUserReportsTabResponse | null>(null);

  // Modals & Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [banOpen, setBanOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [impersonateOpen, setImpersonateOpen] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const fetchUser = useCallback(async () => {
    if (!canReadUsers) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setFetchError(null);
    try {
      const data = await apiClient.get<AdminUserDetailsResponse>(`/api/v1/admin/users/${userId}`);
      setDetails(data);
      if (data.profileTab) {
        setProfileTab(data.profileTab);
      }
    } catch (err) {
      setDetails(null);
      setFetchError(parseAdminApiError(err, 'Failed to fetch user dossier from backend API.'));
    } finally {
      setIsLoading(false);
    }
  }, [userId, canReadUsers]);

  const loadTabData = useCallback(
    async (tab: AdminUserTabKey, force = false) => {
      if (tab === 'profile' && profileTab && !force) return;
      if (tab === 'roles' && rolesTab && !force) return;
      if (tab === 'social' && socialTab && !force) return;
      if (tab === 'portfolio' && portfolioTab && !force) return;
      if (tab === 'assignments' && assignmentsTab && !force) return;
      if (tab === 'reviews' && reviewsTab && !force) return;
      if (tab === 'payments' && paymentsTab && !force) return;
      if (tab === 'activity' && activityTab && !force) return;
      if (tab === 'reports' && reportsTab && !force) return;

      setTabLoading(true);
      setTabError(null);
      try {
        const res = await apiClient.get<unknown>(`/api/v1/admin/users/${userId}/tabs/${tab}`);
        switch (tab) {
          case 'profile':
            setProfileTab(res as AdminUserProfileTabData);
            break;
          case 'roles':
            setRolesTab(res as AdminUserRolesTabResponse);
            break;
          case 'social':
            setSocialTab(res as AdminUserSocialTabResponse);
            break;
          case 'portfolio':
            setPortfolioTab(res as AdminUserPortfolioTabResponse);
            break;
          case 'assignments':
            setAssignmentsTab(res as AdminUserAssignmentsTabResponse);
            break;
          case 'reviews':
            setReviewsTab(res as AdminUserReviewsTabResponse);
            break;
          case 'payments':
            setPaymentsTab(res as AdminUserPaymentsTabResponse);
            break;
          case 'activity':
            setActivityTab(res as AdminUserActivityTabResponse);
            break;
          case 'reports':
            setReportsTab(res as AdminUserReportsTabResponse);
            break;
        }
      } catch (err) {
        setTabError(parseAdminApiError(err, `Failed to load ${tab} section.`));
      } finally {
        setTabLoading(false);
      }
    },
    [
      userId,
      profileTab,
      rolesTab,
      socialTab,
      portfolioTab,
      assignmentsTab,
      reviewsTab,
      paymentsTab,
      activityTab,
      reportsTab,
    ],
  );

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const handleSelectTab = (tab: AdminUserTabKey) => {
    setActiveTab(tab);
    loadTabData(tab);
  };

  const refreshAfterMutation = async (msg: string, tabToReload?: AdminUserTabKey) => {
    showToast(msg);
    await fetchUser();
    if (tabToReload) {
      await loadTabData(tabToReload, true);
    } else if (activeTab !== 'profile') {
      await loadTabData(activeTab, true);
    }
  };

  if (!canReadUsers) {
    return (
      <PermissionGate permission="users.read" showLockedPlaceholder lockedRole="alert">
        <div />
      </PermissionGate>
    );
  }

  if (isLoading && !details) {
    return (
      <div className="py-20 text-center font-sans-body">
        <div className="w-8 h-8 rounded-full border-2 border-[#FFD64A] border-t-transparent animate-spin motion-reduce:animate-none mx-auto mb-3" />
        <span className="text-sm font-semibold text-[#6F675E]">Loading user workspace...</span>
      </div>
    );
  }

  if (fetchError || !details) {
    return (
      <div className="space-y-6 font-sans-body">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E7E0D5] bg-white hover:bg-[#F2ECE1] text-xs font-bold text-[#14110F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Users List
          </Link>
          <h1 className="text-2xl font-extrabold text-[#14110F] tracking-tight">
            User Profile Workspace
          </h1>
        </div>
        <AdminErrorBanner
          error={
            fetchError || {
              status: null,
              title: 'User Record Unavailable',
              detail: 'Unable to retrieve user details from backend API.',
              isUnauthorized: false,
              isForbidden: false,
            }
          }
          onRetry={fetchUser}
        />
      </div>
    );
  }

  const user = details.user;
  const profile = details.profile as Record<string, any> | null;
  const displayName =
    user.displayName ||
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    profile?.companyName ||
    user.email;
  const handle = user.handle || `@${user.email.split('@')[0]}`;
  const verBadge = getVerificationBadge(
    user.verificationStatus || (user.isVerified ? 'VERIFIED' : 'UNVERIFIED'),
  );
  const statusBadge = getAccountStatusBadge(user);
  const planBadge = getMembershipBadge(user.membershipPlan);
  const isSuspendedOrBanned = user.status === 'SUSPENDED' || Boolean(user.isBanned);

  const targetSummary: TargetUserSummary = {
    id: user.id,
    displayName,
    handle,
    email: user.email,
  };

  return (
    <div className="space-y-6 font-sans-body">
      {/* Live Toast */}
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

      {/* Profile Header Card */}
      <AdminCard padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#14110F]/10 bg-[#FFD64A] flex items-center justify-center shrink-0">
              {sanitizeRemoteImageUrl(user.avatarUrl) ? (
                <img
                  src={sanitizeRemoteImageUrl(user.avatarUrl)!}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-lg font-extrabold text-[#14110F]">
                  {getUserInitials(displayName)}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-[#14110F] tracking-tight">
                  {displayName}
                </h1>
                <AdminBadge variant={verBadge.variant} size="sm" dot>
                  {verBadge.label}
                </AdminBadge>
                <AdminBadge variant={statusBadge.variant} size="sm" dot>
                  {statusBadge.label}
                </AdminBadge>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-[#6F675E]">
                <span className="font-mono-code text-[#14110F] font-semibold">{handle}</span>
                <span>•</span>
                <span>{user.roles.map(formatRoleLabel).join(' / ') || 'Member'}</span>
                <span>•</span>
                <AdminBadge variant={planBadge.variant} size="sm">
                  {planBadge.label}
                </AdminBadge>
                <span>•</span>
                <span className="font-mono-code text-[11px]">UUID: {user.id}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <AdminButton
              variant="outline"
              size="sm"
              icon={<Key className="w-3.5 h-3.5" />}
              onClick={() => setImpersonateOpen(true)}
            >
              Impersonate
            </AdminButton>
            <PermissionGate permission="users.update">
              <AdminButton
                variant="outline"
                size="sm"
                icon={<MessageSquare className="w-3.5 h-3.5" />}
                onClick={() => setMessageOpen(true)}
              >
                Message
              </AdminButton>
            </PermissionGate>
            {isSuspendedOrBanned ? (
              <PermissionGate permission="users.reactivate">
                <AdminButton
                  variant="primary"
                  size="sm"
                  icon={<PlayCircle className="w-3.5 h-3.5" />}
                  onClick={() => setReactivateOpen(true)}
                >
                  Lift Suspension
                </AdminButton>
              </PermissionGate>
            ) : (
              <PermissionGate permission="users.suspend">
                <AdminButton
                  variant="outline"
                  size="sm"
                  icon={<PauseCircle className="w-3.5 h-3.5" />}
                  onClick={() => setSuspendOpen(true)}
                >
                  Suspend
                </AdminButton>
              </PermissionGate>
            )}
            <PermissionGate permission="users.suspend">
              <AdminButton
                variant="danger"
                size="sm"
                icon={<Ban className="w-3.5 h-3.5" />}
                onClick={() => setBanOpen(true)}
              >
                Ban
              </AdminButton>
            </PermissionGate>
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-[#E7E0D5] bg-white hover:bg-[#F2ECE1] text-xs font-bold text-[#14110F] transition-colors"
            >
              ← Users List
            </Link>
          </div>
        </div>
      </AdminCard>

      {/* 9-Tab Profile & Governance Workspace */}
      <AdminUserDetailTabs
        userId={user.id}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        tabLoading={tabLoading}
        tabError={tabError}
        onRetryTab={() => loadTabData(activeTab, true)}
        profileTab={profileTab}
        rolesTab={rolesTab}
        socialTab={socialTab}
        portfolioTab={portfolioTab}
        assignmentsTab={assignmentsTab}
        reviewsTab={reviewsTab}
        paymentsTab={paymentsTab}
        activityTab={activityTab}
        reportsTab={reportsTab}
        onOpenAddTag={() => setTagOpen(true)}
        onAppendNote={async (note) => {
          try {
            const notes = await apiClient.post(`/api/v1/admin/users/${user.id}/notes`, { note });
            setProfileTab((prev) =>
              prev ? { ...prev, adminNotes: notes as AdminUserProfileTabData['adminNotes'] } : prev,
            );
            showToast('Admin audit note saved');
          } catch (err) {
            showToast(parseAdminApiError(err, 'Failed to save admin note.').detail);
          }
        }}
        onAddRole={async (role) => {
          try {
            const updatedRoles = await apiClient.post<AdminUserRolesTabResponse>(
              `/api/v1/admin/users/${user.id}/roles`,
              { role },
            );
            setRolesTab(updatedRoles);
            await refreshAfterMutation(`Assigned role ${formatRoleLabel(role)}`, 'roles');
          } catch (err) {
            showToast(parseAdminApiError(err, 'Unable to assign role.').detail);
          }
        }}
        onRemoveRole={async (role) => {
          try {
            const updatedRoles = await apiClient.delete<AdminUserRolesTabResponse>(
              `/api/v1/admin/users/${user.id}/roles/${encodeURIComponent(role)}`,
            );
            setRolesTab(updatedRoles);
            await refreshAfterMutation(`Removed role ${formatRoleLabel(role)}`, 'roles');
          } catch (err) {
            showToast(parseAdminApiError(err, 'Unable to remove role.').detail);
          }
        }}
        onTogglePortfolioVisibility={async (itemId, hidden) => {
          try {
            await apiClient.post(`/api/v1/admin/users/${user.id}/portfolio/${itemId}/visibility`, {
              hidden,
            });
            await loadTabData('portfolio', true);
            showToast(hidden ? 'Portfolio item hidden' : 'Portfolio item restored');
          } catch (err) {
            showToast(parseAdminApiError(err, 'Unable to update portfolio visibility.').detail);
          }
        }}
        onToggleReviewVisibility={async (reviewId, hidden) => {
          try {
            await apiClient.post(`/api/v1/admin/users/${user.id}/reviews/${reviewId}/visibility`, {
              hidden,
            });
            await loadTabData('reviews', true);
            showToast(hidden ? 'Review hidden from public profile' : 'Review restored');
          } catch (err) {
            showToast(parseAdminApiError(err, 'Unable to update review visibility.').detail);
          }
        }}
      />

      {/* Interactive Governance Modals */}
      <SuspendUserModal
        isOpen={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        targetUser={targetSummary}
        onSuccess={(msg) => refreshAfterMutation(msg, activeTab)}
      />

      <ReactivateUserModal
        isOpen={reactivateOpen}
        onClose={() => setReactivateOpen(false)}
        targetUser={targetSummary}
        onSuccess={(msg) => refreshAfterMutation(msg, activeTab)}
      />

      <BanUserModal
        isOpen={banOpen}
        onClose={() => setBanOpen(false)}
        targetUser={targetSummary}
        onSuccess={(msg) => refreshAfterMutation(msg, activeTab)}
      />

      <DirectMessageModal
        isOpen={messageOpen}
        onClose={() => setMessageOpen(false)}
        targetUser={targetSummary}
        onSuccess={(msg) => refreshAfterMutation(msg)}
      />

      <AddTagModal
        isOpen={tagOpen}
        onClose={() => setTagOpen(false)}
        targetUser={targetSummary}
        onSuccess={(msg) => refreshAfterMutation(msg, 'profile')}
      />

      <AdminModal
        isOpen={impersonateOpen}
        onClose={() => setImpersonateOpen(false)}
        title="Read-Only Session Inspection"
        subtitle={`Target: ${displayName} (${handle})`}
        footer={
          <AdminButton variant="dark" size="sm" onClick={() => setImpersonateOpen(false)}>
            Close
          </AdminButton>
        }
      >
        <p className="text-xs text-[#6F675E] leading-relaxed">
          Full user credential impersonation is restricted by CreatorConnect zero-trust RBAC policy.
          All profile, social proof, portfolio, financial ledger, and moderation records for{' '}
          <strong className="text-[#14110F]">{displayName}</strong> are directly inspectable from
          the 9 administrative workspace tabs on this screen.
        </p>
      </AdminModal>
    </div>
  );
}
