'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Plus,
  Receipt,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  AdminUserActivityTabResponse,
  AdminUserAssignmentsTabResponse,
  AdminUserPaymentsTabResponse,
  AdminUserPortfolioTabResponse,
  AdminUserProfileTabData,
  AdminUserReportsTabResponse,
  AdminUserReviewsTabResponse,
  AdminUserRolesTabResponse,
  AdminUserSocialAccountItem,
  AdminUserSocialTabResponse,
  AdminUserTabKey,
} from '@creatorconnect/contracts';
import { AdminCard, AdminCardHeader } from '../ui/AdminCard';
import { AdminBadge } from '../ui/AdminBadge';
import { AdminButton } from '../ui/AdminButton';
import { AdminModal } from '../ui/AdminModal';
import { AdminErrorBanner } from '../ui/AdminErrorBanner';
import { PermissionGate } from '../ui/PermissionGate';
import type { AdminErrorState } from '../../../lib/admin-error';
import {
  formatDateShort,
  formatInrMinor,
  formatRoleLabel,
  getRoleBadgeVariant,
  getVerificationBadge,
} from './user-ui-helpers';

export const USER_DETAIL_TABS: ReadonlyArray<{ key: AdminUserTabKey; label: string }> = [
  { key: 'profile', label: 'Profile (ADM-06)' },
  { key: 'roles', label: 'Roles (ADM-07)' },
  { key: 'social', label: 'Social Accounts (ADM-08)' },
  { key: 'portfolio', label: 'Portfolio (ADM-09)' },
  { key: 'assignments', label: 'Assignments (ADM-10)' },
  { key: 'reviews', label: 'Reviews (ADM-11)' },
  { key: 'payments', label: 'Subscriptions & Payments (ADM-12)' },
  { key: 'activity', label: 'Activity Log (ADM-13)' },
  { key: 'reports', label: 'Reports & Flags (ADM-14)' },
];

export interface AdminUserDetailTabsProps {
  userId: string;
  activeTab: AdminUserTabKey;
  onSelectTab: (tab: AdminUserTabKey) => void;
  tabLoading: boolean;
  tabError: AdminErrorState | null;
  onRetryTab: () => void;
  profileTab: AdminUserProfileTabData | null;
  rolesTab: AdminUserRolesTabResponse | null;
  socialTab: AdminUserSocialTabResponse | null;
  portfolioTab: AdminUserPortfolioTabResponse | null;
  assignmentsTab: AdminUserAssignmentsTabResponse | null;
  reviewsTab: AdminUserReviewsTabResponse | null;
  paymentsTab: AdminUserPaymentsTabResponse | null;
  activityTab: AdminUserActivityTabResponse | null;
  reportsTab: AdminUserReportsTabResponse | null;
  onOpenAddTag: () => void;
  onAppendNote: (note: string) => Promise<void>;
  onAddRole: (role: string) => Promise<void>;
  onRemoveRole: (role: string) => Promise<void>;
  onTogglePortfolioVisibility: (itemId: string, hidden: boolean) => Promise<void>;
  onToggleReviewVisibility: (reviewId: string, hidden: boolean) => Promise<void>;
}

