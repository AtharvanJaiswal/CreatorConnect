import type {
  AdminCommunityListQuery,
  AdminReportListResponse,
  AssignmentResponse,
  CancelCommunityEventInput,
  CommunityCommentItem,
  CommunityCommentListResponse,
  CommunityEventItem,
  CommunityEventListResponse,
  CommunityItem,
  CommunityListResponse,
  CommunityMemberListQuery,
  CommunityMemberListResponse,
  CommunityPostItem,
  CommunityPostListResponse,
  CommunityPostType,
  CreateAssignmentInput,
  CreateCommunityEventInput,
  CreateCommunityInput,
  CreateReportInput,
  DiscoverResponse,
  EventRsvpResponse,
  HubFollowResponse,
  InitiateMediaUploadResponse,
  JoinCommunityResponse,
  MediaAssetResponse,
  MessageRequestResponse,
  ModerateCommunityPostInput,
  ModerateMembershipDecisionInput,
  PinCommunityPostInput,
  ReportResponse,
  SupportTicketResponse,
  UpdateCommunityCommentInput,
  UpdateCommunityEventInput,
  UpdateCommunityInput,
  UpdateCommunityPostInput,
  UserFollowedHubsResponse,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';
import { parseAdminApiError, type AdminErrorState } from './admin-error';
import { toApiPostType } from './community-utils';
import { validateDirectUploadFile } from './external-media-links';
import { putToPresignedUrl } from './media-upload';
import type { UiCommunityPostType } from '../types/community';

export function formatCommunityAdminError(
  err: unknown,
  fallback = 'Community operation failed.',
): AdminErrorState {
  return parseAdminApiError(err, fallback);
}

export type ListPostsParams = {
  city?: string | undefined;
  communityId?: string | undefined;
  type?: CommunityPostType | UiCommunityPostType | 'ALL' | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

export type ListEventsParams = {
  city?: string | undefined;
  communityId?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

export const communityService = {
  // ============================================================================
  // Managed Communities & City Hubs
  // ============================================================================

  async listCommunities(
    params: { city?: string; search?: string; joinedOnly?: boolean; limit?: number } = {},
    token?: string | null,
  ): Promise<CommunityListResponse> {
    return await apiClient.get<CommunityListResponse>('/api/v1/communities', {
      token,
      params,
    });
  },

  async getCommunity(idOrSlug: string, token?: string | null): Promise<CommunityItem> {
    return await apiClient.get<CommunityItem>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}`,
      { token },
    );
  },

  async joinCommunity(
    idOrSlug: string,
    note?: string,
    token?: string | null,
  ): Promise<JoinCommunityResponse> {
    return await apiClient.post<JoinCommunityResponse>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/join`,
      note && note.trim().length > 0 ? { note: note.trim() } : {},
      { token },
    );
  },

  async decideCommunityMembership(
    idOrSlug: string,
    userId: string,
    input: ModerateMembershipDecisionInput,
    token?: string | null,
  ): Promise<JoinCommunityResponse> {
    return await apiClient.post<JoinCommunityResponse>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/memberships/${encodeURIComponent(userId)}/decision`,
      input,
      { token },
    );
  },

  async listCommunityMembers(
    idOrSlug: string,
    params: CommunityMemberListQuery = {},
    token?: string | null,
  ): Promise<CommunityMemberListResponse> {
    return await apiClient.get<CommunityMemberListResponse>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/members`,
      {
        token,
        params: {
          ...(params.role ? { role: params.role } : {}),
          ...(params.status ? { status: params.status } : {}),
          ...(params.cursor ? { cursor: params.cursor } : {}),
          ...(params.limit !== undefined ? { limit: params.limit } : {}),
          ...(params.includeTotal !== undefined ? { includeTotal: params.includeTotal } : {}),
        },
      },
    );
  },

  async uploadCommunityPostImage(
    file: File,
    token?: string | null,
    onProgress?: (percent: number) => void,
  ): Promise<MediaAssetResponse> {
    const check = validateDirectUploadFile(file, {
      maxBytes: 10 * 1024 * 1024,
      imagesOnly: true,
    });
    if (!check.valid) {
      throw new Error(check.error || 'Only JPEG, PNG, and WebP images up to 10 MiB are allowed.');
    }

    const initiated = await apiClient.post<InitiateMediaUploadResponse>(
      '/api/v1/communities/media/upload-url',
      {
        originalName: file.name,
        mimeType: check.mimeType,
        byteSize: file.size,
      },
      { token },
    );

    await putToPresignedUrl({
      uploadUrl: initiated.uploadUrl,
      file,
      requiredHeaders: initiated.requiredHeaders || {},
      ...(onProgress ? { onProgress } : {}),
    });

    let asset = await apiClient.post<MediaAssetResponse>(
      `/api/v1/communities/media/${encodeURIComponent(initiated.assetId)}/confirm`,
      {},
      { token },
    );

    const maxPolls = 15;
    for (let i = 0; i < maxPolls; i += 1) {
      if (asset.status === 'ACTIVE' || asset.processingStage === 'READY') {
        return asset;
      }
      if (
        asset.status === 'REJECTED_INVALID' ||
        asset.status === 'QUARANTINED' ||
        asset.processingStage === 'FAILED' ||
        asset.processingStage === 'REJECTED'
      ) {
        throw new Error(
          asset.failureReason || 'Uploaded image did not pass security verification.',
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
      asset = await apiClient.get<MediaAssetResponse>(
        `/api/v1/communities/media/${encodeURIComponent(initiated.assetId)}`,
        { token },
      );
    }

    return asset;
  },

  async getFollowedHubs(token?: string | null): Promise<UserFollowedHubsResponse> {
    return await apiClient.get<UserFollowedHubsResponse>('/api/v1/community/hubs/following', {
      token,
    });
  },

  async followHub(city: string, token?: string | null): Promise<HubFollowResponse> {
    return await apiClient.post<HubFollowResponse>(
      '/api/v1/community/hubs/follow',
      { city },
      { token },
    );
  },

  async unfollowHub(city: string, token?: string | null): Promise<HubFollowResponse> {
    return await apiClient.post<HubFollowResponse>(
      '/api/v1/community/hubs/unfollow',
      { city },
      { token },
    );
  },

  // ============================================================================
  // Feed Posts & Replies
  // ============================================================================

  async listPosts(
    params: ListPostsParams = {},
    token?: string | null,
  ): Promise<CommunityPostListResponse> {
    const query: Record<string, string | number | boolean | undefined> = {};
    if (params.city) query.city = params.city;
    if (params.communityId) query.communityId = params.communityId;
    if (params.type && params.type !== 'ALL') {
      query.type =
        params.type === 'INTRO' ? toApiPostType('INTRO') : (params.type as CommunityPostType);
    }
    if (params.cursor) query.cursor = params.cursor;
    if (params.limit) query.limit = params.limit;

    return await apiClient.get<CommunityPostListResponse>('/api/v1/community/posts', {
      token,
      params: query,
    });
  },

  async getPostById(id: string, token?: string | null): Promise<CommunityPostItem> {
    return await apiClient.get<CommunityPostItem>(
      `/api/v1/community/posts/${encodeURIComponent(id)}`,
      { token },
    );
  },

  async createPost(
    input: {
      title: string;
      body: string;
      type: UiCommunityPostType;
      city?: string | undefined;
      communityId?: string | undefined;
      tags?: string[] | undefined;
      linkedAssignmentId?: string | undefined;
      linkedEventId?: string | undefined;
      mediaAssetId?: string | undefined;
    },
    token?: string | null,
  ): Promise<CommunityPostItem> {
    const apiType = toApiPostType(input.type);
    const mergedTags =
      input.type === 'INTRO'
        ? Array.from(new Set(['intro', ...(input.tags || [])])).slice(0, 5)
        : input.tags;

    return await apiClient.post<CommunityPostItem>(
      '/api/v1/community/posts',
      {
        title: input.title,
        body: input.body,
        type: apiType,
        ...(input.city ? { city: input.city } : {}),
        ...(input.communityId ? { communityId: input.communityId } : {}),
        ...(mergedTags && mergedTags.length > 0 ? { tags: mergedTags } : {}),
        ...(input.linkedAssignmentId ? { linkedAssignmentId: input.linkedAssignmentId } : {}),
        ...(input.linkedEventId ? { linkedEventId: input.linkedEventId } : {}),
        ...(input.mediaAssetId ? { mediaAssetId: input.mediaAssetId } : {}),
      },
      { token },
    );
  },

  async deletePost(
    id: string,
    token?: string | null,
  ): Promise<{ id: string; status: string; deletedAt: string }> {
    return await apiClient.delete<{ id: string; status: string; deletedAt: string }>(
      `/api/v1/community/posts/${encodeURIComponent(id)}`,
      { token },
    );
  },

  async updatePost(
    id: string,
    input: UpdateCommunityPostInput,
    token?: string | null,
  ): Promise<CommunityPostItem> {
    return await apiClient.patch<CommunityPostItem>(
      `/api/v1/community/posts/${encodeURIComponent(id)}`,
      input,
      { token },
    );
  },

  async leaveCommunity(
    idOrSlug: string,
    token?: string | null,
  ): Promise<{ communityId: string; membersCount: number }> {
    return await apiClient.post<{ communityId: string; membersCount: number }>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/leave`,
      {},
      { token },
    );
  },

  async applaudPost(
    id: string,
    token?: string | null,
  ): Promise<{ postId: string; applauded: boolean; applaudsCount: number }> {
    return await apiClient.post<{ postId: string; applauded: boolean; applaudsCount: number }>(
      `/api/v1/community/posts/${encodeURIComponent(id)}/applaud`,
      {},
      { token },
    );
  },

  async listComments(
    postId: string,
    params: { parentCommentId?: string; cursor?: string; limit?: number } = {},
    token?: string | null,
  ): Promise<CommunityCommentListResponse> {
    return await apiClient.get<CommunityCommentListResponse>(
      `/api/v1/community/posts/${encodeURIComponent(postId)}/comments`,
      { token, params },
    );
  },

  async replyToPost(
    postId: string,
    content: string,
    parentCommentId?: string,
    token?: string | null,
  ): Promise<CommunityCommentItem> {
    return await apiClient.post<CommunityCommentItem>(
      `/api/v1/community/posts/${encodeURIComponent(postId)}/comments`,
      {
        content,
        ...(parentCommentId ? { parentCommentId } : {}),
      },
      { token },
    );
  },

  async deleteComment(
    commentId: string,
    token?: string | null,
  ): Promise<{ id: string; status: string; deletedAt: string }> {
    return await apiClient.delete<{ id: string; status: string; deletedAt: string }>(
      `/api/v1/community/comments/${encodeURIComponent(commentId)}`,
      { token },
    );
  },

  async updateComment(
    commentId: string,
    input: UpdateCommunityCommentInput,
    token?: string | null,
  ): Promise<CommunityCommentItem> {
    return await apiClient.patch<CommunityCommentItem>(
      `/api/v1/community/comments/${encodeURIComponent(commentId)}`,
      input,
      { token },
    );
  },

  async applaudComment(
    commentId: string,
    token?: string | null,
  ): Promise<{ commentId: string; applauded: boolean; applaudsCount: number }> {
    return await apiClient.post<{ commentId: string; applauded: boolean; applaudsCount: number }>(
      `/api/v1/community/comments/${encodeURIComponent(commentId)}/applaud`,
      {},
      { token },
    );
  },

  // ============================================================================
  // City Events & RSVP
  // ============================================================================

  async listEvents(
    params: ListEventsParams = {},
    token?: string | null,
  ): Promise<CommunityEventListResponse> {
    return await apiClient.get<CommunityEventListResponse>('/api/v1/community/events', {
      token,
      params,
    });
  },

  async getEventById(id: string, token?: string | null): Promise<CommunityEventItem> {
    return await apiClient.get<CommunityEventItem>(
      `/api/v1/community/events/${encodeURIComponent(id)}`,
      { token },
    );
  },

  async createEvent(
    input: CreateCommunityEventInput,
    token?: string | null,
  ): Promise<CommunityEventItem> {
    return await apiClient.post<CommunityEventItem>('/api/v1/community/events', input, { token });
  },

  async rsvpEvent(
    id: string,
    status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED',
    token?: string | null,
  ): Promise<EventRsvpResponse> {
    return await apiClient.post<EventRsvpResponse>(
      `/api/v1/community/events/${encodeURIComponent(id)}/rsvp`,
      { status },
      { token },
    );
  },

  // ============================================================================
  // Discover Collabs & City Radar (J04) + Say Hi (DLG-56) + Convert (DLG-73)
  // ============================================================================

  async listDiscoverCollabs(
    params: { role?: string; city?: string; cursor?: string; limit?: number } = {},
    token?: string | null,
  ): Promise<DiscoverResponse> {
    return await apiClient.get<DiscoverResponse>('/api/v1/discover', {
      token,
      params: {
        ...(params.role && params.role !== 'ALL' ? { role: params.role } : {}),
        ...(params.city ? { city: params.city } : {}),
        ...(params.cursor ? { cursor: params.cursor } : {}),
        limit: params.limit ?? 20,
      },
    });
  },

  async sendSayHiRequest(
    recipientId: string,
    content: string,
    token?: string | null,
  ): Promise<MessageRequestResponse> {
    return await apiClient.post<MessageRequestResponse>(
      '/api/v1/chat/requests',
      { recipientId, content },
      { token },
    );
  },

  async convertOpportunityToAssignment(
    post: Pick<CommunityPostItem, 'title' | 'body' | 'city'>,
    options: { budgetInr?: number; deadlineIso?: string } = {},
    token?: string | null,
  ): Promise<AssignmentResponse> {
    const defaultDeadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const budgetMin = Math.max(500, Math.round(options.budgetInr ?? 15000));
    const payload: CreateAssignmentInput = {
      title: post.title.slice(0, 200),
      description: `${post.body}\n\n[Converted from ${post.city} Hub opportunity post]`,
      budgetType: 'FIXED',
      budgetMin,
      budgetMax: budgetMin,
      currency: 'INR',
      deadline: options.deadlineIso || defaultDeadline,
      isRemote: false,
      location: post.city,
    };

    return await apiClient.post<AssignmentResponse>('/api/v1/assignments', payload, { token });
  },

  // ============================================================================
  // Safety, Appeals & Admin Moderation Queue (J05 / J10)
  // ============================================================================

  async submitPostReport(input: CreateReportInput, token?: string | null): Promise<ReportResponse> {
    return await apiClient.post<ReportResponse>('/api/v1/reports', input, { token });
  },

  async submitHiddenPostAppeal(
    postId: string,
    appealNote: string,
    token?: string | null,
  ): Promise<SupportTicketResponse> {
    return await apiClient.post<SupportTicketResponse>(
      '/api/v1/support/tickets',
      {
        category: 'POLICY_APPEAL',
        priority: 'NORMAL',
        subject: `Community post moderation appeal (${postId.slice(0, 8)})`,
        description: appealNote,
      },
      { token },
    );
  },

  async moderatePost(
    postId: string,
    action: ModerateCommunityPostInput['action'],
    reason: string,
    token?: string | null,
  ): Promise<{ id: string; status: string; action: string; moderatedAt: string }> {
    return await apiClient.patch<{
      id: string;
      status: string;
      action: string;
      moderatedAt: string;
    }>(
      `/api/v1/admin/community/posts/${encodeURIComponent(postId)}/moderate`,
      { action, reason } satisfies ModerateCommunityPostInput,
      { token },
    );
  },

  async adminListCommunityReports(
    params: { status?: string; limit?: number } = {},
    token?: string | null,
  ): Promise<AdminReportListResponse> {
    return await apiClient.get<AdminReportListResponse>('/api/v1/admin/reports', {
      token,
      params: {
        limit: params.limit ?? 50,
        ...(params.status && params.status !== 'ALL' ? { status: params.status } : {}),
      },
    });
  },

  async adminResolveReport(
    reportId: string,
    action: string,
    notes: string,
    token?: string | null,
  ): Promise<unknown> {
    return await apiClient.post(
      `/api/v1/admin/reports/${encodeURIComponent(reportId)}/resolve`,
      { action, notes },
      { token },
    );
  },

  async adminDismissReport(
    reportId: string,
    reason: string,
    token?: string | null,
  ): Promise<unknown> {
    return await apiClient.post(
      `/api/v1/admin/reports/${encodeURIComponent(reportId)}/dismiss`,
      { reason },
      { token },
    );
  },

  // ============================================================================
  // Admin Communities Governance Console (/admin/community)
  // ============================================================================

  async adminListCommunities(
    params: AdminCommunityListQuery = {},
    token?: string | null,
  ): Promise<CommunityListResponse> {
    return await apiClient.get<CommunityListResponse>('/api/v1/admin/communities', {
      token,
      params: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.visibility ? { visibility: params.visibility } : {}),
        ...(params.city ? { city: params.city } : {}),
        ...(params.search ? { search: params.search } : {}),
        ...(params.cursor ? { cursor: params.cursor } : {}),
        ...(params.limit !== undefined ? { limit: params.limit } : {}),
        ...(params.includeTotal !== undefined ? { includeTotal: params.includeTotal } : {}),
      },
    });
  },

  async adminCreateCommunity(
    input: CreateCommunityInput,
    token?: string | null,
  ): Promise<CommunityItem> {
    return await apiClient.post<CommunityItem>('/api/v1/admin/communities', input, { token });
  },

  async adminUpdateCommunity(
    id: string,
    input: UpdateCommunityInput,
    token?: string | null,
  ): Promise<CommunityItem> {
    return await apiClient.patch<CommunityItem>(
      `/api/v1/admin/communities/${encodeURIComponent(id)}`,
      input,
      { token },
    );
  },

  async adminListCommunityMembers(
    idOrSlug: string,
    params: CommunityMemberListQuery = {},
    token?: string | null,
  ): Promise<CommunityMemberListResponse> {
    return await apiClient.get<CommunityMemberListResponse>(
      `/api/v1/admin/communities/${encodeURIComponent(idOrSlug)}/memberships`,
      {
        token,
        params: {
          ...(params.role ? { role: params.role } : {}),
          ...(params.status ? { status: params.status } : {}),
          ...(params.cursor ? { cursor: params.cursor } : {}),
          ...(params.limit !== undefined ? { limit: params.limit } : {}),
          ...(params.includeTotal !== undefined ? { includeTotal: params.includeTotal } : {}),
        },
      },
    );
  },

  async adminDecideMembership(
    idOrSlug: string,
    userId: string,
    input: ModerateMembershipDecisionInput,
    token?: string | null,
  ): Promise<JoinCommunityResponse> {
    return await apiClient.post<JoinCommunityResponse>(
      `/api/v1/admin/communities/${encodeURIComponent(idOrSlug)}/memberships/${encodeURIComponent(userId)}/decision`,
      input,
      { token },
    );
  },

  async adminListCommunityPosts(
    idOrSlug: string,
    params: {
      type?: CommunityPostType;
      cursor?: string;
      limit?: number;
      includeTotal?: boolean;
    } = {},
    token?: string | null,
  ): Promise<CommunityPostListResponse> {
    return await apiClient.get<CommunityPostListResponse>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/posts`,
      { token, params },
    );
  },

  async adminPinPost(
    communityId: string,
    postId: string,
    isPinned: boolean,
    reason: string,
    token?: string | null,
  ): Promise<CommunityPostItem> {
    return await apiClient.patch<CommunityPostItem>(
      `/api/v1/admin/communities/${encodeURIComponent(communityId)}/posts/${encodeURIComponent(postId)}/pin`,
      { isPinned, reason } satisfies PinCommunityPostInput,
      { token },
    );
  },

  async adminCreateAnnouncement(
    communityIdOrSlug: string,
    input: { title: string; body: string; tags?: string[] | undefined },
    token?: string | null,
  ): Promise<CommunityPostItem> {
    return await apiClient.post<CommunityPostItem>(
      `/api/v1/communities/${encodeURIComponent(communityIdOrSlug)}/posts`,
      {
        title: input.title,
        body: input.body,
        type: 'ANNOUNCEMENT',
        ...(input.tags && input.tags.length > 0 ? { tags: input.tags } : {}),
      },
      { token },
    );
  },

  async adminListCommunityEvents(
    idOrSlug: string,
    params: { cursor?: string; limit?: number; includeTotal?: boolean } = {},
    token?: string | null,
  ): Promise<CommunityEventListResponse> {
    return await apiClient.get<CommunityEventListResponse>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/events`,
      { token, params },
    );
  },

  async adminCreateCommunityEvent(
    idOrSlug: string,
    input: CreateCommunityEventInput,
    token?: string | null,
  ): Promise<CommunityEventItem> {
    return await apiClient.post<CommunityEventItem>(
      `/api/v1/communities/${encodeURIComponent(idOrSlug)}/events`,
      { ...input, isOfficial: input.isOfficial ?? true },
      { token },
    );
  },

  async adminUpdateEvent(
    eventId: string,
    input: UpdateCommunityEventInput,
    token?: string | null,
  ): Promise<CommunityEventItem> {
    return await apiClient.patch<CommunityEventItem>(
      `/api/v1/community/events/${encodeURIComponent(eventId)}`,
      input,
      { token },
    );
  },

  async adminCancelEvent(
    eventId: string,
    reason: string,
    token?: string | null,
  ): Promise<CommunityEventItem> {
    return await apiClient.post<CommunityEventItem>(
      `/api/v1/community/events/${encodeURIComponent(eventId)}/cancel`,
      { reason } satisfies CancelCommunityEventInput,
      { token },
    );
  },
};
