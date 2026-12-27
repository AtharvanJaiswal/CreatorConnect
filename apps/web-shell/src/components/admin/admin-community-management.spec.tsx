import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import { communityService } from '../../lib/community-service';
import { NAV_SECTIONS } from './AdminSidebar';
import AdminCommunitiesPage from '../../app/admin/community/page';
import AdminCommunityDetailPage from '../../app/admin/community/[id]/page';
import { CommunityFormModal } from './community/CommunityFormModal';

const mockUseAuth = vi.fn();
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/admin/community',
  useParams: () => ({ id: '0192a0e2-1234-7000-8000-000000000001' }),
}));

describe('Admin Dynamic Communities Governance', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      accessToken: 'admin-jwt-token',
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000001',
        email: 'ops@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['PLATFORM_ADMIN'],
        adminPermissions: ['users.read', 'settings.read', 'settings.manage', 'users.update'],
      },
    });
  });

  it('places Communities nav link right above Community Queue with matching read permissions', () => {
    const trustSection = NAV_SECTIONS.find((s) => s.title === 'Trust & Safety');
    expect(trustSection).toBeDefined();
    const names = trustSection?.items.map((i) => i.name) ?? [];
    const commIdx = names.indexOf('Communities');
    const queueIdx = names.indexOf('Community Queue');
    expect(commIdx).toBeGreaterThan(-1);
    expect(queueIdx).toBe(commIdx + 1);

    const commItem = trustSection?.items[commIdx];
    expect(commItem?.href).toBe('/admin/community');
    expect(commItem?.permissions).toEqual(
      expect.arrayContaining([
        'users.read',
        'settings.read',
        'reports.review',
        'reports.resolve',
        'reviews.moderate',
        'projects.moderate',
      ]),
    );
  });

  it('calls exact backend endpoints in communityService admin methods', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ items: [], nextCursor: null, hasMore: false, total: 0 });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ id: 'c1' });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({ id: 'c1' });

    await communityService.adminListCommunities(
      { status: 'DRAFT', visibility: 'PRIVATE', city: 'Noida', includeTotal: true },
      'tok',
    );
    expect(getSpy).toHaveBeenCalledWith('/api/v1/admin/communities', {
      token: 'tok',
      params: { status: 'DRAFT', visibility: 'PRIVATE', city: 'Noida', includeTotal: true },
    });

    await communityService.adminCreateCommunity(
      {
        name: 'Greater Noida Crew',
        description: 'Film and video creators across Greater Noida.',
        city: 'Noida',
        joinPolicy: 'APPROVAL_REQUIRED',
        status: 'DRAFT',
      },
      'tok',
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/admin/communities',
      expect.objectContaining({
        name: 'Greater Noida Crew',
        joinPolicy: 'APPROVAL_REQUIRED',
        status: 'DRAFT',
      }),
      { token: 'tok' },
    );

    await communityService.adminUpdateCommunity(
      'c1',
      { joinPolicy: 'OPEN', status: 'ACTIVE' },
      'tok',
    );
    expect(patchSpy).toHaveBeenCalledWith(
      '/api/v1/admin/communities/c1',
      { joinPolicy: 'OPEN', status: 'ACTIVE' },
      { token: 'tok' },
    );

    await communityService.adminDecideMembership(
      'c1',
      'u1',
      { action: 'SET_ROLE', role: 'MODERATOR', reason: 'Appointed hub moderator' },
      'tok',
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/admin/communities/c1/memberships/u1/decision',
      { action: 'SET_ROLE', role: 'MODERATOR', reason: 'Appointed hub moderator' },
      { token: 'tok' },
    );

    await communityService.adminPinPost('c1', 'p1', true, 'Pin official notice', 'tok');
    expect(patchSpy).toHaveBeenCalledWith(
      '/api/v1/admin/communities/c1/posts/p1/pin',
      { isPinned: true, reason: 'Pin official notice' },
      { token: 'tok' },
    );

    await communityService.adminCreateAnnouncement(
      'c1',
      { title: 'Official Notice', body: 'Community rules updated for Q4.' },
      'tok',
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/communities/c1/posts',
      {
        title: 'Official Notice',
        body: 'Community rules updated for Q4.',
        type: 'ANNOUNCEMENT',
      },
      { token: 'tok' },
    );

    await communityService.adminCancelEvent('ev1', 'Venue rescheduled', 'tok');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/community/events/ev1/cancel',
      { reason: 'Venue rescheduled' },
      { token: 'tok' },
    );

    await communityService.joinCommunity('pan-india', 'Looking to collaborate', 'tok');
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/communities/pan-india/join',
      { note: 'Looking to collaborate' },
      { token: 'tok' },
    );

    await communityService.decideCommunityMembership(
      'pan-india',
      'u-req',
      { action: 'APPROVE' },
      'tok',
    );
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/communities/pan-india/memberships/u-req/decision',
      { action: 'APPROVE' },
      { token: 'tok' },
    );
  });

  it('renders KPIs, filter controls, and RBAC-gated Create Community button on /admin/community', () => {
    const html = renderToStaticMarkup(<AdminCommunitiesPage />);
    expect(html).toContain('Dynamic');
    expect(html).toContain('Communities');
    expect(html).toContain('Total Communities');
    expect(html).toContain('Create Community');
    expect(html).toContain('Reports Queue');

    // Read-only analytics/users viewer must NOT see Create Community button
    mockUseAuth.mockReturnValue({
      accessToken: 'viewer-tok',
      user: {
        id: 'u-read',
        email: 'reader@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['USER_ADMIN'],
        adminPermissions: ['users.read'],
      },
    });
    const readOnlyHtml = renderToStaticMarkup(<AdminCommunitiesPage />);
    expect(readOnlyHtml).toContain('Total Communities');
    expect(readOnlyHtml).not.toContain('Create Community');

    // Unprivileged staff without any community read permission sees PermissionGate lock
    mockUseAuth.mockReturnValue({
      accessToken: 'support-tok',
      user: {
        id: 'u-support',
        email: 'support@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPPORT_ADMIN'],
        adminPermissions: ['support.manage'],
      },
    });
    const lockedHtml = renderToStaticMarkup(<AdminCommunitiesPage />);
    expect(lockedHtml).toContain('Restricted action: Requires');
    expect(lockedHtml).not.toContain('Total Communities');
  });

  it('renders CommunityFormModal fields and locks /admin/community/[id] cleanly when unprivileged', () => {
    const modalHtml = renderToStaticMarkup(
      <CommunityFormModal
        isOpen={true}
        mode="create"
        accessToken="admin-tok"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(modalHtml).toContain('Create Managed Community');
    expect(modalHtml).toContain('Use PAN India Preset');
    expect(modalHtml).toContain('APPROVAL_REQUIRED');
    expect(modalHtml).toContain('isDiscoverable');

    mockUseAuth.mockReturnValue({
      accessToken: 'support-tok',
      user: {
        id: 'u-support',
        email: 'support@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPPORT_ADMIN'],
        adminPermissions: ['support.manage'],
      },
    });
    const detailLockedHtml = renderToStaticMarkup(<AdminCommunityDetailPage />);
    expect(detailLockedHtml).toContain('Restricted action: Requires');
  });
});