export function AdminUserDetailTabs(props: AdminUserDetailTabsProps) {
  const { activeTab, onSelectTab, tabLoading, tabError, onRetryTab } = props;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [noteInput, setNoteInput] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [roleToAdd, setRoleToAdd] = useState('');
  const [roleBusy, setRoleBusy] = useState(false);
  const [inspectedSocial, setInspectedSocial] = useState<AdminUserSocialAccountItem | null>(null);
  const [inspectedReceipt, setInspectedReceipt] = useState<
    AdminUserPaymentsTabResponse['transactions'][number] | null
  >(null);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % USER_DETAIL_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (idx - 1 + USER_DETAIL_TABS.length) % USER_DETAIL_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = USER_DETAIL_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetBtn = tabRefs.current[nextIdx];
      targetBtn?.focus();
      targetBtn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const handleSaveNote = async () => {
    if (noteInput.trim().length < 3) return;
    setNoteBusy(true);
    try {
      await props.onAppendNote(noteInput.trim());
      setNoteInput('');
    } finally {
      setNoteBusy(false);
    }
  };

  const handleRoleAddSubmit = async () => {
    const candidate = roleToAdd || props.rolesTab?.availableRolesToAdd[0];
    if (!candidate) return;
    setRoleBusy(true);
    try {
      await props.onAddRole(candidate);
      setRoleToAdd('');
    } finally {
      setRoleBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Single-Row Accessible Scrollable Pill Tablist (Modern Web Guidance: tabs) */}
      <div
        role="tablist"
        aria-label="User profile management sections"
        className="flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 border-b border-[#E7E0D5]"
      >
        {USER_DETAIL_TABS.map((tab, idx) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              id={`tab-${tab.key}`}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={(e) => {
                onSelectTab(tab.key);
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`relative shrink-0 px-4 py-2 rounded-full text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F] ${
                isSelected
                  ? 'bg-[#FFD64A] text-[#14110F] border border-[#F0C52F] after:content-[""] after:absolute after:inset-x-4 after:-bottom-2 after:border-b-[3px] after:border-[#14110F]'
                  : 'bg-transparent text-[#6F675E] border border-transparent hover:bg-[#F2ECE1] hover:text-[#14110F]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content Panel */}
      <div
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        tabIndex={0}
        className="focus:outline-none"
      >
        {tabError && <AdminErrorBanner error={tabError} onRetry={onRetryTab} />}

        {tabLoading && (
          <AdminCard padding="md">
            <div className="py-12 text-center text-xs font-semibold text-[#6F675E]">
              <div className="w-6 h-6 rounded-full border-2 border-[#FFD64A] border-t-transparent animate-spin motion-reduce:animate-none mx-auto mb-2" />
              Loading {activeTab} workspace...
            </div>
          </AdminCard>
        )}

        {/* ADM-06: PROFILE */}
        {!tabLoading && activeTab === 'profile' && props.profileTab && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <AdminCard padding="md" className="lg:col-span-2">
              <AdminCardHeader
                title="Profile & Contact Details"
                subtitle="Unmasked administrative dossier, taxonomy categorization, and commercial details"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs mt-2">
                <MetadataBox label="Full Name" value={props.profileTab.fullName} />
                <MetadataBox label="Username" value={props.profileTab.handle} mono />
                <MetadataBox
                  label="Email Address"
                  value={
                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      <span>{props.profileTab.email}</span>
                      {props.profileTab.emailVerified && (
                        <AdminBadge variant="success" size="sm">
                          Verified
                        </AdminBadge>
                      )}
                    </span>
                  }
                />
                <MetadataBox
                  label="Phone Number"
                  value={
                    props.profileTab.phone ? (
                      <span className="inline-flex items-center gap-1.5 flex-wrap">
                        <span>{props.profileTab.phone}</span>
                        {props.profileTab.phoneVerified && (
                          <AdminBadge variant="success" size="sm">
                            Verified
                          </AdminBadge>
                        )}
                      </span>
                    ) : (
                      'Not provided'
                    )
                  }
                />
                <MetadataBox label="Location" value={props.profileTab.location || 'Not set'} />
                <MetadataBox
                  label="Languages Spoken"
                  value={
                    props.profileTab.languages.length > 0
                      ? props.profileTab.languages.join(', ')
                      : 'English'
                  }
                />
                <MetadataBox
                  label="Primary Category"
                  value={props.profileTab.primaryCategory || 'Unassigned'}
                />
                <MetadataBox
                  label="Subcategories"
                  value={
                    props.profileTab.subcategories.length > 0
                      ? props.profileTab.subcategories.join(', ')
                      : '—'
                  }
                />
                <MetadataBox
                  label="Commercial Pricing"
                  value={props.profileTab.commercialPricing || 'Not configured'}
                />
                <MetadataBox
                  label="Profile Completeness"
                  value={
                    <AdminBadge
                      variant={props.profileTab.profileCompleteness >= 80 ? 'success' : 'warning'}
                      size="sm"
                    >
                      {props.profileTab.profileCompleteness}% Complete
                    </AdminBadge>
                  }
                />
                <MetadataBox
                  label="Registration Timestamp"
                  value={new Date(props.profileTab.registeredAt).toUTCString()}
                />
                <MetadataBox label="Auth Method" value={props.profileTab.authMethod} />
              </div>

              <div className="mt-6 pt-5 border-t border-[#EFE9DF]">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-2">
                  Public Bio
                </h4>
                <div className="p-4 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5] text-xs text-[#6F675E] leading-relaxed">
                  {props.profileTab.bio || 'No public biography provided yet.'}
                </div>
              </div>

              <div className="mt-5 pt-5 border-t border-[#EFE9DF]">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-2">
                  Skill Tags
                </h4>
                {props.profileTab.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {props.profileTab.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-3 py-1 rounded-full text-xs font-semibold bg-[#F2ECE1] border border-[#E7E0D5] text-[#6F675E]"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#A39A8F]">No skill tags listed.</p>
                )}
              </div>
            </AdminCard>

            <div className="space-y-6">
              {/* Internal Admin Tags */}
              <AdminCard padding="md">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-base font-extrabold text-[#14110F]">Internal Admin Tags</h3>
                    <p className="text-xs text-[#6F675E]">Private labels not visible to end-user</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {props.profileTab.adminTags.length > 0 ? (
                    props.profileTab.adminTags.map((t) => (
                      <AdminBadge
                        key={t.tag}
                        size="sm"
                        variant={
                          t.color === 'green'
                            ? 'success'
                            : t.color === 'blue'
                              ? 'info'
                              : t.color === 'danger'
                                ? 'danger'
                                : 'brand'
                        }
                      >
                        {t.tag}
                      </AdminBadge>
                    ))
                  ) : (
                    <span className="text-xs text-[#A39A8F]">No internal tags assigned.</span>
                  )}
                </div>
                <PermissionGate permission="users.update">
                  <AdminButton
                    variant="outline"
                    size="sm"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={props.onOpenAddTag}
                  >
                    + Add Admin Tag
                  </AdminButton>
                </PermissionGate>
              </AdminCard>

              {/* Append-Only Admin Audit Notes */}
              <AdminCard padding="md">
                <h3 className="text-base font-extrabold text-[#14110F]">Admin Audit Notes</h3>
                <p className="text-xs text-[#6F675E] mb-3">Append-only internal notes ledger</p>

                <div className="space-y-2.5 max-h-60 overflow-y-auto custom-scrollbar mb-3">
                  {props.profileTab.adminNotes.length > 0 ? (
                    props.profileTab.adminNotes.map((n) => (
                      <div
                        key={n.id}
                        className="p-3 rounded-xl bg-[#FAF6EF] border border-[#E7E0D5] text-xs"
                      >
                        <div className="font-bold text-[#14110F]">
                          {n.authorName}{' '}
                          <span className="font-normal text-[#6F675E]">({n.authorRole})</span>
                        </div>
                        <p className="text-[#6F675E] my-1 leading-relaxed">{n.note}</p>
                        <div className="text-[10px] text-[#A39A8F]">
                          {new Date(n.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-[#A39A8F]">No audit notes recorded yet.</p>
                  )}
                </div>

                <PermissionGate permission="users.update">
                  <div className="space-y-2">
                    <textarea
                      aria-label="Add append-only admin note"
                      rows={2}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Add append-only note..."
                      className="w-full rounded-xl bg-white border border-[#E7E0D5] p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                    />
                    <AdminButton
                      variant="dark"
                      size="sm"
                      loading={noteBusy}
                      disabled={noteInput.trim().length < 3}
                      onClick={handleSaveNote}
                    >
                      Save Note
                    </AdminButton>
                  </div>
                </PermissionGate>
              </AdminCard>
            </div>
          </div>
        )}

        {/* ADM-07: ROLES */}
        {!tabLoading && activeTab === 'roles' && props.rolesTab && (
          <AdminCard padding="md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-extrabold text-[#14110F]">
                  Multi-Role Management (ADM-07)
                </h3>
                <p className="text-xs text-[#6F675E]">
                  Talent accounts can switch seamlessly between Creator, Production Pro, and
                  Podcaster roles
                </p>
              </div>
              {props.rolesTab.availableRolesToAdd.length > 0 && (
                <PermissionGate permission="users.update">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Select role to assign"
                      value={roleToAdd || props.rolesTab.availableRolesToAdd[0]}
                      onChange={(e) => setRoleToAdd(e.target.value)}
                      className="h-9 px-3 rounded-full border border-[#E7E0D5] bg-white text-xs font-semibold text-[#14110F]"
                    >
                      {props.rolesTab.availableRolesToAdd.map((r) => (
                        <option key={r} value={r}>
                          {formatRoleLabel(r)}
                        </option>
                      ))}
                    </select>
                    <AdminButton
                      variant="dark"
                      size="sm"
                      loading={roleBusy}
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={handleRoleAddSubmit}
                    >
                      + Add Role
                    </AdminButton>
                  </div>
                </PermissionGate>
              )}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                    <th scope="col" className="py-3 px-4 font-bold">
                      Role
                    </th>
                    <th scope="col" className="py-3 px-4 font-bold">
                      Status
                    </th>
                    <th scope="col" className="py-3 px-4 font-bold">
                      Activation Date
                    </th>
                    <th scope="col" className="py-3 px-4 font-bold">
                      Method
                    </th>
                    <th scope="col" className="py-3 px-4 font-bold text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE9DF]">
                  {props.rolesTab.roles.map((r) => (
                    <tr key={r.role}>
                      <td className="py-3 px-4 font-bold text-[#14110F]">
                        <AdminBadge variant={getRoleBadgeVariant(r.role)} size="sm">
                          {r.label}
                        </AdminBadge>
                      </td>
                      <td className="py-3 px-4">
                        <AdminBadge variant={r.isPrimary ? 'success' : 'info'} size="sm" dot>
                          {r.isPrimary ? 'Primary Active' : 'Secondary'}
                        </AdminBadge>
                      </td>
                      <td className="py-3 px-4 text-[#6F675E]">{formatDateShort(r.activatedAt)}</td>
                      <td className="py-3 px-4 text-[#6F675E]">{r.method}</td>
                      <td className="py-3 px-4 text-right">
                        {r.canRemove ? (
                          <PermissionGate permission="users.update">
                            <AdminButton
                              variant="ghost"
                              size="sm"
                              className="text-[#D8483C]"
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                              onClick={() => props.onRemoveRole(r.role)}
                            >
                              Remove
                            </AdminButton>
                          </PermissionGate>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#A39A8F]">
                            {r.role === 'ADMIN' ? 'Protected Staff Role' : 'Primary Role'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 p-4 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5] flex items-start gap-2.5 text-xs text-[#6F675E]">
              <Info className="w-4 h-4 text-[#14110F] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#14110F]">Business Rule:</strong>{' '}
                {props.rolesTab.businessRuleNote}
              </div>
            </div>
          </AdminCard>
        )}

        {/* ADM-08: SOCIAL ACCOUNTS */}
        {!tabLoading && activeTab === 'social' && props.socialTab && (
          <AdminCard padding="md">
            <AdminCardHeader
              title="Connected Social Platforms (ADM-08)"
              subtitle="Verified reach, follower stats, and connected proof evidence"
            />
            {props.socialTab.accounts.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">
                No connected social platforms recorded for this user.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                      <th scope="col" className="py-3 px-4 font-bold">
                        Platform
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Username / URL
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Followers
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Method
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Last Verified
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DF]">
                    {props.socialTab.accounts.map((acc) => {
                      const verBadge = getVerificationBadge(acc.verificationStatus);
                      return (
                        <tr key={acc.id}>
                          <td className="py-3 px-4 font-bold text-[#14110F]">{acc.platform}</td>
                          <td className="py-3 px-4 font-mono-code text-[#2B73C2]">
                            {acc.handleOrUrl}
                          </td>
                          <td className="py-3 px-4 font-semibold tabular-nums">
                            {acc.followersCount !== null
                              ? acc.followersCount.toLocaleString('en-IN')
                              : '—'}
                          </td>
                          <td className="py-3 px-4 text-[#6F675E]">{acc.method}</td>
                          <td className="py-3 px-4">
                            <AdminBadge variant={verBadge.variant} size="sm" dot>
                              {verBadge.label}
                            </AdminBadge>
                          </td>
                          <td className="py-3 px-4 text-[#6F675E]">
                            {formatDateShort(acc.lastVerifiedAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <AdminButton
                              variant="outline"
                              size="sm"
                              onClick={() => setInspectedSocial(acc)}
                            >
                              {acc.method.toLowerCase().includes('bio')
                                ? 'View Proof'
                                : 'Inspect Data'}
                            </AdminButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        )}

        {/* ADM-09: PORTFOLIO */}
        {!tabLoading && activeTab === 'portfolio' && props.portfolioTab && (
          <AdminCard padding="md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base font-extrabold text-[#14110F]">
                  Portfolio Items (ADM-09)
                </h3>
                <p className="text-xs text-[#6F675E]">
                  S3 presigned showcases (`TTL = 900s`), PDF decks, videos, and external links
                </p>
              </div>
              <AdminBadge
                variant={props.portfolioTab.membershipPlan === 'FREE' ? 'neutral' : 'brand'}
              >
                {props.portfolioTab.membershipPlan === 'FREE'
                  ? 'Free Plan'
                  : 'Premium Plan: Unlimited Items Allowed'}
              </AdminBadge>
            </div>

            {props.portfolioTab.items.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">
                No portfolio items published by this user yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {props.portfolioTab.items.map((item) => {
                  const isHidden = item.visibility !== 'PUBLIC';
                  const previewSrc = item.thumbnailUrl || item.presignedUrl;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E7E0D5] bg-white p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="h-32 rounded-xl bg-[#FAF6EF] border border-[#EFE9DF] flex items-center justify-center overflow-hidden mb-3">
                          {item.mediaType === 'IMAGE' && previewSrc ? (
                            <img
                              src={previewSrc}
                              alt={item.title}
                              className="w-full h-full object-cover"
                            />
                          ) : item.mediaType === 'VIDEO' ? (
                            <Film className="w-8 h-8 text-[#A39A8F]" aria-hidden="true" />
                          ) : item.mediaType === 'LINK' ? (
                            <ExternalLink className="w-8 h-8 text-[#A39A8F]" aria-hidden="true" />
                          ) : item.mediaType === 'DOCUMENT' ? (
                            <FileText className="w-8 h-8 text-[#A39A8F]" aria-hidden="true" />
                          ) : (
                            <ImageIcon className="w-8 h-8 text-[#A39A8F]" aria-hidden="true" />
                          )}
                        </div>
                        <div className="font-bold text-sm text-[#14110F] truncate">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-[#6F675E] mt-1 line-clamp-2">
                          {item.description || item.externalUrl || item.mimeType || item.mediaType}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#EFE9DF]">
                        <AdminBadge variant={isHidden ? 'warning' : 'success'} size="sm">
                          {isHidden ? 'Hidden' : 'Public'}
                        </AdminBadge>
                        <div className="flex items-center gap-1.5">
                          {(item.presignedUrl || item.externalUrl) && (
                            <a
                              href={(item.presignedUrl || item.externalUrl)!}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-[#2B73C2] hover:underline px-2 py-1"
                            >
                              Open
                            </a>
                          )}
                          <PermissionGate permission="users.update">
                            <AdminButton
                              variant="ghost"
                              size="sm"
                              className={isHidden ? 'text-[#2E9E6B]' : 'text-[#D8483C]'}
                              icon={
                                isHidden ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )
                              }
                              onClick={() => props.onTogglePortfolioVisibility(item.id, !isHidden)}
                            >
                              {isHidden ? 'Restore' : 'Hide'}
                            </AdminButton>
                          </PermissionGate>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </AdminCard>
        )}

        {/* ADM-10: ASSIGNMENTS */}
        {!tabLoading && activeTab === 'assignments' && props.assignmentsTab && (
          <AdminCard padding="md">
            <AdminCardHeader
              title="Assignments & Collaboration Applications (ADM-10)"
              subtitle="Marketplace applications submitted and brand briefs posted"
            />
            {props.assignmentsTab.items.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">
                No assignment activity found for this user.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                      <th scope="col" className="py-3 px-4 font-bold">
                        Type
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Assignment Title
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Counterparty
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Budget
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Date
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DF]">
                    {props.assignmentsTab.items.map((row) => (
                      <tr key={row.id}>
                        <td className="py-3 px-4">
                          <AdminBadge
                            variant={row.kind === 'APPLICATION' ? 'info' : 'outline'}
                            size="sm"
                          >
                            {row.kind === 'APPLICATION' ? 'Application' : 'Posted'}
                          </AdminBadge>
                        </td>
                        <td className="py-3 px-4 font-bold text-[#14110F]">{row.title}</td>
                        <td className="py-3 px-4 text-[#6F675E]">{row.counterparty}</td>
                        <td className="py-3 px-4 font-semibold tabular-nums">
                          ₹{row.budgetMinor.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 text-[#6F675E]">{formatDateShort(row.date)}</td>
                        <td className="py-3 px-4">
                          <AdminBadge
                            variant={
                              row.status === 'ACCEPTED' || row.status === 'COMPLETED'
                                ? 'success'
                                : row.status === 'REJECTED'
                                  ? 'danger'
                                  : 'info'
                            }
                            size="sm"
                            dot
                          >
                            {row.status}
                          </AdminBadge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Link
                            href="/admin/assignments"
                            className="inline-flex items-center px-3 py-1 rounded-full border border-[#E7E0D5] text-xs font-semibold hover:bg-[#F2ECE1]"
                          >
                            View Brief
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        )}

        {/* ADM-11: REVIEWS */}
        {!tabLoading && activeTab === 'reviews' && props.reviewsTab && (
          <AdminCard padding="md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base font-extrabold text-[#14110F]">
                  Reviews Received (ADM-11)
                </h3>
                <p className="text-xs text-[#6F675E]">
                  Verified client and collaborator ratings with moderation visibility toggle
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-base font-extrabold text-[#14110F]">
                <Star className="w-4 h-4 fill-[#FFD64A] text-[#C98A16]" />
                <span>
                  {props.reviewsTab.averageRating} ({props.reviewsTab.totalReviews} Reviews)
                </span>
              </div>
            </div>

            {props.reviewsTab.items.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">No reviews received yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                      <th scope="col" className="py-3 px-4 font-bold">
                        Reviewer
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Rating
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Review Content
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Assignment
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Date
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DF]">
                    {props.reviewsTab.items.map((rev) => {
                      const isHidden = rev.status === 'HIDDEN' || rev.status === 'REMOVED';
                      return (
                        <tr key={rev.id}>
                          <td className="py-3 px-4">
                            <span className="font-bold text-[#14110F] mr-1.5">
                              {rev.reviewerName}
                            </span>
                            <AdminBadge variant={getRoleBadgeVariant(rev.reviewerRole)} size="sm">
                              {formatRoleLabel(rev.reviewerRole)}
                            </AdminBadge>
                          </td>
                          <td className="py-3 px-4 font-bold text-[#C98A16] whitespace-nowrap">
                            ★ {rev.rating}.0
                          </td>
                          <td className="py-3 px-4 text-[#6F675E] max-w-md">{rev.feedback}</td>
                          <td className="py-3 px-4 text-[#6F675E]">{rev.assignmentTitle}</td>
                          <td className="py-3 px-4 text-[#6F675E]">
                            {formatDateShort(rev.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <AdminBadge variant={isHidden ? 'warning' : 'success'} size="sm" dot>
                              {isHidden ? 'Hidden' : 'Visible'}
                            </AdminBadge>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <PermissionGate permission="reviews.moderate">
                              <AdminButton
                                variant="ghost"
                                size="sm"
                                className={isHidden ? 'text-[#2E9E6B]' : 'text-[#D8483C]'}
                                onClick={() => props.onToggleReviewVisibility(rev.id, !isHidden)}
                              >
                                {isHidden ? 'Restore' : 'Hide'}
                              </AdminButton>
                            </PermissionGate>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        )}

        {/* ADM-12: SUBSCRIPTIONS & PAYMENTS */}
        {!tabLoading && activeTab === 'payments' && props.paymentsTab && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#6F675E]">
                Manage active plan grants or temporary VIP feature overrides in the monetization
                console:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/admin/subscriptions?tab=subscribers"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E0D5] bg-white hover:bg-[#FAF6EF] px-3.5 py-1.5 text-xs font-bold text-[#14110F] transition-colors"
                >
                  View Subscription
                </Link>
                <Link
                  href={`/admin/subscriptions?tab=matrix&userId=${encodeURIComponent(props.userId)}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] px-3.5 py-1.5 text-xs font-bold text-[#14110F] transition-colors"
                >
                  + Grant Feature Override
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#E7E0D5] bg-white p-5">
                <div className="text-2xl font-extrabold text-[#14110F]">
                  {props.paymentsTab.currentPlan === 'BRAND_PREMIUM'
                    ? 'Brand Premium'
                    : props.paymentsTab.currentPlan === 'PREMIUM'
                      ? 'Creator Premium'
                      : 'Free Plan'}
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#6F675E] mt-1">
                  Current Plan
                </div>
              </div>
              <div className="rounded-2xl border border-[#E7E0D5] bg-white p-5">
                <div className="text-2xl font-extrabold text-[#2E9E6B]">
                  {props.paymentsTab.planStatus}
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#6F675E] mt-1">
                  {props.paymentsTab.nextRenewalAt
                    ? `Next Renewal: ${formatDateShort(props.paymentsTab.nextRenewalAt)}`
                    : 'Billing Standing'}
                </div>
              </div>
              <div className="rounded-2xl border border-[#E7E0D5] bg-white p-5">
                <div className="text-2xl font-extrabold text-[#14110F] tabular-nums">
                  {formatInrMinor(props.paymentsTab.lifetimeValueMinor)}
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#6F675E] mt-1">
                  Lifetime Platform Value
                </div>
              </div>
            </div>

            <AdminCard padding="md">
              <AdminCardHeader
                title="Razorpay & Gateway Transactions (ADM-12)"
                subtitle="Processed payment orders, gateway references, and transaction receipts"
              />
              {props.paymentsTab.transactions.length === 0 ? (
                <p className="text-xs text-[#6F675E] py-6">
                  No payment transactions recorded for this user.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                        <th scope="col" className="py-3 px-4 font-bold">
                          Transaction ID
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Description
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Amount
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Method
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Razorpay / Gateway ID
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Status
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold">
                          Date
                        </th>
                        <th scope="col" className="py-3 px-4 font-bold text-right">
                          Receipt
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9DF]">
                      {props.paymentsTab.transactions.map((txn) => (
                        <tr key={txn.id}>
                          <td className="py-3 px-4 font-mono-code">{txn.id.slice(0, 8)}...</td>
                          <td className="py-3 px-4 font-semibold text-[#14110F]">
                            {txn.description}
                          </td>
                          <td className="py-3 px-4 font-bold tabular-nums">
                            {formatInrMinor(txn.amountMinor)}
                          </td>
                          <td className="py-3 px-4 text-[#6F675E]">{txn.method}</td>
                          <td className="py-3 px-4 font-mono-code text-[#6F675E]">
                            {txn.providerPaymentId || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <AdminBadge
                              variant={txn.status === 'SUCCEEDED' ? 'success' : 'warning'}
                              size="sm"
                              dot
                            >
                              {txn.status}
                            </AdminBadge>
                          </td>
                          <td className="py-3 px-4 text-[#6F675E]">
                            {formatDateShort(txn.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <AdminButton
                              variant="outline"
                              size="sm"
                              icon={<Receipt className="w-3.5 h-3.5" />}
                              onClick={() => setInspectedReceipt(txn)}
                            >
                              Receipt
                            </AdminButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminCard>
          </div>
        )}

        {/* ADM-13: ACTIVITY LOG */}
        {!tabLoading && activeTab === 'activity' && props.activityTab && (
          <AdminCard padding="md">
            <AdminCardHeader
              title="User Lifecycle Activity Audit (ADM-13)"
              subtitle="Chronological authentication, billing, and administrative checkpoints"
            />
            {props.activityTab.items.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">No recorded activity events yet.</p>
            ) : (
              <ol className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#E7E0D5]">
                {props.activityTab.items.map((item) => (
                  <li key={item.id} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[22px] top-1 w-3 h-3 rounded-full bg-white border-2 border-[#FFD64A]"
                    />
                    <div className="text-[11px] font-semibold text-[#A39A8F]">
                      {new Date(item.createdAt).toLocaleString()}
                      {item.ipAddress ? ` · IP ${item.ipAddress}` : ''}
                    </div>
                    <div className="text-xs text-[#14110F] mt-0.5">
                      <strong>{item.action}</strong>{' '}
                      <span className="text-[#6F675E]">on {item.entity}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </AdminCard>
        )}

        {/* ADM-14: REPORTS & FLAGS */}
        {!tabLoading && activeTab === 'reports' && props.reportsTab && (
          <AdminCard padding="md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base font-extrabold text-[#14110F]">
                  Safety Reports & System Flags (ADM-14)
                </h3>
                <p className="text-xs text-[#6F675E]">
                  User-submitted complaints and automated anti-abuse triggers
                </p>
              </div>
              <AdminBadge variant={props.reportsTab.isGoodStanding ? 'success' : 'danger'} dot>
                {props.reportsTab.isGoodStanding ? (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Account In Good Standing
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {props.reportsTab.activeReportsCount}{' '}
                    Active Flag(s)
                  </span>
                )}
              </AdminBadge>
            </div>

            {props.reportsTab.items.length === 0 ? (
              <p className="text-xs text-[#6F675E] py-6">No safety reports or flags recorded.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#E7E0D5]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                      <th scope="col" className="py-3 px-4 font-bold">
                        Report ID
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Target Content
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Reporter
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Reason
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Filed Date
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4 font-bold">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DF]">
                    {props.reportsTab.items.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 font-mono-code">{r.id.slice(0, 8)}...</td>
                        <td className="py-3 px-4 font-semibold text-[#14110F]">
                          {r.targetContent}
                        </td>
                        <td className="py-3 px-4 text-[#6F675E]">{r.reporterName}</td>
                        <td className="py-3 px-4 font-semibold">{r.reason}</td>
                        <td className="py-3 px-4 text-[#6F675E]">{formatDateShort(r.createdAt)}</td>
                        <td className="py-3 px-4">
                          <AdminBadge
                            variant={
                              r.status === 'PENDING' || r.status === 'INVESTIGATING'
                                ? 'danger'
                                : r.status === 'DISMISSED'
                                  ? 'neutral'
                                  : 'success'
                            }
                            size="sm"
                          >
                            {r.status}
                          </AdminBadge>
                        </td>
                        <td className="py-3 px-4 text-[#6F675E] max-w-sm">{r.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        )}
      </div>

      {/* Social Proof Inspection Modal */}
      <AdminModal
        isOpen={Boolean(inspectedSocial)}
        onClose={() => setInspectedSocial(null)}
        title={inspectedSocial ? `${inspectedSocial.platform} Verification Payload` : ''}
        subtitle={inspectedSocial?.handleOrUrl}
      >
        <pre className="p-4 rounded-2xl bg-[#161311] text-[#B6E09B] font-mono-code text-xs overflow-x-auto leading-relaxed">
          {JSON.stringify(inspectedSocial?.rawProof ?? inspectedSocial ?? {}, null, 2)}
        </pre>
      </AdminModal>

      {/* Transaction Receipt Modal */}
      <AdminModal
        isOpen={Boolean(inspectedReceipt)}
        onClose={() => setInspectedReceipt(null)}
        title="Payment Receipt Summary"
        subtitle={
          inspectedReceipt
            ? `Gateway Ref: ${inspectedReceipt.providerPaymentId || inspectedReceipt.id}`
            : undefined
        }
      >
        {inspectedReceipt && (
          <div className="space-y-3 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5] space-y-2">
              <div className="flex justify-between">
                <span className="text-[#6F675E]">Description</span>
                <span className="font-bold text-[#14110F]">{inspectedReceipt.description}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6F675E]">Amount</span>
                <span className="font-bold text-[#14110F]">
                  {formatInrMinor(inspectedReceipt.amountMinor)} {inspectedReceipt.currency}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6F675E]">Gateway Method</span>
                <span className="font-bold text-[#14110F]">{inspectedReceipt.method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6F675E]">Status</span>
                <AdminBadge
                  variant={inspectedReceipt.status === 'SUCCEEDED' ? 'success' : 'warning'}
                  size="sm"
                >
                  {inspectedReceipt.status}
                </AdminBadge>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6F675E]">Timestamp</span>
                <span className="font-mono-code text-[#14110F]">
                  {new Date(inspectedReceipt.createdAt).toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  );
}

function MetadataBox({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="p-3.5 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5]">
      <span className="text-[10px] font-extrabold text-[#A39A8F] uppercase tracking-wider block mb-1">
        {label}
      </span>
      <div
        className={`text-xs sm:text-sm font-bold text-[#14110F] ${mono ? 'font-mono-code' : ''}`}
      >
        {value}
      </div>
    </div>
  );
}
