import type {
  CancelCollabRequestInput,
  CollabInterestDecisionInput,
  CollabInterestListResponse,
  CollabInterestResponse,
  CollabInterestStatus,
  CollabRequestListResponse,
  CollabRequestResponse,
  CollabRequestStatus,
  CollabSelectInterestResponse,
  CollabWorkMode,
  CreateCollabInterestInput,
  CreateCollabRequestInput,
  ListCollabInterestsQuery,
  ListCollabRequestsQuery,
  ListMyCollabRequestsQuery,
  UpdateCollabRequestInput,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import { apiClient } from './api-client';

const ELIGIBLE_COLLAB_ROLES = new Set(['CREATOR', 'PROFESSIONAL', 'PODCASTER']);

export function hasEligibleCollabRole(roles?: readonly string[] | null): boolean {
  if (!roles || roles.length === 0) return false;
  return roles.some((role) => ELIGIBLE_COLLAB_ROLES.has(role));
}

export function formatCollabWorkMode(mode: CollabWorkMode): string {
  switch (mode) {
    case 'REMOTE':
      return 'Remote';
    case 'HYBRID':
      return 'Hybrid';
    case 'IN_PERSON':
      return 'In-Person';
  }
}

export function getCollabStatusBadgeClass(
  status: CollabRequestStatus | CollabInterestStatus,
): string {
  switch (status) {
    case 'PUBLISHED':
    case 'SELECTED':
      return 'bg-[#E7F6EE] text-[#2E9E6B] border-[#B6E09B]';
    case 'SHORTLISTED':
    case 'UNDER_REVIEW':
      return 'bg-[#FFF5DD] text-[#C98A16] border-[#EED096]';
    case 'PAUSED':
    case 'SUBMITTED':
      return 'bg-[#F2F8FF] text-[#1D4ED8] border-[#C9DDFB]';
    case 'CANCELLED':
    case 'DECLINED':
    case 'EXPIRED':
      return 'bg-[#FDECEB] text-[#D8483C] border-[#F2BCB8]';
    default:
      return 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5]';
  }
}

export function normalizeCollabRequestListParams(
  query: ListCollabRequestsQuery,
): Record<string, string | number | boolean | undefined> {
  return {
    ...(query.q?.trim() ? { q: query.q.trim() } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.vibe?.trim() ? { vibe: query.vibe.trim() } : {}),
    ...(query.workMode ? { workMode: query.workMode } : {}),
    ...(query.countryCode ? { countryCode: query.countryCode } : {}),
    ...(query.city?.trim() ? { city: query.city.trim() } : {}),
    ...(query.includeRemote !== undefined ? { includeRemote: query.includeRemote } : {}),
    ...(query.sort ? { sort: query.sort } : {}),
    ...(query.cursor ? { cursor: query.cursor } : {}),
    ...(query.limit !== undefined ? { limit: query.limit } : {}),
  };
}

