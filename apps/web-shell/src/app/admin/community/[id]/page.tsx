'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Calendar, FileText, Save, Settings, ShieldCheck, Users } from 'lucide-react';
import type {
  CommunityItem,
  CommunityJoinPolicy,
  CommunityStatus,
  CommunityType,
  CommunityVisibility,
  UpdateCommunityInput,
} from '@creatorconnect/contracts';
import { AdminCard } from '../../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../../components/admin/ui/AdminModal';
import { AdminErrorBanner } from '../../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../../components/admin/ui/PermissionGate';
import { CommunityMembersTab } from '../../../../components/admin/community/CommunityMembersTab';
import { CommunityPostsTab } from '../../../../components/admin/community/CommunityPostsTab';
import { CommunityEventsTab } from '../../../../components/admin/community/CommunityEventsTab';
import { communityService, formatCommunityAdminError } from '../../../../lib/community-service';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../../lib/admin-permissions';
import { useAuth } from '../../../../providers/auth-provider';
import type { AdminErrorState } from '../../../../lib/admin-error';

const READ_PERMS = [
  'users.read',
  'settings.read',
  'reports.review',
  'reports.resolve',
  'reviews.moderate',
  'projects.moderate',
] as const;

const MANAGE_PERMS = ['settings.manage', 'projects.moderate', 'reports.resolve'] as const;
const MODERATE_PERMS = ['reports.resolve', 'reviews.moderate', 'projects.moderate'] as const;
const MEMBER_DECIDE_PERMS = ['users.update', 'reports.resolve', 'projects.moderate'] as const;

type DetailTab = 'settings' | 'members' | 'posts' | 'events';

