import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserResponse } from '@creatorconnect/contracts';

const mockPush = vi.fn();
const mockRefreshUser = vi.fn(async () => {});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock('../../../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'usr-1',
      supabaseAuthId: 'sub-1',
      email: 'creator@creatorpeep.in',
      firstName: 'Aarav',
      lastName: 'Mehta',
      avatarUrl: null,
      status: 'ACTIVE',
      roles: ['CREATOR'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    } satisfies UserResponse,
    accessToken: 'tok-add-role',
    refreshUser: mockRefreshUser,
  }),
}));

import { apiClient } from '../../../../lib/api-client';
import { submitAddRoleSync } from '../../../../lib/add-role-service';
import { ROLE_DETAIL_CONFIGS } from '../../../../lib/profile-config';
import AddRolePage from './page';

describe('AddRolePage & C15 auth/sync wiring', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
    mockRefreshUser.mockReset();
  });

  it('renders Active badge for current roles and + Add Role actions for complementary roles', () => {
    const html = renderToStaticMarkup(<AddRolePage />);

    expect(html).toContain('Add Another Role');
    expect(html).toContain('Active');
    expect(html).toContain('+ Add Role');
    expect(html).toContain('Creative Professional');
    expect(html).toContain('Brand / Company');
  });

  it('submits POST /api/v1/auth/sync, refreshes user state, and returns target route on role addition', async () => {
    const syncedUser: UserResponse = {
      id: 'usr-1',
      supabaseAuthId: 'sub-1',
      email: 'creator@creatorpeep.in',
      firstName: 'Aarav',
      lastName: 'Mehta',
      avatarUrl: null,
      status: 'ACTIVE',
      roles: ['CREATOR', 'BRAND'],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      user: syncedUser,
      isNewUser: false,
    });
    const clearSpy = vi.spyOn(apiClient, 'clearMeCache');

    const brandCfg = ROLE_DETAIL_CONFIGS.find((c) => c.role === 'BRAND')!;
    const result = await submitAddRoleSync({
      config: brandCfg,
      accessToken: 'tok-add-role',
      refreshUser: mockRefreshUser,
    });

    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/auth/sync',
      { preferredRole: 'BRAND' },
      { token: 'tok-add-role' },
    );
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(mockRefreshUser).toHaveBeenCalledWith(syncedUser);
    expect(result.redirectTo).toBe('/profile/company-details');
    expect(result.notice).toBeNull();
  });
});
