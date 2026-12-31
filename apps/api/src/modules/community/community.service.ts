import {
  CommunityMemberRole,
  CommunityMemberStatus,
  type CommunityPostType,
  EventRsvpStatus,
  MediaAssetStatus,
} from '@creatorconnect/database';
import type {
  AdminCommunityListQuery,
  CommunityListQuery,
  CommunityMemberListQuery,
  CreateCommunityInput,
  ModerateMembershipDecisionInput,
  UpdateCommunityCommentInput,
  UpdateCommunityEventInput,
  UpdateCommunityInput,
  UpdateCommunityPostInput,
} from '@creatorconnect/contracts';
import {
  CommunityMembershipRequiredError,
  CommunityModerationUnauthorizedError,
  CommunityNotFoundError,
  CommunityPostNotFoundError,
  CommunityEventNotFoundError,
  CommunityCommentNotFoundError,
} from '../../errors/app-error.js';
import { mediaService, MediaService } from '../media/media.service.js';
import { avatarUrlResolver, AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { mapCommunityItem, mapMembershipRecord } from './community.mappers.js';
import {
  CommunityAccessPolicy,
  normalizeCityName,
  type MembershipPolicyContext,
  type ViewerMembershipStatus,
} from './community.policy.js';
import {
  CommunityRepository,
  communityRepository,
  type ListCommentsOptions,
  type ListEventsOptions,
  type ListPostsOptions,
} from './community.repository.js';

const PRESIGNED_COVER_TTL_SECONDS = 900;

export interface CommunityViewerContext {
  userId?: string | undefined;
  isPlatformAdmin?: boolean | undefined;
  isPlatformModerator?: boolean | undefined;
}

export class CommunityService {
  constructor(
    private readonly repo: CommunityRepository = communityRepository,
    private readonly mediaSvc: MediaService = mediaService,
    private readonly avatarResolver: AvatarUrlResolver = avatarUrlResolver,
  ) {}

  private async enrichUserRefsWithAvatars(
    userObjects: Array<{ id?: string; avatarUrl?: string | null } | null | undefined>,
  ): Promise<void> {
    const valid = userObjects.filter((u): u is { id: string; avatarUrl?: string | null } =>
      Boolean(u && u.id),
    );
    if (valid.length === 0) return;

    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(
      valid.map((u) => u.id),
      { preferThumbnail: true },
    );
    for (const user of valid) {
      if (avatarMap.has(user.id)) {
        user.avatarUrl = avatarMap.get(user.id) ?? null;
      }
    }
  }

  private async resolveCoverUrl(coverMedia: any): Promise<string | null> {
    if (
      !coverMedia?.storageKey ||
      coverMedia.deletedAt ||
      coverMedia.status !== MediaAssetStatus.ACTIVE
    ) {
      return null;
    }
    try {
      return await this.mediaSvc.getSignedReadUrl(
        coverMedia.storageKey,
        PRESIGNED_COVER_TTL_SECONDS,
        true,
      );
    } catch {
      return null;
    }
  }

  private async enrichPostsMedia<
    T extends {
      mediaAssetId?: string | null | undefined;
      author?: { id?: string; avatarUrl?: string | null };
    },
  >(posts: T[]): Promise<T[]> {
    const avatarTask = this.enrichUserRefsWithAvatars(posts.map((p) => p.author));
    const assetIds = Array.from(
      new Set(posts.map((p) => p.mediaAssetId).filter((id): id is string => Boolean(id))),
    );
    if (assetIds.length === 0) {
      await avatarTask;
      return posts;
    }

    const assets = await this.repo.feed.findMediaAssetsByIds(assetIds);
    const urlsById = new Map<
      string,
      { mediaUrl: string | null; mediaThumbnailUrl: string | null }
    >();
    await Promise.all([
      avatarTask,
      ...assets.map(async (asset) => {
        const [mediaUrl, mediaThumbnailUrl] = await Promise.all([
          this.mediaSvc
            .getSignedReadUrl(asset.storageKey, PRESIGNED_COVER_TTL_SECONDS, true)
            .catch(() => null),
          asset.thumbnailKey
            ? this.mediaSvc
                .getSignedReadUrl(asset.thumbnailKey, PRESIGNED_COVER_TTL_SECONDS, true)
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        urlsById.set(asset.id, { mediaUrl, mediaThumbnailUrl });
      }),
    ]);

    return posts.map((post) => {
      if (!post.mediaAssetId) return post;
      const signed = urlsById.get(post.mediaAssetId);
      if (!signed) return post;
      return {
        ...post,
        mediaUrl: signed.mediaUrl,
        mediaThumbnailUrl: signed.mediaThumbnailUrl,
      };
    });
  }

  private async toMembershipContext(
    communityId: string,
    userId?: string,
  ): Promise<{ raw: any | null; ctx: MembershipPolicyContext }> {
    const raw = userId ? await this.repo.core.getViewerMembership(communityId, userId) : null;
    return {
      raw,
      ctx: {
        status: (raw?.status as ViewerMembershipStatus | undefined) ?? 'NONE',
        role: (raw?.role as CommunityMemberRole | undefined) ?? null,
      },
    };
  }

  private async resolveCommunityOrThrow(idOrSlug: string, viewer: CommunityViewerContext = {}) {
    const community = await this.repo.core.findCommunityByIdOrSlug(idOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }
    const { raw, ctx } = await this.toMembershipContext(community.id, viewer.userId);
    const isAdmin = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);

    // Hide DRAFT / ARCHIVED / unlisted PRIVATE communities with 404 to prevent enumeration
    if (!CommunityAccessPolicy.canViewPrivateCommunityDetail(community, ctx.status, isAdmin)) {
      throw new CommunityNotFoundError();
    }

    return { community, membershipRaw: raw, membershipCtx: ctx };
  }

  // ==============================================================================
  // Managed Communities Discovery & Membership
  // ==============================================================================

  public async listCommunities(query: CommunityListQuery, viewer: CommunityViewerContext = {}) {
    const res = await this.repo.core.listCommunities(query, {
      viewerUserId: viewer.userId,
      isAdminView: false,
    });

    const mapped = await Promise.all(
      res.items.map(async (c: any) => {
        const viewerMembership =
          Array.isArray(c.memberships) && c.memberships[0] ? c.memberships[0] : null;
        const coverUrl = await this.resolveCoverUrl(c.coverMedia);
        return mapCommunityItem(c, viewerMembership, coverUrl);
      }),
    );

    return {
      items: mapped,
      nextCursor: res.nextCursor,
      hasMore: res.hasMore,
      total: res.total,
    };
  }

  public async adminListCommunities(query: AdminCommunityListQuery, adminUserId: string) {
    const res = await this.repo.core.listCommunities(query as any, {
      viewerUserId: adminUserId,
      isAdminView: true,
    });

    const mapped = await Promise.all(
      res.items.map(async (c: any) => {
        const viewerMembership =
          Array.isArray(c.memberships) && c.memberships[0] ? c.memberships[0] : null;
        const coverUrl = await this.resolveCoverUrl(c.coverMedia);
        return mapCommunityItem(c, viewerMembership, coverUrl);
      }),
    );

    return {
      items: mapped,
      nextCursor: res.nextCursor,
      hasMore: res.hasMore,
      total: res.total,
    };
  }

  public async getCommunityByIdOrSlug(idOrSlug: string, viewer: CommunityViewerContext = {}) {
    const { community, membershipRaw } = await this.resolveCommunityOrThrow(idOrSlug, viewer);
    const coverUrl = await this.resolveCoverUrl(community.coverMedia);
    return mapCommunityItem(
      community,
      membershipRaw ? { status: membershipRaw.status, role: membershipRaw.role } : null,
      coverUrl,
    );
  }

  public async createCommunity(adminUserId: string, input: CreateCommunityInput) {
    const created = await this.repo.core.createCommunity(adminUserId, input);
    const coverUrl = await this.resolveCoverUrl(created.coverMedia);
    return mapCommunityItem(created, null, coverUrl);
  }

  public async updateCommunity(
    communityId: string,
    adminUserId: string,
    input: UpdateCommunityInput,
  ) {
    const updated = await this.repo.core.updateCommunity(communityId, adminUserId, input);
    const coverUrl = await this.resolveCoverUrl(updated.coverMedia);
    return mapCommunityItem(updated, null, coverUrl);
  }

  public async joinCommunity(communityIdOrSlug: string, userId: string, note?: string) {
    const community = await this.repo.core.findCommunityByIdOrSlug(communityIdOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }
    const existing = await this.repo.core.getViewerMembership(community.id, userId);
    const status = (existing?.status as ViewerMembershipStatus | undefined) ?? 'NONE';
    if (
      community.status !== 'ACTIVE' ||
      (community.visibility === 'PRIVATE' && !community.isDiscoverable && status === 'NONE')
    ) {
      // Allow explicit join if discoverable or previously interacted, else 404 on hidden private communities
      if (community.visibility === 'PRIVATE' && !community.isDiscoverable && status === 'NONE') {
        throw new CommunityNotFoundError();
      }
    }

    return await this.repo.core.applyUserMembershipAction({
      communityId: community.id,
      userId,
      action: 'JOIN',
      note,
    });
  }

  public async leaveCommunity(communityIdOrSlug: string, userId: string) {
    const community = await this.repo.core.findCommunityByIdOrSlug(communityIdOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }
    return await this.repo.core.applyUserMembershipAction({
      communityId: community.id,
      userId,
      action: 'LEAVE',
    });
  }

  public async getViewerMembership(communityIdOrSlug: string, userId: string) {
    const community = await this.repo.core.findCommunityByIdOrSlug(communityIdOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }
    const existing = await this.repo.core.getViewerMembership(community.id, userId);
    if (
      community.status !== 'ACTIVE' ||
      (community.visibility === 'PRIVATE' && !community.isDiscoverable && !existing)
    ) {
      throw new CommunityNotFoundError();
    }

    return {
      communityId: community.id,
      status: (existing?.status as CommunityMemberStatus | undefined) ?? ('NONE' as const),
      membership: existing ? mapMembershipRecord(existing) : null,
    };
  }

  public async setMemberDmBlocked(
    communityIdOrSlug: string,
    targetUserId: string,
    actorId: string,
    isDmBlocked: boolean,
  ) {
    const community = await this.repo.core.findCommunityByIdOrSlug(communityIdOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }
    return await this.repo.core.setMemberDmBlocked({
      communityId: community.id,
      targetUserId,
      actorId,
      isDmBlocked,
    });
  }

  public async listCommunityMembers(
    communityIdOrSlug: string,
    query: CommunityMemberListQuery,
    viewer: CommunityViewerContext = {},
  ) {
    const { community, membershipCtx } = await this.resolveCommunityOrThrow(
      communityIdOrSlug,
      viewer,
    );
    const isAdmin = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);
    CommunityAccessPolicy.assertCanReadContent(community, membershipCtx.status, isAdmin);

    const canManage = CommunityAccessPolicy.canModerateCommunity(
      membershipCtx,
      Boolean(viewer.isPlatformModerator || viewer.isPlatformAdmin),
    );

    const effectiveStatus =
      query.status && query.status !== 'ACTIVE' && !canManage
        ? CommunityMemberStatus.ACTIVE
        : query.status;

    const { status: _ignoredStatus, ...restQuery } = query;
    const membersRes = await this.repo.core.listMemberships(community.id, {
      ...restQuery,
      ...(effectiveStatus !== undefined ? { status: effectiveStatus } : {}),
    });
    await this.enrichUserRefsWithAvatars(membersRes.items.map((m: any) => m.user));
    return membersRes;
  }

  public async decideMembership(params: {
    communityIdOrSlug: string;
    targetUserId: string;
    actorId: string;
    input: ModerateMembershipDecisionInput;
    isPlatformAdmin: boolean;
  }) {
    const community = await this.repo.core.findCommunityByIdOrSlug(params.communityIdOrSlug);
    if (!community) {
      throw new CommunityNotFoundError();
    }

    const { ctx } = await this.toMembershipContext(community.id, params.actorId);
    const canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, params.isPlatformAdmin);
    if (!canModerate) {
      throw new CommunityModerationUnauthorizedError(
        'Requires platform admin or community moderator permissions.',
      );
    }

    if (
      params.input.action === 'SET_ROLE' &&
      !params.isPlatformAdmin &&
      ctx.role !== CommunityMemberRole.COMMUNITY_ADMIN
    ) {
      throw new CommunityModerationUnauthorizedError(
        'Only platform administrators or community admins can assign community roles.',
      );
    }

    return await this.repo.core.decideMembership({
      communityId: community.id,
      targetUserId: params.targetUserId,
      actorId: params.actorId,
      input: params.input,
    });
  }

  // ==============================================================================
  // Posts & Feeds
  // ==============================================================================

  public async listCommunityPosts(
    communityIdOrSlug: string,
    options: Omit<ListPostsOptions, 'communityId'>,
    viewer: CommunityViewerContext = {},
  ) {
    const { community, membershipCtx } = await this.resolveCommunityOrThrow(
      communityIdOrSlug,
      viewer,
    );
    const isMod = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);
    CommunityAccessPolicy.assertCanReadContent(community, membershipCtx.status, isMod);

    const canViewHidden = CommunityAccessPolicy.canModerateCommunity(membershipCtx, isMod);
    const res = await this.repo.feed.listPosts({
      ...options,
      communityId: community.id,
      currentUserId: viewer.userId,
      includeHidden: Boolean(options.includeHidden && canViewHidden),
    });
    return {
      ...res,
      items: await this.enrichPostsMedia(res.items),
    };
  }

  public async listPosts(options: ListPostsOptions, viewer: CommunityViewerContext = {}) {
    if (options.communityId) {
      return await this.listCommunityPosts(options.communityId, options, viewer);
    }
    const res = await this.repo.feed.listPosts({
      ...options,
      currentUserId: viewer.userId ?? options.currentUserId,
      excludePrivateNonMemberForUserId: viewer.userId ?? options.currentUserId,
    });
    return {
      ...res,
      items: await this.enrichPostsMedia(res.items),
    };
  }

  public async getPostById(
    id: string,
    currentUserId?: string,
    _userRoles: string[] = [],
    canViewHidden = false,
  ) {
    const raw = await this.repo.feed.findPostRaw(id);
    if (!raw || raw.deletedAt) {
      throw new CommunityPostNotFoundError();
    }

    let isModerator = canViewHidden;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, currentUserId);
      if (
        !CommunityAccessPolicy.canReadCommunityContent(raw.community, ctx.status, canViewHidden)
      ) {
        // Avoid enumerating hidden/private posts
        throw new CommunityPostNotFoundError();
      }
      isModerator = CommunityAccessPolicy.canModerateCommunity(ctx, canViewHidden);
    }

    const post = await this.repo.feed.getPostById(id, currentUserId, isModerator);
    const [enriched] = await this.enrichPostsMedia([post]);
    return enriched!;
  }

  public async createPost(
    authorId: string,
    data: {
      title: string;
      body: string;
      type?: CommunityPostType;
      communityId?: string;
      city?: string;
      tags?: string[];
      linkedAssignmentId?: string | null;
      linkedEventId?: string | null;
      mediaAssetId?: string | null;
    },
    viewer: CommunityViewerContext = {},
  ) {
    let targetCommunity: any = null;

    if (data.communityId) {
      targetCommunity = await this.repo.core.findCommunityByIdOrSlug(data.communityId);
      if (!targetCommunity) {
        throw new CommunityNotFoundError();
      }
    } else if (data.city) {
      targetCommunity = await this.repo.core.findDefaultCityCommunity(data.city);
    } else {
      targetCommunity = await this.repo.core.findDefaultCityCommunity('Mumbai');
    }

    const isAdmin = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);

    if (targetCommunity) {
      const { ctx } = await this.toMembershipContext(targetCommunity.id, authorId);
      if (
        !CommunityAccessPolicy.canViewPrivateCommunityDetail(targetCommunity, ctx.status, isAdmin)
      ) {
        throw new CommunityNotFoundError();
      }
      CommunityAccessPolicy.assertCanWriteContent(targetCommunity, ctx, {
        isPlatformAdmin: isAdmin,
        ...(data.type !== undefined ? { postType: data.type } : {}),
      });
    } else {
      if (data.type === 'ANNOUNCEMENT' && !isAdmin) {
        throw new CommunityMembershipRequiredError(
          'Only platform administrators or community moderators can publish announcements.',
        );
      }
    }

    const displayCity = targetCommunity
      ? targetCommunity.city
      : data.city
        ? normalizeCityName(data.city).displayCity
        : 'Mumbai';

    const created = await this.repo.feed.createPost({
      communityId: targetCommunity?.id ?? null,
      communityVisibility: targetCommunity?.visibility ?? null,
      authorId,
      isAdmin,
      title: data.title,
      body: data.body,
      type: data.type,
      city: displayCity,
      tags: data.tags,
      linkedAssignmentId: data.linkedAssignmentId,
      linkedEventId: data.linkedEventId,
      mediaAssetId: data.mediaAssetId,
    });
    const [enriched] = await this.enrichPostsMedia([created]);

    // Notify community members for non-announcement posts via FCM push + in-app queue
    if (created.communityId && created.type !== 'ANNOUNCEMENT') {
      void this.notifyCommunityMembersNewPost({
        communityId: created.communityId,
        postId: created.id,
        postTitle: created.title,
        authorId,
      }).catch(() => {});
    }

    return enriched!;
  }

  private async notifyCommunityMembersNewPost(params: {
    communityId: string;
    postId: string;
    postTitle: string;
    authorId: string;
  }): Promise<void> {
    const members = await this.repo.core.listMemberships(params.communityId, {
      limit: 50,
      status: CommunityMemberStatus.ACTIVE,
    });
    for (const member of members.items) {
      if (member.userId === params.authorId || member.status !== 'ACTIVE') continue;
      await notificationsService.enqueueSafe({
        recipientId: member.userId,
        actorId: params.authorId,
        type: 'COMMUNITY_POST_NEW',
        entityType: 'CommunityPost',
        entityId: params.postId,
        entityTitle: params.postTitle,
        deepLink: `/community/posts/${params.postId}`,
        bucketTimestamp: params.postId,
        data: { communityId: params.communityId, postId: params.postId },
      });
    }
  }

  public async updatePost(
    postId: string,
    actorId: string,
    input: UpdateCommunityPostInput,
    isPlatformModerator = false,
  ) {
    const raw = await this.repo.feed.findPostRaw(postId);
    if (!raw || raw.deletedAt) throw new CommunityPostNotFoundError();

    let canModerate = isPlatformModerator;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, actorId);
      CommunityAccessPolicy.assertCanReadContent(raw.community, ctx.status, isPlatformModerator);
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    const updatedPost = await this.repo.feed.updatePost(postId, actorId, input, canModerate);
    await this.enrichUserRefsWithAvatars([updatedPost.author]);
    return updatedPost;
  }

  public async deletePost(postId: string, actorId: string, isPlatformModerator = false) {
    const raw = await this.repo.feed.findPostRaw(postId);
    if (!raw || raw.deletedAt) throw new CommunityPostNotFoundError();

    let canModerate = isPlatformModerator;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, actorId);
      CommunityAccessPolicy.assertCanReadContent(raw.community, ctx.status, isPlatformModerator);
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    return await this.repo.feed.softDeletePost(postId, actorId, canModerate);
  }

  public async pinPost(
    communityIdOrSlug: string,
    postId: string,
    actorId: string,
    isPinned: boolean,
    reason: string,
    isPlatformModerator = false,
  ) {
    const community = await this.repo.core.findCommunityByIdOrSlug(communityIdOrSlug);
    if (!community) throw new CommunityNotFoundError();

    const { ctx } = await this.toMembershipContext(community.id, actorId);
    if (!CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator)) {
      throw new CommunityModerationUnauthorizedError();
    }
    const post = await this.repo.feed.findPostRaw(postId);
    if (!post || post.communityId !== community.id) {
      throw new CommunityPostNotFoundError();
    }

    return await this.repo.feed.pinPost(postId, actorId, isPinned, reason);
  }

  public async applaudPost(postId: string, userId: string, isPlatformAdmin = false) {
    const raw = await this.repo.feed.findPostRaw(postId);
    if (!raw || raw.deletedAt || raw.status !== 'ACTIVE') {
      throw new CommunityPostNotFoundError();
    }
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, userId);
      if (
        !CommunityAccessPolicy.canReadCommunityContent(raw.community, ctx.status, isPlatformAdmin)
      ) {
        throw new CommunityPostNotFoundError();
      }
      CommunityAccessPolicy.assertCanWriteContent(raw.community, ctx, { isPlatformAdmin });
    }
    const result = await this.repo.feed.applaudPost(postId, userId);
    if (result.applauded && raw.authorId && raw.authorId !== userId) {
      void notificationsService.enqueueSafe({
        recipientId: raw.authorId,
        actorId: userId,
        type: 'COMMUNITY_LIKE',
        entityType: 'CommunityPost',
        entityId: postId,
        entityTitle: raw.title,
        deepLink: `/community/posts/${postId}`,
        bucketTimestamp: Math.floor(Date.now() / 60_000),
        data: { postId, communityId: raw.communityId },
      });
    }
    return result;
  }

  // ==============================================================================
  // Comments & Replies
  // ==============================================================================

  public async createComment(
    postId: string,
    authorId: string,
    content: string,
    parentCommentId?: string,
    isPlatformAdmin = false,
  ) {
    const raw = await this.repo.feed.findPostRaw(postId);
    if (!raw || raw.deletedAt || raw.status !== 'ACTIVE') {
      throw new CommunityPostNotFoundError();
    }
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, authorId);
      if (
        !CommunityAccessPolicy.canReadCommunityContent(raw.community, ctx.status, isPlatformAdmin)
      ) {
        throw new CommunityPostNotFoundError();
      }
      CommunityAccessPolicy.assertCanWriteContent(raw.community, ctx, { isPlatformAdmin });
    }
    const createdComment = await this.repo.feed.createComment(
      postId,
      authorId,
      content,
      parentCommentId,
    );
    await this.enrichUserRefsWithAvatars([createdComment.author]);
    return createdComment;
  }

  public async listComments(
    postId: string,
    options: ListCommentsOptions,
    viewer: CommunityViewerContext = {},
  ) {
    const raw = await this.repo.feed.findPostRaw(postId);
    if (!raw || raw.deletedAt) {
      throw new CommunityPostNotFoundError();
    }
    const isAdmin = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);
    let includeModeratorContent = isAdmin;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, viewer.userId);
      if (!CommunityAccessPolicy.canReadCommunityContent(raw.community, ctx.status, isAdmin)) {
        throw new CommunityPostNotFoundError();
      }
      includeModeratorContent = CommunityAccessPolicy.canModerateCommunity(ctx, isAdmin);
    }

    const res = await this.repo.feed.listComments(postId, {
      ...options,
      currentUserId: viewer.userId,
      includeModeratorContent,
    });
    await this.enrichUserRefsWithAvatars(res.items.map((c: any) => c.author));
    return res;
  }

  public async updateComment(
    commentId: string,
    actorId: string,
    input: UpdateCommunityCommentInput,
    isPlatformModerator = false,
  ) {
    const raw = await this.repo.feed.findCommentWithPost(commentId);
    if (!raw || !raw.post || raw.deletedAt) {
      throw new CommunityCommentNotFoundError();
    }
    let canModerate = isPlatformModerator;
    if (raw.post.community) {
      const { ctx } = await this.toMembershipContext(raw.post.community.id, actorId);
      CommunityAccessPolicy.assertCanReadContent(
        raw.post.community,
        ctx.status,
        isPlatformModerator,
      );
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    const updatedComment = await this.repo.feed.updateComment(
      commentId,
      actorId,
      input,
      canModerate,
    );
    await this.enrichUserRefsWithAvatars([updatedComment.author]);
    return updatedComment;
  }

  public async deleteComment(commentId: string, actorId: string, isPlatformModerator = false) {
    const raw = await this.repo.feed.findCommentWithPost(commentId);
    if (!raw || !raw.post || raw.deletedAt) {
      throw new CommunityCommentNotFoundError();
    }
    let canModerate = isPlatformModerator;
    if (raw.post.community) {
      const { ctx } = await this.toMembershipContext(raw.post.community.id, actorId);
      CommunityAccessPolicy.assertCanReadContent(
        raw.post.community,
        ctx.status,
        isPlatformModerator,
      );
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    return await this.repo.feed.softDeleteComment(commentId, actorId, canModerate);
  }

  public async applaudComment(commentId: string, userId: string, isPlatformAdmin = false) {
    const raw = await this.repo.feed.findCommentWithPost(commentId);
    if (!raw || !raw.post || raw.deletedAt || raw.status !== 'ACTIVE') {
      throw new CommunityCommentNotFoundError();
    }
    if (raw.post.community) {
      const { ctx } = await this.toMembershipContext(raw.post.community.id, userId);
      if (
        !CommunityAccessPolicy.canReadCommunityContent(
          raw.post.community,
          ctx.status,
          isPlatformAdmin,
        )
      ) {
        throw new CommunityCommentNotFoundError();
      }
      CommunityAccessPolicy.assertCanWriteContent(raw.post.community, ctx, { isPlatformAdmin });
    }
    return await this.repo.feed.applaudComment(commentId, userId);
  }

  // ==============================================================================
  // Events & RSVPs
  // ==============================================================================

  public async listCommunityEvents(
    communityIdOrSlug: string,
    options: Omit<ListEventsOptions, 'communityId'>,
    viewer: CommunityViewerContext = {},
  ) {
    const { community, membershipCtx } = await this.resolveCommunityOrThrow(
      communityIdOrSlug,
      viewer,
    );
    const isAdmin = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);
    CommunityAccessPolicy.assertCanReadContent(community, membershipCtx.status, isAdmin);

    const eventsRes = await this.repo.events.listEvents({
      ...options,
      communityId: community.id,
      currentUserId: viewer.userId,
    });
    await this.enrichUserRefsWithAvatars(eventsRes.items.map((e: any) => e.organizer));
    return eventsRes;
  }

  public async listEvents(options: ListEventsOptions, viewer: CommunityViewerContext = {}) {
    if (options.communityId) {
      return await this.listCommunityEvents(options.communityId, options, viewer);
    }
    const eventsRes = await this.repo.events.listEvents({
      ...options,
      currentUserId: viewer.userId ?? options.currentUserId,
      excludePrivateNonMemberForUserId: viewer.userId ?? options.currentUserId,
    });
    await this.enrichUserRefsWithAvatars(eventsRes.items.map((e: any) => e.organizer));
    return eventsRes;
  }

  public async getEventById(id: string, currentUserId?: string, isPlatformAdmin = false) {
    const raw = await this.repo.events.findEventRaw(id);
    if (!raw) throw new CommunityEventNotFoundError();

    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, currentUserId);
      if (
        !CommunityAccessPolicy.canReadCommunityContent(raw.community, ctx.status, isPlatformAdmin)
      ) {
        throw new CommunityEventNotFoundError();
      }
    }
    const ev = await this.repo.events.getEventById(id, currentUserId);
    await this.enrichUserRefsWithAvatars([ev.organizer]);
    return ev;
  }

  public async createEvent(
    organizerId: string,
    data: {
      communityId?: string | undefined;
      title: string;
      description: string;
      city?: string | undefined;
      venue: string;
      timezone?: string | undefined;
      eventDate: string;
      endDate?: string | null | undefined;
      capacity?: number | null | undefined;
      isOfficial?: boolean | undefined;
    },
    viewer: CommunityViewerContext = {},
  ) {
    let targetCommunity: any = null;
    if (data.communityId) {
      targetCommunity = await this.repo.core.findCommunityByIdOrSlug(data.communityId);
      if (!targetCommunity) throw new CommunityNotFoundError();
    } else if (data.city) {
      targetCommunity = await this.repo.core.findDefaultCityCommunity(data.city);
    } else {
      targetCommunity = await this.repo.core.findDefaultCityCommunity('Mumbai');
    }

    const isAdminOrMod = Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator);
    let canCreateOfficial = isAdminOrMod;

    if (targetCommunity) {
      const { ctx } = await this.toMembershipContext(targetCommunity.id, organizerId);
      if (
        !CommunityAccessPolicy.canViewPrivateCommunityDetail(
          targetCommunity,
          ctx.status,
          isAdminOrMod,
        )
      ) {
        throw new CommunityNotFoundError();
      }
      CommunityAccessPolicy.assertCanWriteContent(targetCommunity, ctx, {
        isPlatformAdmin: isAdminOrMod,
      });
      canCreateOfficial = CommunityAccessPolicy.canManageOfficialEvent(ctx, isAdminOrMod);
    }

    const displayCity = targetCommunity
      ? targetCommunity.city
      : data.city
        ? normalizeCityName(data.city).displayCity
        : 'Mumbai';

    const created = await this.repo.events.createEvent({
      communityId: targetCommunity?.id ?? null,
      organizerId,
      title: data.title,
      description: data.description,
      city: displayCity,
      venue: data.venue,
      timezone: data.timezone?.trim() || 'Asia/Kolkata',
      eventDate: new Date(data.eventDate),
      endDate: data.endDate ? new Date(data.endDate) : null,
      capacity: data.capacity ?? null,
      // Only platform admins or community moderators can set isOfficial: true
      isOfficial: canCreateOfficial ? Boolean(data.isOfficial) : false,
    });
    await this.enrichUserRefsWithAvatars([created.organizer]);
    return created;
  }

  public async updateEvent(
    eventId: string,
    actorId: string,
    input: UpdateCommunityEventInput,
    isPlatformModerator = false,
  ) {
    const raw = await this.repo.events.findEventRaw(eventId);
    if (!raw) throw new CommunityEventNotFoundError();
    let canModerate = isPlatformModerator;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, actorId);
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    const updated = await this.repo.events.updateEvent(eventId, actorId, input, canModerate);
    await this.enrichUserRefsWithAvatars([updated.organizer]);
    return updated;
  }

  public async cancelEvent(
    eventId: string,
    actorId: string,
    reason: string,
    isPlatformModerator = false,
  ) {
    const raw = await this.repo.events.findEventRaw(eventId);
    if (!raw) throw new CommunityEventNotFoundError();
    let canModerate = isPlatformModerator;
    if (raw.community) {
      const { ctx } = await this.toMembershipContext(raw.community.id, actorId);
      canModerate = CommunityAccessPolicy.canModerateCommunity(ctx, isPlatformModerator);
    }
    const cancelled = await this.repo.events.cancelEvent(eventId, actorId, reason, canModerate);
    await this.enrichUserRefsWithAvatars([cancelled.organizer]);
    return cancelled;
  }

  public async rsvpEvent(
    eventId: string,
    userId: string,
    status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED',
    isPlatformAdmin = false,
  ) {
    const targetStatus =
      status === 'CANCELLED' ? EventRsvpStatus.CANCELLED : EventRsvpStatus.CONFIRMED;
    return await this.repo.events.rsvpEvent(eventId, userId, targetStatus, { isPlatformAdmin });
  }

  // ==============================================================================
  // Hub Following & Moderation
  // ==============================================================================

  public async followHub(userId: string, city: string) {
    return await this.repo.core.followHub(userId, city);
  }

  public async unfollowHub(userId: string, city: string) {
    return await this.repo.core.unfollowHub(userId, city);
  }

  public async getUserFollowedHubs(userId: string) {
    return await this.repo.core.getUserFollowedHubs(userId);
  }

  public async moderatePost(
    postId: string,
    moderatorId: string,
    _userRoles: string[],
    data: { action: 'HIDE' | 'UNHIDE' | 'DELETE'; reason: string },
    isAuthorizedModerator = false,
  ) {
    if (!isAuthorizedModerator) {
      const raw = await this.repo.feed.findPostRaw(postId);
      if (raw?.communityId) {
        const { ctx } = await this.toMembershipContext(raw.communityId, moderatorId);
        if (!CommunityAccessPolicy.canModerateCommunity(ctx, false)) {
          throw new CommunityModerationUnauthorizedError();
        }
      } else {
        throw new CommunityModerationUnauthorizedError();
      }
    }
    return await this.repo.feed.moderatePost(postId, moderatorId, data.action, data.reason);
  }
}

export const communityService = new CommunityService();
