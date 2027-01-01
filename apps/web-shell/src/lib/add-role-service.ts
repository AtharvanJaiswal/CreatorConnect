import type { SyncUserResponse, UserResponse } from '@creatorconnect/contracts';
import { apiClient } from './api-client';
import type { RoleDetailConfig } from './profile-config';

export interface AddRoleResult {
  syncedUser: UserResponse;
  redirectTo: string | null;
  notice: string | null;
}

/**
 * Calls POST /api/v1/auth/sync with { preferredRole }, refreshes auth state,
 * and computes the destination route when the role is present on the account.
 */
export async function submitAddRoleSync(params: {
  config: RoleDetailConfig;
  accessToken: string;
  refreshUser: (prefetchedUser?: UserResponse | null) => Promise<void>;
}): Promise<AddRoleResult> {
  const { config, accessToken, refreshUser } = params;

  const syncRes = await apiClient.post<SyncUserResponse>(
    '/api/v1/auth/sync',
    { preferredRole: config.role },
    { token: accessToken },
  );

  apiClient.clearMeCache();
  await refreshUser(syncRes.user);

  if (syncRes.user.roles.includes(config.role)) {
    return {
      syncedUser: syncRes.user,
      redirectTo: config.role === 'BRAND' ? '/profile/company-details' : config.href,
      notice: null,
    };
  }

  return {
    syncedUser: syncRes.user,
    redirectTo: null,
    notice: `Account synced. ${config.title} could not be appended automatically to an existing identity with primary roles (${syncRes.user.roles.join(', ')}).`,
  };
}