export default function AdminCommunityDetailPage() {
  const params = useParams<{ id: string }>();
  const communityId = params?.id ? decodeURIComponent(params.id) : '';

  const { user, accessToken } = useAuth();
  const adminUser = user as AdminUserLike | null | undefined;
  const canRead = hasAnyAdminPermission(adminUser, READ_PERMS);
  const canManage = hasAnyAdminPermission(adminUser, MANAGE_PERMS);
  const canModerate = hasAnyAdminPermission(adminUser, MODERATE_PERMS);
  const canDecideMembers = hasAnyAdminPermission(adminUser, MEMBER_DECIDE_PERMS);

  const [activeTab, setActiveTab] = useState<DetailTab>('settings');
  const [community, setCommunity] = useState<CommunityItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<AdminErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Settings form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [communityType, setCommunityType] = useState<CommunityType>('CITY');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [visibility, setVisibility] = useState<CommunityVisibility>('PUBLIC');
  const [joinPolicy, setJoinPolicy] = useState<CommunityJoinPolicy>('OPEN');
  const [status, setStatus] = useState<CommunityStatus>('DRAFT');
  const [isDiscoverable, setIsDiscoverable] = useState(true);
  const [coverMediaId, setCoverMediaId] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  const hydrateSettingsForm = useCallback((c: CommunityItem) => {
    setName(c.name);
    setDescription(c.description);
    setRules(c.rules || '');
    setCommunityType(c.communityType);
    setCategory(c.category || '');
    setCity(c.city);
    setStateRegion(c.state || '');
    setVisibility(c.visibility);
    setJoinPolicy(c.joinPolicy);
    setStatus(c.status);
    setIsDiscoverable(c.isDiscoverable);
    setCoverMediaId(c.coverMediaId || '');
  }, []);

  const loadCommunity = useCallback(async () => {
    if (!accessToken || !communityId || !canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorState(null);
    try {
      const data = await communityService.getCommunity(communityId, accessToken);
      setCommunity(data);
      hydrateSettingsForm(data);
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to load community details.'));
      setCommunity(null);
    } finally {
      setLoading(false);
    }
  }, [accessToken, canRead, communityId, hydrateSettingsForm]);

  useEffect(() => {
    void loadCommunity();
  }, [loadCommunity]);

  const submitSettingsUpdate = async () => {
    if (!community || !accessToken || !canManage) return;
    setSavingSettings(true);
    setErrorState(null);
    setNotice(null);
    try {
      const payload: UpdateCommunityInput = {
        name: name.trim(),
        description: description.trim(),
        rules: rules.trim() || null,
        communityType,
        category: category.trim() || null,
        city: city.trim(),
        state: stateRegion.trim() || null,
        visibility,
        joinPolicy,
        status,
        isDiscoverable,
        coverMediaId: coverMediaId.trim() || null,
      };
      const updated = await communityService.adminUpdateCommunity(
        community.id,
        payload,
        accessToken,
      );
      setCommunity(updated);
      hydrateSettingsForm(updated);
      setNotice('Community settings saved.');
    } catch (err) {
      setErrorState(formatCommunityAdminError(err, 'Failed to save community settings.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSettingsFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!community || !canManage) return;
    if (status === 'ARCHIVED' && community.status !== 'ARCHIVED') {
      setArchiveConfirmOpen(true);
      return;
    }
    void submitSettingsUpdate();
  };

  return (
    <PermissionGate permissions={[...READ_PERMS]} showLockedPlaceholder lockedRole="alert">
      <div className="space-y-5">
        {/* Top Breadcrumb + Reports Queue Link */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/community"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14110F] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Communities
          </Link>

          <Link
            href="/admin/community/queue"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E0D5] bg-white px-3.5 py-2 text-xs font-bold text-[#14110F] hover:bg-[#FAF6EF]"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#C98A16]" />
            Reports Queue
          </Link>
        </div>

        {errorState ? (
          <AdminErrorBanner error={errorState} onRetry={() => void loadCommunity()} />
        ) : null}

        {notice ? (
          <div
            role="status"
            className="rounded-xl border border-[#BDE5D2] bg-[#E7F6EE] px-4 py-2.5 text-xs font-bold text-[#1D7A52]"
          >
            {notice}
          </div>
        ) : null}

        {loading ? (
          <AdminCard className="p-8 space-y-4">
            <div className="h-7 w-1/3 rounded bg-[#F5F1E9] animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-[#F5F1E9] animate-pulse" />
          </AdminCard>
        ) : !community ? (
          <AdminCard className="p-10 text-center text-sm text-[#6F675E]">
            Community could not be loaded or does not exist.
          </AdminCard>
        ) : (
          <>
            {/* Overview Header Card */}
            <AdminCard className="p-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-2xl font-bold text-[#14110F]">{community.name}</h1>
                    {community.isOfficial && <AdminBadge variant="warning">OFFICIAL</AdminBadge>}
                    <AdminBadge
                      variant={
                        community.status === 'ACTIVE'
                          ? 'success'
                          : community.status === 'DRAFT'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {community.status}
                    </AdminBadge>
                    <AdminBadge variant={community.visibility === 'PUBLIC' ? 'info' : 'neutral'}>
                      {community.visibility}
                    </AdminBadge>
                    <AdminBadge variant={community.joinPolicy === 'OPEN' ? 'success' : 'warning'}>
                      {community.joinPolicy === 'OPEN' ? 'Anyone Can Join' : 'Approval Required'}
                    </AdminBadge>
                  </div>
                  <p className="text-xs text-[#6F675E]">
                    <span className="font-mono">/{community.slug}</span> · {community.communityType}{' '}
                    · {community.city}
                    {community.state ? `, ${community.state}` : ''} · {community.country}
                  </p>
                </div>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="text-right">
                    <div className="text-xl font-bold text-[#14110F] tabular-nums">
                      {community.membersCount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F675E]">
                      Members
                    </div>
                  </div>
                  <div className="h-8 w-px bg-[#E7E0D5]" />
                  <div className="text-right">
                    <div className="text-xl font-bold text-[#14110F] tabular-nums">
                      {community.postsCount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F675E]">
                      Posts
                    </div>
                  </div>
                </div>
              </div>

              {/* Tab Navigation */}
              <div
                className="mt-5 pt-4 border-t border-[#EFE9DF] flex items-center gap-2 flex-wrap"
                role="tablist"
                aria-label="Community control sections"
              >
                {(
                  [
                    { key: 'settings', label: 'Settings & Controls', icon: Settings },
                    { key: 'members', label: 'Members & Approvals', icon: Users },
                    { key: 'posts', label: 'Posts & Announcements', icon: FileText },
                    { key: 'events', label: 'Events', icon: Calendar },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[#14110F] text-[#FFD64A]'
                          : 'bg-[#FAF6EF] text-[#6F675E] hover:text-[#14110F]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </AdminCard>

            {/* Tab 1: Settings & Controls */}
            {activeTab === 'settings' && (
              <AdminCard className="p-6">
                <form onSubmit={handleSettingsFormSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="detail-name"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Community Name
                      </label>
                      <input
                        id="detail-name"
                        type="text"
                        disabled={!canManage}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="detail-category"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Category
                      </label>
                      <input
                        id="detail-category"
                        type="text"
                        disabled={!canManage}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Optional category"
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="detail-city"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        City
                      </label>
                      <input
                        id="detail-city"
                        type="text"
                        disabled={!canManage}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="detail-state"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        State / Region
                      </label>
                      <input
                        id="detail-state"
                        type="text"
                        disabled={!canManage}
                        value={stateRegion}
                        onChange={(e) => setStateRegion(e.target.value)}
                        placeholder="Optional state"
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm text-[#14110F] disabled:opacity-60"
                      />
                    </div>
                  </div>

                  {/* Access, Discovery, Type & Lifecycle Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl border border-[#EFE9DF] bg-[#FAF6EF] p-4">
                    <div>
                      <label
                        htmlFor="detail-type"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Type
                      </label>
                      <select
                        id="detail-type"
                        disabled={!canManage}
                        value={communityType}
                        onChange={(e) => setCommunityType(e.target.value as CommunityType)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F] disabled:opacity-60"
                      >
                        <option value="CITY">CITY</option>
                        <option value="INTEREST">INTEREST</option>
                        <option value="HYBRID">HYBRID</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="detail-visibility"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Visibility
                      </label>
                      <select
                        id="detail-visibility"
                        disabled={!canManage}
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as CommunityVisibility)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F] disabled:opacity-60"
                      >
                        <option value="PUBLIC">PUBLIC</option>
                        <option value="PRIVATE">PRIVATE</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="detail-join-policy"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Join Policy
                      </label>
                      <select
                        id="detail-join-policy"
                        disabled={!canManage}
                        value={joinPolicy}
                        onChange={(e) => setJoinPolicy(e.target.value as CommunityJoinPolicy)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F] disabled:opacity-60"
                      >
                        <option value="OPEN">OPEN (Anyone Can Join)</option>
                        <option value="APPROVAL_REQUIRED">APPROVAL_REQUIRED</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="detail-status"
                        className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                      >
                        Status
                      </label>
                      <select
                        id="detail-status"
                        disabled={!canManage}
                        value={status}
                        onChange={(e) => setStatus(e.target.value as CommunityStatus)}
                        className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-white px-3 text-sm font-semibold text-[#14110F] disabled:opacity-60"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                    </div>

                    <label className="sm:col-span-2 lg:col-span-4 flex items-center gap-2.5 text-xs font-semibold text-[#14110F]">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={isDiscoverable}
                        onChange={(e) => setIsDiscoverable(e.target.checked)}
                        className="w-4 h-4 accent-[#14110F]"
                      />
                      <span>Show in creator community discovery (`isDiscoverable`)</span>
                    </label>
                  </div>

                  <div>
                    <label
                      htmlFor="detail-description"
                      className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                    >
                      Description
                    </label>
                    <textarea
                      id="detail-description"
                      rows={3}
                      disabled={!canManage}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F] disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="detail-rules"
                      className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                    >
                      Community Rules
                    </label>
                    <textarea
                      id="detail-rules"
                      rows={3}
                      disabled={!canManage}
                      value={rules}
                      onChange={(e) => setRules(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-sm text-[#14110F] disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="detail-cover"
                      className="block text-xs font-bold uppercase tracking-wider text-[#6F675E] mb-1.5"
                    >
                      Cover Media Asset ID (Optional UUID)
                    </label>
                    <input
                      id="detail-cover"
                      type="text"
                      disabled={!canManage}
                      value={coverMediaId}
                      onChange={(e) => setCoverMediaId(e.target.value)}
                      className="w-full h-10 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3.5 text-sm font-mono text-[#14110F] disabled:opacity-60"
                    />
                  </div>

                  {canManage ? (
                    <div className="flex justify-end">
                      <AdminButton
                        type="submit"
                        variant="primary"
                        loading={savingSettings}
                        icon={<Save className="w-4 h-4" />}
                      >
                        Save Settings
                      </AdminButton>
                    </div>
                  ) : null}
                </form>
              </AdminCard>
            )}

            {/* Tab 2: Members & Approvals */}
            {activeTab === 'members' && (
              <CommunityMembersTab
                communityId={community.id}
                accessToken={accessToken}
                canDecideMembers={canDecideMembers}
                onMemberMutated={() => void loadCommunity()}
              />
            )}

            {/* Tab 3: Posts & Announcements */}
            {activeTab === 'posts' && (
              <CommunityPostsTab
                community={community}
                accessToken={accessToken}
                canModerate={canModerate}
                canManage={canManage}
                onPostMutated={() => void loadCommunity()}
              />
            )}

            {/* Tab 4: Events */}
            {activeTab === 'events' && (
              <CommunityEventsTab
                community={community}
                accessToken={accessToken}
                canManageEvents={canManage || canModerate}
              />
            )}
          </>
        )}

        {/* Archive Confirmation Modal */}
        <AdminModal
          isOpen={archiveConfirmOpen}
          onClose={() => setArchiveConfirmOpen(false)}
          maxWidth="sm"
          titleVariant="danger"
          title="Confirm Archive Community"
          subtitle={`Archiving "${community?.name || ''}" disables new posts/joins and removes it from active discovery.`}
          footer={
            <div className="flex justify-end gap-2">
              <AdminButton variant="secondary" onClick={() => setArchiveConfirmOpen(false)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="danger"
                loading={savingSettings}
                onClick={() => {
                  setArchiveConfirmOpen(false);
                  void submitSettingsUpdate();
                }}
              >
                Archive Community
              </AdminButton>
            </div>
          }
        >
          <p className="text-sm text-[#6F675E]">
            You can reactivate this community later by setting status back to ACTIVE.
          </p>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
