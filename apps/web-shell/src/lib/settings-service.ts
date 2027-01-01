import type {
  CancelErasureRequest,
  ConfirmErasureRequest,
  CreateErasureRequest,
  ListBlocksResponse,
  MessagingPrivacyResponse,
  PrivacyRequestResponse,
  UpdateMessagingPrivacyInput,
  UserBlockResponse,
  UserSelfDeactivateRequest,
} from '@creatorconnect/contracts';
import { ApiError, apiClient } from './api-client';
import { sanitizeRemoteImageUrl } from './responsive-utils';

export interface InitiateErasureResponse {
  requestId: string;
  status: string;
  confirmationCode: string;
  coolingOffEndsAt: string;
}

export interface DeactivateAccountResponse {
  id: string;
  status: string;
  deactivatedAt: string | null;
}

export interface BlockedUserEntry extends UserBlockResponse {
  displayName?: string | null;
  handle?: string | null;
  avatarUrl?: string | null;
}

export function normalizeBlockedUserEntry(
  raw: UserBlockResponse & {
    displayName?: string | null;
    handle?: string | null;
    avatarUrl?: string | null;
    blockedUser?: {
      firstName?: string | null;
      lastName?: string | null;
      handle?: string | null;
      avatarUrl?: string | null;
    } | null;
  },
): BlockedUserEntry {
  const nestedName = [raw.blockedUser?.firstName, raw.blockedUser?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();

  return {
    id: raw.id,
    blockerId: raw.blockerId,
    blockedId: raw.blockedId,
    reason: raw.reason ?? null,
    createdAt: raw.createdAt,
    displayName: raw.displayName?.trim() || nestedName || null,
    handle: raw.handle || raw.blockedUser?.handle || null,
    avatarUrl: sanitizeRemoteImageUrl(raw.avatarUrl ?? raw.blockedUser?.avatarUrl ?? null),
  };
}

export const settingsService = {
  async getMessagingPrivacy(token?: string | null): Promise<MessagingPrivacyResponse> {
    return apiClient.get<MessagingPrivacyResponse>('/api/v1/users/me/messaging-privacy', {
      token,
    });
  },

  async updateMessagingPrivacy(
    input: UpdateMessagingPrivacyInput,
    token?: string | null,
  ): Promise<MessagingPrivacyResponse> {
    return apiClient.patch<MessagingPrivacyResponse>('/api/v1/users/me/messaging-privacy', input, {
      token,
    });
  },

  async listBlockedUsers(
    params: { cursor?: string; limit?: number } = {},
    token?: string | null,
  ): Promise<{ items: BlockedUserEntry[]; nextCursor: string | null; hasMore: boolean }> {
    const res = await apiClient.get<ListBlocksResponse>('/api/v1/users/me/blocks', {
      token,
      params,
    });
    return {
      items: (res.items || []).map((item) => normalizeBlockedUserEntry(item)),
      nextCursor: res.nextCursor ?? null,
      hasMore: Boolean(res.hasMore),
    };
  },

  async unblockUser(targetUserId: string, token?: string | null): Promise<void> {
    await apiClient.delete(`/api/v1/users/${encodeURIComponent(targetUserId)}/block`, {
      token,
    });
  },

  async deactivateAccount(
    reason: string | undefined,
    token?: string | null,
  ): Promise<DeactivateAccountResponse> {
    const body: UserSelfDeactivateRequest = {
      confirmation: true,
      ...(reason && reason.trim() ? { reason: reason.trim() } : {}),
    };
    return apiClient.post<DeactivateAccountResponse>('/api/v1/users/me/deactivate', body, {
      token,
    });
  },

  async getErasureStatus(token?: string | null): Promise<PrivacyRequestResponse | null> {
    try {
      return await apiClient.get<PrivacyRequestResponse>('/api/v1/privacy/erasure-request/status', {
        token,
      });
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async requestErasure(
    reason: string | undefined,
    token?: string | null,
  ): Promise<InitiateErasureResponse> {
    const body: CreateErasureRequest = {
      ...(reason && reason.trim() ? { reason: reason.trim() } : {}),
    };
    return apiClient.post<InitiateErasureResponse>('/api/v1/privacy/erasure-request', body, {
      token,
    });
  },

  async confirmErasure(
    confirmationCode: string,
    token?: string | null,
  ): Promise<PrivacyRequestResponse> {
    const body: ConfirmErasureRequest = { confirmationCode: confirmationCode.trim() };
    return apiClient.post<PrivacyRequestResponse>('/api/v1/privacy/erasure-request/confirm', body, {
      token,
    });
  },

  async cancelErasure(reason: string, token?: string | null): Promise<PrivacyRequestResponse> {
    const body: CancelErasureRequest = { reason: reason.trim() };
    return apiClient.post<PrivacyRequestResponse>('/api/v1/privacy/erasure-request/cancel', body, {
      token,
    });
  },
};