export const collaborationsService = {
  async listRequests(
    query: ListCollabRequestsQuery = {},
    token?: string | null,
  ): Promise<CollabRequestListResponse> {
    return apiClient.get<CollabRequestListResponse>('/api/v1/creator-collaboration-requests', {
      token,
      params: normalizeCollabRequestListParams(query),
    });
  },

  async listMyRequests(
    query: ListMyCollabRequestsQuery = {},
    token?: string | null,
  ): Promise<CollabRequestListResponse> {
    return apiClient.get<CollabRequestListResponse>('/api/v1/creator-collaboration-requests/mine', {
      token,
      params: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
        ...(query.limit !== undefined ? { limit: query.limit } : {}),
      },
    });
  },

  async getRequestById(id: string, token?: string | null): Promise<CollabRequestResponse> {
    return apiClient.get<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}`,
      { token },
    );
  },

  async createRequest(
    input: CreateCollabRequestInput,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.post<CollabRequestResponse>('/api/v1/creator-collaboration-requests', input, {
      token,
      headers: {
        'Idempotency-Key': `collab_req_${generateUuidV7()}`,
      },
    });
  },

  async updateRequest(
    id: string,
    input: UpdateCollabRequestInput,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.patch<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}`,
      input,
      { token },
    );
  },

  async publishRequest(
    id: string,
    version: number,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.post<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}/publish`,
      { version },
      { token },
    );
  },

  async pauseRequest(
    id: string,
    version: number,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.post<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}/pause`,
      { version },
      { token },
    );
  },

  async closeRequest(
    id: string,
    version: number,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.post<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}/close`,
      { version },
      { token },
    );
  },

  async cancelRequest(
    id: string,
    input: CancelCollabRequestInput,
    token?: string | null,
  ): Promise<CollabRequestResponse> {
    return apiClient.post<CollabRequestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(id)}/cancel`,
      input,
      { token },
    );
  },

  async submitInterest(
    requestId: string,
    input: CreateCollabInterestInput,
    token?: string | null,
  ): Promise<CollabInterestResponse> {
    return apiClient.post<CollabInterestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(requestId)}/interests`,
      input,
      {
        token,
        headers: {
          'Idempotency-Key': `collab_int_${generateUuidV7()}`,
        },
      },
    );
  },

  async listRequestInterests(
    requestId: string,
    query: ListCollabInterestsQuery = {},
    token?: string | null,
  ): Promise<CollabInterestListResponse> {
    return apiClient.get<CollabInterestListResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(requestId)}/interests`,
      {
        token,
        params: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.roleRequirementId ? { roleRequirementId: query.roleRequirementId } : {}),
          ...(query.cursor ? { cursor: query.cursor } : {}),
          ...(query.limit !== undefined ? { limit: query.limit } : {}),
        },
      },
    );
  },

  async listMyInterests(
    query: ListCollabInterestsQuery = {},
    token?: string | null,
  ): Promise<CollabInterestListResponse> {
    return apiClient.get<CollabInterestListResponse>(
      '/api/v1/creator-collaboration-interests/mine',
      {
        token,
        params: {
          ...(query.status ? { status: query.status } : {}),
          ...(query.cursor ? { cursor: query.cursor } : {}),
          ...(query.limit !== undefined ? { limit: query.limit } : {}),
        },
      },
    );
  },

  async shortlistInterest(
    requestId: string,
    interestId: string,
    note: string | undefined,
    token?: string | null,
  ): Promise<CollabInterestResponse> {
    const body: CollabInterestDecisionInput = note?.trim() ? { note: note.trim() } : {};
    return apiClient.post<CollabInterestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(requestId)}/interests/${encodeURIComponent(interestId)}/shortlist`,
      body,
      { token },
    );
  },

  async selectInterest(
    requestId: string,
    interestId: string,
    note: string | undefined,
    token?: string | null,
  ): Promise<CollabSelectInterestResponse> {
    const body: CollabInterestDecisionInput = note?.trim() ? { note: note.trim() } : {};
    return apiClient.post<CollabSelectInterestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(requestId)}/interests/${encodeURIComponent(interestId)}/select`,
      body,
      { token },
    );
  },

  async declineInterest(
    requestId: string,
    interestId: string,
    note: string | undefined,
    token?: string | null,
  ): Promise<CollabInterestResponse> {
    const body: CollabInterestDecisionInput = note?.trim() ? { note: note.trim() } : {};
    return apiClient.post<CollabInterestResponse>(
      `/api/v1/creator-collaboration-requests/${encodeURIComponent(requestId)}/interests/${encodeURIComponent(interestId)}/decline`,
      body,
      { token },
    );
  },

  async withdrawInterest(
    interestId: string,
    token?: string | null,
  ): Promise<CollabInterestResponse> {
    return apiClient.post<CollabInterestResponse>(
      `/api/v1/creator-collaboration-interests/${encodeURIComponent(interestId)}/withdraw`,
      {},
      { token },
    );
  },
};
