import type {
  AutocompleteResponse,
  CategoryResponse,
  ConnectionRequestResponse,
  CreateReportInput,
  DirectConversationResponse,
  DiscoverResponse,
  FollowActionResponse,
  FollowDecisionResponse,
  FollowRequestsResponse,
  FollowStatusResponse,
  ModuleDProfileCard,
  PublicProfileResponse,
  RecommendationsResponse,
  ReputationSummaryResponse,
  ReviewResponse,
  SearchCreatorsQuery,
  SearchCreatorsResponse,
  SkillResponse,
} from '@creatorconnect/contracts';
import { apiClient, ApiError } from './api-client';
import {
  applyClientDiscoveryRefinements,
  deduplicateCardsById,
  isUuidLike,
  mapDiscoveredCreatorToCard,
  type DiscoveryUrlFilters,
} from './discovery-utils';

export function resolveProfileRecipientId(
  profile: Pick<PublicProfileResponse, 'userId'> | null | undefined,
): string | null {
  if (!profile || typeof profile.userId !== 'string') {
    return null;
  }
  const trimmed = profile.userId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function initiateProfileDirectMessage(params: {
  profile: Pick<PublicProfileResponse, 'userId'> | null | undefined;
  token?: string | null;
  onNavigate?: ((href: string) => void) | undefined;
}): Promise<
  | { ok: true; conversation: DirectConversationResponse; notice: string }
  | { ok: false; error: string }
> {
  const recipientId = resolveProfileRecipientId(params.profile);
  if (!recipientId) {
    return {
      ok: false,
      error: 'Cannot start conversation: target user ID is unavailable for this profile.',
    };
  }
  try {
    const conversation = await discoveryService.startDirectConversation(recipientId, params.token);
    params.onNavigate?.(`/messages/${encodeURIComponent(conversation.id)}`);
    return {
      ok: true,
      conversation,
      notice: `Direct thread ready (${conversation.requestStatus || 'ACTIVE'}) — ID: ${conversation.id.slice(0, 8)}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to initiate conversation.',
    };
  }
}

export interface DiscoverSearchResult {
  items: ModuleDProfileCard[];
  totalCount: number;
  nextCursor: string | null;
  hasMore: boolean;
}

export const discoveryService = {
  /**
   * Executes universal discovery search against live apps/api endpoints.
   * - Keyword queries (`q`) for Creators route through PostgreSQL FTS/trigram (`/api/v1/discovery/creators`).
   * - Multi-role directory queries route through `/api/v1/discover`.
   */
  async searchProfiles(
    filters: DiscoveryUrlFilters,
    options?: {
      token?: string | null | undefined;
      cursor?: string | null | undefined;
      limit?: number | undefined;
      signal?: AbortSignal | undefined;
    },
  ): Promise<DiscoverSearchResult> {
    const limit = options?.limit ?? 20;
    const role = filters.role || 'ALL';
    const hasKeyword = Boolean(filters.q?.trim());

    // When keyword query is active and target includes CREATOR, leverage live FTS/trigram creator search
    if (hasKeyword && (role === 'ALL' || role === 'CREATOR')) {
      const ftsParams: SearchCreatorsQuery = {
        limit,
        ...(filters.q ? { q: filters.q.trim() } : {}),
        ...(filters.city ? { locationCity: filters.city.trim() } : {}),
        ...(typeof filters.minRate === 'number' ? { rateMin: filters.minRate } : {}),
        ...(typeof filters.maxRate === 'number' ? { rateMax: filters.maxRate } : {}),
        ...(typeof filters.minRating === 'number' ? { minRating: filters.minRating } : {}),
        ...(filters.verified ? { isVerified: true } : {}),
        ...(filters.availableNow ? { isAvailable: true } : {}),
        ...(filters.sort ? { sortBy: filters.sort } : {}),
        ...(options?.cursor ? { cursor: options.cursor } : {}),
      };

      const creatorRes = await apiClient.get<SearchCreatorsResponse>('/api/v1/discovery/creators', {
        token: options?.token,
        ...(options?.signal ? { signal: options.signal } : {}),
        params: {
          q: ftsParams.q,
          locationCity: ftsParams.locationCity,
          rateMin: ftsParams.rateMin,
          rateMax: ftsParams.rateMax,
          minRating: ftsParams.minRating,
          isVerified: ftsParams.isVerified,
          isAvailable: ftsParams.isAvailable,
          sortBy: ftsParams.sortBy,
          cursor: ftsParams.cursor,
          limit: ftsParams.limit,
        },
      });

      const mappedCreators = creatorRes.items.map(mapDiscoveredCreatorToCard);

      // If ALL roles selected and initial page, also include matching non-creator accounts from /api/v1/discover
      let combined = mappedCreators;
      if (role === 'ALL' && !options?.cursor) {
        const directoryRes = await apiClient
          .get<DiscoverResponse>('/api/v1/discover', {
            token: options?.token,
            ...(options?.signal ? { signal: options.signal } : {}),
            params: {
              city: filters.city,
              category: filters.category,
              minRate: filters.minRate,
              maxRate: filters.maxRate,
              verifiedOnly: filters.verified,
              limit,
            },
          })
          .catch(() => null);

        if (directoryRes?.items) {
          const queryLower = filters.q!.trim().toLowerCase();
          const nonCreators = directoryRes.items.filter(
            (card) =>
              card.role !== 'CREATOR' &&
              `${card.name} ${card.handle} ${card.category} ${card.city} ${card.bioSnippet || ''}`
                .toLowerCase()
                .includes(queryLower),
          );
          combined = deduplicateCardsById(mappedCreators, nonCreators);
        }
      }

      const refined = applyClientDiscoveryRefinements(combined, filters);
      return {
        items: refined,
        totalCount: creatorRes.totalMatches ?? refined.length,
        nextCursor: creatorRes.nextCursor,
        hasMore: creatorRes.hasMore,
      };
    }

    // Standard multi-role discovery query via GET /api/v1/discover
    const res = await apiClient.get<DiscoverResponse>('/api/v1/discover', {
      token: options?.token,
      ...(options?.signal ? { signal: options.signal } : {}),
      params: {
        role: role !== 'ALL' ? role : undefined,
        category: filters.category,
        city: filters.city,
        includeNearby: filters.includeNearby,
        minFollowers: filters.minFollowers,
        maxFollowers: filters.maxFollowers,
        minRate: filters.minRate,
        maxRate: filters.maxRate,
        verifiedOnly: filters.verified,
        availableNow: filters.availableNow,
        hasPortfolio: filters.hasPortfolio,
        minRating: filters.minRating,
        sort: filters.sort,
        cursor: options?.cursor,
        limit,
      },
    });

    const keywordFiltered = hasKeyword
      ? res.items.filter((card) =>
          `${card.name} ${card.handle} ${card.category} ${card.city} ${card.bioSnippet || ''}`
            .toLowerCase()
            .includes(filters.q!.trim().toLowerCase()),
        )
      : res.items;

    const refined = applyClientDiscoveryRefinements(keywordFiltered, filters);
    return {
      items: refined,
      totalCount: refined.length,
      nextCursor: res.nextCursor,
      hasMore: res.hasMore,
    };
  },

  async autocomplete(
    q: string,
    options?: { token?: string | null | undefined; signal?: AbortSignal | undefined },
  ): Promise<AutocompleteResponse> {
    return apiClient.get<AutocompleteResponse>('/api/v1/search/autocomplete', {
      token: options?.token,
      ...(options?.signal ? { signal: options.signal } : {}),
      params: { q },
    });
  },

  async getRecommendations(role?: string, token?: string | null): Promise<RecommendationsResponse> {
    return apiClient.get<RecommendationsResponse>('/api/v1/discover/recommendations', {
      token,
      params: role ? { role } : undefined,
    });
  },

  async getTaxonomy(token?: string | null): Promise<{
    categories: CategoryResponse[];
    skills: SkillResponse[];
  }> {
    const [categories, skills] = await Promise.all([
      apiClient.get<CategoryResponse[]>('/api/v1/discovery/categories', { token }),
      apiClient.get<SkillResponse[]>('/api/v1/discovery/skills', { token }),
    ]);
    return { categories, skills };
  },

  /**
   * Resolves either a UUID or a handle/name slug to a full PublicProfileResponse,
   * enriched with real Bayesian reputation & latest published review from /api/v1/users/:userId/reputation|reviews.
   */
  async getPublicProfileBySlugOrId(
    slugOrId: string,
    token?: string | null,
  ): Promise<{
    profile: PublicProfileResponse;
    reputation: ReputationSummaryResponse | null;
    reviews: ReviewResponse[];
  }> {
    let targetId = decodeURIComponent(slugOrId).trim();

    if (!isUuidLike(targetId) && targetId !== 'me' && targetId !== 'self') {
      const normalizedSlug = targetId.toLowerCase().replace(/^@/, '');
      const cleanQuery = normalizedSlug.replace(/-/g, ' ');
      const [autoRes, discoverRes] = await Promise.all([
        this.autocomplete(cleanQuery, { token }).catch(() => null),
        apiClient
          .get<DiscoverResponse>('/api/v1/discover', { token, params: { limit: 50 } })
          .catch(() => null),
      ]);

      const autoMatch = autoRes?.profiles?.find((p) => {
        const handleSlug = p.handle.replace(/^@/, '').toLowerCase();
        const nameSlug = p.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        return handleSlug === normalizedSlug || nameSlug === normalizedSlug;
      });

      const discoverMatch = discoverRes?.items?.find((item) => {
        const handleSlug = item.handle.replace(/^@/, '').toLowerCase();
        const nameSlug = item.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
        return handleSlug === normalizedSlug || nameSlug === normalizedSlug;
      });

      const resolved = autoMatch?.id || discoverMatch?.userId || discoverMatch?.id;
      if (!resolved) {
        throw new ApiError('Profile not found', 404, `/api/v1/profile/${targetId}`, 'GET');
      }
      targetId = resolved;
    }

    const profile = await apiClient.get<PublicProfileResponse>(`/api/v1/profile/${targetId}`, {
      token,
    });

    const userId = profile.userId || profile.id;
    const [reputation, reviewsRes] = await Promise.all([
      apiClient
        .get<ReputationSummaryResponse>(`/api/v1/users/${userId}/reputation`, { token })
        .catch(() => null),
      apiClient
        .get<{ items: ReviewResponse[]; nextCursor: string | null }>(
          `/api/v1/users/${userId}/reviews`,
          { token, params: { limit: 5 } },
        )
        .catch(() => ({ items: [] as ReviewResponse[], nextCursor: null })),
    ]);

    return {
      profile,
      reputation,
      reviews: reviewsRes.items,
    };
  },

  async sendConnectionRequest(
    targetUserId: string,
    note?: string,
    token?: string | null,
  ): Promise<ConnectionRequestResponse> {
    return apiClient.post<ConnectionRequestResponse>(
      '/api/v1/connections/request',
      {
        targetUserId,
        ...(note && note.trim() ? { note: note.trim() } : {}),
      },
      { token },
    );
  },

  async startDirectConversation(
    recipientId: string,
    token?: string | null,
  ): Promise<DirectConversationResponse> {
    const trimmedRecipientId = typeof recipientId === 'string' ? recipientId.trim() : '';
    if (!trimmedRecipientId) {
      throw new Error('Cannot start conversation: target user ID is missing.');
    }
    return apiClient.post<DirectConversationResponse>(
      '/api/v1/conversations',
      { recipientId: trimmedRecipientId },
      { token },
    );
  },

  async getFollowStatus(
    targetUserId: string,
    token?: string | null,
  ): Promise<FollowStatusResponse> {
    return apiClient.get<FollowStatusResponse>(`/api/v1/follows/${targetUserId}/status`, {
      token,
    });
  },

  async isFollowingUser(targetUserId: string, token?: string | null): Promise<boolean> {
    try {
      const res = await this.getFollowStatus(targetUserId, token);
      return Boolean(res.following);
    } catch {
      return false;
    }
  },

  async followTarget(
    targetUserId: string,
    token?: string | null,
    mode?: 'follow' | 'request',
  ): Promise<FollowActionResponse> {
    return apiClient.post<FollowActionResponse>(
      `/api/v1/follows/${targetUserId}`,
      mode ? { mode } : {},
      { token },
    );
  },

  async unfollowTarget(targetUserId: string, token?: string | null): Promise<FollowActionResponse> {
    return apiClient.delete<FollowActionResponse>(`/api/v1/follows/${targetUserId}`, { token });
  },

  async listFollowRequests(token?: string | null): Promise<FollowRequestsResponse> {
    return apiClient.get<FollowRequestsResponse>('/api/v1/follows/requests', {
      token,
      params: { limit: 50 },
    });
  },

  async acceptFollowRequest(
    requesterUserId: string,
    token?: string | null,
  ): Promise<FollowDecisionResponse> {
    return apiClient.post<FollowDecisionResponse>(
      `/api/v1/follows/${requesterUserId}/accept`,
      {},
      { token },
    );
  },

  async rejectFollowRequest(
    requesterUserId: string,
    token?: string | null,
  ): Promise<FollowDecisionResponse> {
    return apiClient.post<FollowDecisionResponse>(
      `/api/v1/follows/${requesterUserId}/reject`,
      {},
      { token },
    );
  },

  async followUser(targetUserId: string, token?: string | null): Promise<void> {
    await this.followTarget(targetUserId, token);
  },

  async unfollowUser(targetUserId: string, token?: string | null): Promise<void> {
    await this.unfollowTarget(targetUserId, token);
  },

  async isUserBlocked(targetUserId: string, token?: string | null): Promise<boolean> {
    try {
      const res = await apiClient.get<{ items: Array<{ blockedId: string }> }>(
        '/api/v1/users/me/blocks',
        { token, params: { limit: 100 } },
      );
      return res.items.some((b) => b.blockedId === targetUserId);
    } catch {
      return false;
    }
  },

  async blockUser(targetUserId: string, reason?: string, token?: string | null): Promise<void> {
    await apiClient.post(
      `/api/v1/users/${targetUserId}/block`,
      { ...(reason && reason.trim() ? { reason: reason.trim() } : {}) },
      { token },
    );
  },

  async unblockUser(targetUserId: string, token?: string | null): Promise<void> {
    await apiClient.delete(`/api/v1/users/${targetUserId}/block`, { token });
  },

  async reportUser(
    targetUserId: string,
    category: CreateReportInput['category'],
    details: string,
    token?: string | null,
  ): Promise<{ id: string }> {
    return apiClient.post<{ id: string }>(
      '/api/v1/reports',
      {
        targetType: 'USER',
        targetId: targetUserId,
        category,
        details,
      },
      { token },
    );
  },
};
