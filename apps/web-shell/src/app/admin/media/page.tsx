'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { AdminCard, AdminCardHeader } from '../../../components/admin/ui/AdminCard';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminInput } from '../../../components/admin/ui/AdminInput';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { ProfileAvatarUploader } from '../../../components/media/ProfileAvatarUploader';
import { PortfolioMediaUploader } from '../../../components/media/PortfolioMediaUploader';
import { useAuth } from '../../../providers/auth-provider';
import { apiClient } from '../../../lib/api-client';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../lib/admin-permissions';
import { resolveAuthToken } from '../../../lib/media-upload';

export default function AdminMediaStudioPage() {
  const { user, refreshUser } = useAuth();
  const token = resolveAuthToken(null);
  const canUpdateUsers = hasAnyAdminPermission(user as AdminUserLike | null | undefined, [
    'users.update',
  ]);

  const [portfolioItems, setPortfolioItems] = useState<PortfolioItemResponse[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPortfolio = useCallback(
    async (silent = false) => {
      if (!user?.id || !canUpdateUsers) {
        setIsLoading(false);
        return;
      }
      if (!silent) setIsLoading(true);
      setError(null);
      try {
        const items = await apiClient.get<PortfolioItemResponse[]>(
          `/api/v1/portfolio/users/${user.id}`,
        );
        const serverItems = Array.isArray(items) ? items : [];
        setPortfolioItems((prev) => {
          // Keep client-held PRIVATE drafts when the public portfolio listing filters them out.
          const serverIds = new Set(serverItems.map((it) => it.id));
          const retainedPrivate = prev.filter(
            (it) => it.visibility === 'PRIVATE' && !serverIds.has(it.id),
          );
          return [...retainedPrivate, ...serverItems];
        });
      } catch (err: any) {
        setError(err?.detail || err?.message || 'Unable to load portfolio items.');
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [user?.id, canUpdateUsers],
  );

  useEffect(() => {
    void loadPortfolio(false);
  }, [loadPortfolio]);

  const handleCreatePortfolioItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    setIsCreating(true);
    setError(null);
    try {
      const created = await apiClient.post<PortfolioItemResponse>('/api/v1/portfolio/items', {
        title,
        visibility: 'PRIVATE',
      });
      setPortfolioItems((prev) => [created, ...prev]);
      setNewTitle('');
    } catch (err: any) {
      setError(err?.detail || err?.message || 'Unable to create portfolio item.');
    } finally {
      setIsCreating(false);
    }
  };

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'Staff';

  return (
    <PermissionGate permission="users.update" showLockedPlaceholder lockedRole="alert">
      <div className="space-y-6 font-sans-body">
        <div>
          <h1 className="text-2xl font-extrabold text-[#14110F] tracking-tight">
            Staff Media &amp; S3 Upload Sandbox
          </h1>
          <p className="text-xs text-[#6F675E] mt-1">
            Manage your staff profile avatar and test direct S3 presigned media scanning (ClamAV,
            magic-byte inspection, EXIF stripping). Platform-wide user media moderation is handled
            inside{' '}
            <Link href="/admin/moderation" className="font-bold text-[#14110F] underline">
              Moderation &amp; Reports
            </Link>
            ,{' '}
            <Link href="/admin/community/queue" className="font-bold text-[#14110F] underline">
              Community Queue
            </Link>
            , and{' '}
            <Link href="/admin/users" className="font-bold text-[#14110F] underline">
              Users Dossier
            </Link>
            .
          </p>
        </div>

        <AdminCard padding="md">
          <AdminCardHeader
            title="Staff Profile Picture"
            subtitle="Stored securely in private S3 under profiles/{internalUserId}/avatar/{assetId}/original"
          />
          <ProfileAvatarUploader
            initialAvatarUrl={user?.avatarUrl ?? null}
            displayName={displayName}
            token={token}
            onAvatarUpdated={() => {
              void refreshUser();
            }}
          />
        </AdminCard>

        {(user?.roles.includes('CREATOR') || user?.roles.includes('PROFESSIONAL')) && (
          <AdminCard padding="md">
            <AdminCardHeader
              title="Portfolio Image Showcase"
              subtitle="Create a portfolio entry, attach scanned S3 images, reorder items, and publish when READY"
            />

            <form
              onSubmit={handleCreatePortfolioItem}
              className="flex flex-col sm:flex-row gap-3 mb-5"
            >
              <div className="flex-1">
                <AdminInput
                  label="New Portfolio Item Title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Brand Campaign Visuals"
                />
              </div>
              <div className="sm:self-end">
                <AdminButton type="submit" variant="primary" loading={isCreating}>
                  Create Item
                </AdminButton>
              </div>
            </form>

            {error && (
              <p role="alert" className="text-xs font-semibold text-[#D8483C] mb-4">
                {error}
              </p>
            )}

            {isLoading ? (
              <p className="text-xs text-[#6F675E]">Loading portfolio items...</p>
            ) : portfolioItems.length === 0 ? (
              <p className="text-xs text-[#6F675E]">
                No portfolio items yet. Create one above to test portfolio image uploads.
              </p>
            ) : (
              <div className="space-y-4">
                {portfolioItems.map((item) => (
                  <div key={item.id} data-portfolio-title={item.title} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[#14110F]">{item.title}</h4>
                      <span className="text-[11px] font-semibold text-[#6F675E]">
                        Visibility: {item.visibility}
                      </span>
                    </div>
                    <PortfolioMediaUploader
                      portfolioItemId={item.id}
                      initialVisibility={item.visibility}
                      initialMedia={item.media}
                      token={token}
                      onVisibilityChanged={(vis) => {
                        setPortfolioItems((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, visibility: vis } : p)),
                        );
                      }}
                      onChanged={() => void loadPortfolio(true)}
                    />
                  </div>
                ))}
              </div>
            )}
          </AdminCard>
        )}
      </div>
    </PermissionGate>
  );
}
