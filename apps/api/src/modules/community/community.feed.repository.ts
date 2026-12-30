import {
  AssignmentStatus,
  CommunityCommentStatus,
  CommunityEventStatus,
  CommunityPostStatus,
  CommunityPostType,
  MediaAssetStatus,
  type Prisma,
  type PrismaClient,
} from '@creatorconnect/database';
import {
  decodeCommunityFeedCursor,
  decodeTimestampUuidCursor,
  encodeCommunityFeedCursor,
  encodeTimestampUuidCursor,
  type UpdateCommunityCommentInput,
  type UpdateCommunityPostInput,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  CommunityCommentForbiddenError,
  CommunityCommentNotFoundError,
  CommunityPostForbiddenError,
  CommunityPostNotFoundError,
  InvalidCommunityCursorError,
  InvalidCommunityLinkError,
} from '../../errors/app-error.js';
import {
  AUTHOR_USER_SELECT,
  mapCommunityCommentItem,
  mapCommunityPostItem,
} from './community.mappers.js';
import { normalizeCityName } from './community.policy.js';

export interface ListPostsOptions {
  communityId?: string | undefined;
  city?: string | undefined;
  type?: CommunityPostType | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
  includeTotal?: boolean | undefined;
  currentUserId?: string | undefined;
  includeHidden?: boolean | undefined;
  excludePrivateNonMemberForUserId?: string | undefined;
}

export interface ListCommentsOptions {
  parentCommentId?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
  includeTotal?: boolean | undefined;
  currentUserId?: string | undefined;
  includeModeratorContent?: boolean | undefined;
}

export class CommunityFeedRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private postInclude(currentUserId?: string) {
    return {
      community: {
        select: { id: true, slug: true, visibility: true, status: true },
      },
      author: { select: AUTHOR_USER_SELECT },
      linkedAssignment: {
        select: {
          id: true,
          title: true,
          budgetMin: true,
          budgetMax: true,
          currency: true,
        },
      },
      linkedEvent: {
        select: {
          id: true,
          title: true,
          venue: true,
          eventDate: true,
          rsvpCount: true,
        },
      },
      ...(currentUserId
        ? {
            applauds: {
              where: { userId: currentUserId },
              select: { id: true },
            },
          }
        : {}),
    } as const;
  }

  public async listPosts(options: ListPostsOptions) {
    const limit = Math.max(1, Math.min(options.limit ?? 20, 50));

    const andFilters: Prisma.CommunityPostWhereInput[] = [
      { deletedAt: null },
      ...(options.includeHidden ? [] : [{ status: CommunityPostStatus.ACTIVE }]),
    ];

    if (options.communityId) {
      andFilters.push({ communityId: options.communityId });
    } else if (options.city?.trim()) {
      const { displayCity } = normalizeCityName(options.city);
      andFilters.push({ city: { equals: displayCity, mode: 'insensitive' } });
    }

    if (options.type) {
      andFilters.push({ type: options.type });
    }

    if (!options.communityId && !options.includeHidden) {
      // Legacy /city queries must never leak PRIVATE community posts to non-members
      if (options.excludePrivateNonMemberForUserId) {
        andFilters.push({
          OR: [
            { communityId: null },
            { community: { visibility: 'PUBLIC', status: 'ACTIVE' } },
            {
              community: {
                visibility: 'PRIVATE',
                status: 'ACTIVE',
                memberships: {
                  some: {
                    userId: options.excludePrivateNonMemberForUserId,
                    status: 'ACTIVE',
                  },
                },
              },
            },
          ],
        });
      } else {
        andFilters.push({
          OR: [{ communityId: null }, { community: { visibility: 'PUBLIC', status: 'ACTIVE' } }],
        });
      }
    }

    if (options.cursor) {
      const decoded = decodeCommunityFeedCursor(options.cursor);
      if (!decoded) {
        throw new InvalidCommunityCursorError();
      }
      if (decoded.isPinned) {
        andFilters.push({
          OR: [
            { isPinned: false },
            {
              isPinned: true,
              OR: [
                { createdAt: { lt: decoded.createdAt } },
                { createdAt: decoded.createdAt, id: { lt: decoded.id } },
              ],
            },
          ],
        });
      } else {
        andFilters.push({
          isPinned: false,
          OR: [
            { createdAt: { lt: decoded.createdAt } },
            { createdAt: decoded.createdAt, id: { lt: decoded.id } },
          ],
        });
      }
    }

    const where: Prisma.CommunityPostWhereInput = { AND: andFilters };

    const posts = await this.prisma.communityPost.findMany({
      where,
      take: limit + 1,
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      include: this.postInclude(options.currentUserId),
    });

    const hasMore = posts.length > limit;
    const sliced = hasMore ? posts.slice(0, limit) : posts;
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCommunityFeedCursor({
            isPinned: last.isPinned,
            createdAt: last.createdAt,
            id: last.id,
          })
        : null;
    const total = options.includeTotal ? await this.prisma.communityPost.count({ where }) : null;

    return {
      items: sliced.map((p) => mapCommunityPostItem(p)),
      nextCursor,
      hasMore,
      total,
    };
  }

  public async findPostRaw(id: string) {
    return await this.prisma.communityPost.findUnique({
      where: { id },
      include: {
        community: {
          select: {
            id: true,
            slug: true,
            visibility: true,
            joinPolicy: true,
            status: true,
            isDiscoverable: true,
          },
        },
      },
    });
  }

  public async getPostById(id: string, currentUserId?: string, includeHidden = false) {
    const post = await this.prisma.communityPost.findUnique({
      where: { id },
      include: this.postInclude(currentUserId),
    });

    if (!post || post.deletedAt || (!includeHidden && post.status !== CommunityPostStatus.ACTIVE)) {
      throw new CommunityPostNotFoundError();
    }

    return mapCommunityPostItem(post);
  }

  public async createPost(data: {
    communityId: string | null;
    communityVisibility?: 'PUBLIC' | 'PRIVATE' | null | undefined;
    authorId: string;
    isAdmin?: boolean | undefined;
    title: string;
    body: string;
    type?: CommunityPostType | undefined;
    city: string;
    tags?: string[] | undefined;
    linkedAssignmentId?: string | null | undefined;
    linkedEventId?: string | null | undefined;
    mediaAssetId?: string | null | undefined;
  }) {
    const id = generateUuidV7();
    const type = data.type || CommunityPostType.DISCUSSION;
    const tags = (data.tags || []).map((t) => t.trim()).filter(Boolean);

    return await this.prisma.$transaction(async (tx) => {
      if (data.linkedAssignmentId) {
        const assignment = await tx.assignment.findUnique({
          where: { id: data.linkedAssignmentId },
          include: { brand: { select: { userId: true } } },
        });
        if (!assignment || assignment.deletedAt) {
          throw new InvalidCommunityLinkError('Linked assignment does not exist.');
        }
        const isOwner = assignment.brand?.userId === data.authorId;
        if (assignment.status !== AssignmentStatus.PUBLISHED && !isOwner && !data.isAdmin) {
          throw new InvalidCommunityLinkError(
            'Only published platform assignments (or your own assignment) can be linked to an opportunity post.',
          );
        }
      }

      if (data.linkedEventId) {
        const event = await tx.communityEvent.findUnique({
          where: { id: data.linkedEventId },
          select: { id: true, communityId: true, status: true },
        });
        if (!event || event.status === CommunityEventStatus.CANCELLED) {
          throw new InvalidCommunityLinkError(
            'Linked community event does not exist or has been cancelled.',
          );
        }
        if (data.communityId && event.communityId && event.communityId !== data.communityId) {
          throw new InvalidCommunityLinkError(
            'Linked event must belong to the same community as the post.',
          );
        }
      }

      if (data.mediaAssetId) {
        const mediaAsset = await tx.mediaAsset.findUnique({
          where: { id: data.mediaAssetId },
          select: {
            id: true,
            userId: true,
            status: true,
            mediaType: true,
            purpose: true,
            deletedAt: true,
          },
        });
        if (!mediaAsset || mediaAsset.deletedAt || mediaAsset.status !== MediaAssetStatus.ACTIVE) {
          throw new InvalidCommunityLinkError(
            'Attached community media asset must exist and be in ACTIVE status.',
          );
        }
        if (mediaAsset.userId !== data.authorId && !data.isAdmin) {
          throw new InvalidCommunityLinkError(
            'Attached community media asset must belong to the post author.',
          );
        }
        if (mediaAsset.mediaType !== 'IMAGE' || mediaAsset.purpose !== 'COMMUNITY_MEDIA') {
          throw new InvalidCommunityLinkError(
            'Community posts only support ACTIVE COMMUNITY_MEDIA image assets.',
          );
        }
      }

      const post = await tx.communityPost.create({
        data: {
          id,
          communityId: data.communityId,
          authorId: data.authorId,
          title: data.title.trim(),
          body: data.body.trim(),
          type,
          city: data.city,
          tags,
          linkedAssignmentId: data.linkedAssignmentId ?? null,
          linkedEventId: data.linkedEventId ?? null,
          mediaAssetId: data.mediaAssetId ?? null,
        },
        include: this.postInclude(data.authorId),
      });

      if (data.communityId) {
        await tx.$executeRaw`
          UPDATE communities
          SET posts_count = posts_count + 1, updated_at = NOW()
          WHERE id = ${data.communityId}::uuid
        `;
      }

      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'community.post.created.v1',
          aggregateType: 'CommunityPost',
          aggregateId: post.id,
          payload: {
            postId: post.id,
            communityId: data.communityId,
            visibility: data.communityVisibility ?? 'PUBLIC',
            authorId: post.authorId,
            title: post.title,
            type: post.type,
            city: post.city,
            createdAt: post.createdAt.toISOString(),
          },
          status: 'PENDING',
        },
      });

      return mapCommunityPostItem(post);
    });
  }

  public async findMediaAssetsByIds(assetIds: string[]) {
    if (assetIds.length === 0) return [];
    return await this.prisma.mediaAsset.findMany({
      where: {
        id: { in: assetIds },
        status: MediaAssetStatus.ACTIVE,
        deletedAt: null,
      },
      select: {
        id: true,
        storageKey: true,
        thumbnailKey: true,
      },
    });
  }

  public async updatePost(
    postId: string,
    actorId: string,
    input: UpdateCommunityPostInput,
    canModerate: boolean,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, authorId: true, status: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt || existing.status !== CommunityPostStatus.ACTIVE) {
        throw new CommunityPostNotFoundError();
      }
      if (existing.authorId !== actorId && !canModerate) {
        throw new CommunityPostForbiddenError();
      }

      const updated = await tx.communityPost.update({
        where: { id: postId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.body !== undefined ? { body: input.body.trim() } : {}),
          ...(input.tags !== undefined
            ? { tags: input.tags.map((t) => t.trim()).filter(Boolean) }
            : {}),
          editedAt: new Date(),
        },
        include: this.postInclude(actorId),
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_POST_EDITED',
          entity: 'CommunityPost',
          entityId: postId,
          metadata: { fields: Object.keys(input) },
        },
      });

      return mapCommunityPostItem(updated);
    });
  }

  public async softDeletePost(postId: string, actorId: string, canModerate: boolean) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, communityId: true, authorId: true, status: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt || existing.status === CommunityPostStatus.DELETED) {
        throw new CommunityPostNotFoundError();
      }
      if (existing.authorId !== actorId && !canModerate) {
        throw new CommunityPostForbiddenError();
      }

      const now = new Date();
      await tx.communityPost.update({
        where: { id: postId },
        data: { status: CommunityPostStatus.DELETED, deletedAt: now },
      });

      if (existing.communityId && existing.status === CommunityPostStatus.ACTIVE) {
        await tx.$executeRaw`
          UPDATE communities
          SET posts_count = GREATEST(0, posts_count - 1), updated_at = NOW()
          WHERE id = ${existing.communityId}::uuid
        `;
      }

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_POST_DELETED',
          entity: 'CommunityPost',
          entityId: postId,
          metadata: {
            communityId: existing.communityId,
            deletedByAuthor: existing.authorId === actorId,
          },
        },
      });

      return { id: postId, status: CommunityPostStatus.DELETED, deletedAt: now.toISOString() };
    });
  }

  public async pinPost(postId: string, actorId: string, isPinned: boolean, reason: string) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, communityId: true, status: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt || existing.status !== CommunityPostStatus.ACTIVE) {
        throw new CommunityPostNotFoundError();
      }

      const updated = await tx.communityPost.update({
        where: { id: postId },
        data: { isPinned },
        include: this.postInclude(actorId),
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: isPinned ? 'COMMUNITY_POST_PINNED' : 'COMMUNITY_POST_UNPINNED',
          entity: 'CommunityPost',
          entityId: postId,
          metadata: { communityId: existing.communityId, reason },
        },
      });

      return mapCommunityPostItem(updated);
    });
  }

  public async applaudPost(postId: string, userId: string) {
    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, status: true, deletedAt: true },
      });
      if (!post || post.deletedAt || post.status !== CommunityPostStatus.ACTIVE) {
        throw new CommunityPostNotFoundError();
      }

      // Serialize concurrent toggles from the same user cleanly while letting distinct users execute in parallel
      const lockKey = `post-applaud:${postId}:${userId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const deletedRows = await tx.$queryRaw<Array<{ id: string }>>`
        DELETE FROM community_post_applauds
        WHERE post_id = ${postId}::uuid AND user_id = ${userId}::uuid
        RETURNING id
      `;

      if (deletedRows.length > 0) {
        const updatedRows = await tx.$queryRaw<Array<{ applauds_count: number }>>`
          UPDATE community_posts
          SET applauds_count = GREATEST(0, applauds_count - 1), updated_at = NOW()
          WHERE id = ${postId}::uuid
          RETURNING applauds_count
        `;
        return {
          postId,
          applauded: false,
          applaudsCount: Math.max(0, updatedRows[0]?.applauds_count ?? 0),
        };
      }

      const applaudId = generateUuidV7();
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO community_post_applauds (id, post_id, user_id, created_at)
        VALUES (${applaudId}::uuid, ${postId}::uuid, ${userId}::uuid, NOW())
        ON CONFLICT (post_id, user_id) DO NOTHING
        RETURNING id
      `;

      let count = 0;
      if (inserted.length > 0) {
        const updatedRows = await tx.$queryRaw<Array<{ applauds_count: number }>>`
          UPDATE community_posts
          SET applauds_count = applauds_count + 1, updated_at = NOW()
          WHERE id = ${postId}::uuid
          RETURNING applauds_count
        `;
        count = updatedRows[0]?.applauds_count ?? 1;
      } else {
        const current = await tx.communityPost.findUnique({
          where: { id: postId },
          select: { applaudsCount: true },
        });
        count = current?.applaudsCount ?? 1;
      }

      return {
        postId,
        applauded: true,
        applaudsCount: count,
      };
    });
  }

  // ==============================================================================
  // Comments, Threaded Replies & Comment Reactions
  // ==============================================================================

  public async findCommentWithPost(commentId: string) {
    return await this.prisma.communityComment.findUnique({
      where: { id: commentId },
      include: {
        post: {
          select: {
            id: true,
            communityId: true,
            status: true,
            deletedAt: true,
            community: {
              select: {
                id: true,
                visibility: true,
                joinPolicy: true,
                status: true,
                isDiscoverable: true,
              },
            },
          },
        },
      },
    });
  }

  public async createComment(
    postId: string,
    authorId: string,
    content: string,
    parentCommentId?: string,
  ) {
    const id = generateUuidV7();

    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, communityId: true, authorId: true, status: true, deletedAt: true },
      });
      if (!post || post.deletedAt || post.status !== CommunityPostStatus.ACTIVE) {
        throw new CommunityPostNotFoundError();
      }

      let parentAuthorId: string | null = null;
      if (parentCommentId) {
        const parent = await tx.communityComment.findUnique({
          where: { id: parentCommentId },
          select: { id: true, postId: true, authorId: true, status: true, deletedAt: true },
        });
        if (!parent || parent.postId !== postId) {
          throw new InvalidCommunityLinkError(
            'Parent comment must exist on the same community post.',
          );
        }
        if (parent.deletedAt || parent.status !== CommunityCommentStatus.ACTIVE) {
          throw new InvalidCommunityLinkError('Cannot reply to a hidden or deleted comment.');
        }
        parentAuthorId = parent.authorId;
      }

      const comment = await tx.communityComment.create({
        data: {
          id,
          postId,
          parentCommentId: parentCommentId ?? null,
          authorId,
          content: content.trim(),
          status: CommunityCommentStatus.ACTIVE,
        },
        include: {
          author: { select: AUTHOR_USER_SELECT },
        },
      });

      await tx.communityPost.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } },
      });

      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'community.comment.created.v1',
          aggregateType: 'CommunityComment',
          aggregateId: comment.id,
          payload: {
            commentId: comment.id,
            postId,
            communityId: post.communityId,
            parentCommentId: parentCommentId ?? null,
            postAuthorId: post.authorId,
            parentAuthorId,
            authorId,
            createdAt: comment.createdAt.toISOString(),
          },
          status: 'PENDING',
        },
      });

      return mapCommunityCommentItem(comment, 0, true);
    });
  }

  public async listComments(postId: string, options: ListCommentsOptions) {
    const post = await this.prisma.communityPost.findUnique({
      where: { id: postId },
      select: { id: true, deletedAt: true, status: true },
    });
    if (
      !post ||
      post.deletedAt ||
      (!options.includeModeratorContent && post.status !== CommunityPostStatus.ACTIVE)
    ) {
      throw new CommunityPostNotFoundError();
    }

    const limit = Math.max(1, Math.min(options.limit ?? 50, 100));

    const andFilters: Prisma.CommunityCommentWhereInput[] = [{ postId }];
    if (options.parentCommentId !== undefined) {
      andFilters.push({ parentCommentId: options.parentCommentId });
    }

    if (options.cursor) {
      const decoded = decodeTimestampUuidCursor(options.cursor);
      if (!decoded) {
        throw new InvalidCommunityCursorError();
      }
      andFilters.push({
        OR: [
          { createdAt: { gt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { gt: decoded.id } },
        ],
      });
    }

    const where: Prisma.CommunityCommentWhereInput = { AND: andFilters };

    const comments = await this.prisma.communityComment.findMany({
      where,
      take: limit + 1,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        author: { select: AUTHOR_USER_SELECT },
        ...(options.currentUserId
          ? {
              reactions: {
                where: { userId: options.currentUserId, reactionType: 'APPLAUD' },
                select: { id: true },
              },
            }
          : {}),
      },
    });

    const hasMore = comments.length > limit;
    const sliced = hasMore ? comments.slice(0, limit) : comments;

    const replyCountsMap = new Map<string, number>();
    if (sliced.length > 0) {
      const ids = sliced.map((c) => c.id);
      const grouped = await this.prisma.communityComment.groupBy({
        by: ['parentCommentId'],
        where: {
          postId,
          parentCommentId: { in: ids },
          status: CommunityCommentStatus.ACTIVE,
          deletedAt: null,
        },
        _count: { _all: true },
      });
      for (const g of grouped) {
        if (g.parentCommentId) replyCountsMap.set(g.parentCommentId, g._count._all);
      }
    }

    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeTimestampUuidCursor(last.createdAt, last.id, 'community-comments')
        : null;
    const total = options.includeTotal
      ? await this.prisma.communityComment.count({ where: { postId, deletedAt: null } })
      : null;

    return {
      items: sliced.map((c) =>
        mapCommunityCommentItem(c, replyCountsMap.get(c.id) ?? 0, options.includeModeratorContent),
      ),
      nextCursor,
      hasMore,
      total,
    };
  }

  public async updateComment(
    commentId: string,
    actorId: string,
    input: UpdateCommunityCommentInput,
    canModerate: boolean,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityComment.findUnique({
        where: { id: commentId },
        select: { id: true, authorId: true, status: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt || existing.status !== CommunityCommentStatus.ACTIVE) {
        throw new CommunityCommentNotFoundError();
      }
      if (existing.authorId !== actorId && !canModerate) {
        throw new CommunityCommentForbiddenError();
      }

      const updated = await tx.communityComment.update({
        where: { id: commentId },
        data: { content: input.content.trim(), editedAt: new Date() },
        include: { author: { select: AUTHOR_USER_SELECT } },
      });

      return mapCommunityCommentItem(updated, 0, true);
    });
  }

  public async softDeleteComment(
    commentId: string,
    actorId: string,
    canModerate: boolean,
    reason?: string,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityComment.findUnique({
        where: { id: commentId },
        select: { id: true, postId: true, authorId: true, status: true, deletedAt: true },
      });
      if (!existing || existing.deletedAt || existing.status === CommunityCommentStatus.DELETED) {
        throw new CommunityCommentNotFoundError();
      }
      if (existing.authorId !== actorId && !canModerate) {
        throw new CommunityCommentForbiddenError();
      }

      const now = new Date();
      await tx.communityComment.update({
        where: { id: commentId },
        data: { status: CommunityCommentStatus.DELETED, deletedAt: now },
      });

      await tx.$executeRaw`
        UPDATE community_posts
        SET comments_count = GREATEST(0, comments_count - 1), updated_at = NOW()
        WHERE id = ${existing.postId}::uuid
      `;

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_COMMENT_DELETED',
          entity: 'CommunityComment',
          entityId: commentId,
          metadata: { postId: existing.postId, reason: reason ?? 'Author deleted comment' },
        },
      });

      return {
        id: commentId,
        status: CommunityCommentStatus.DELETED,
        deletedAt: now.toISOString(),
      };
    });
  }

  public async applaudComment(commentId: string, userId: string) {
    return await this.prisma.$transaction(async (tx) => {
      const comment = await tx.communityComment.findUnique({
        where: { id: commentId },
        select: { id: true, status: true, deletedAt: true },
      });
      if (!comment || comment.deletedAt || comment.status !== CommunityCommentStatus.ACTIVE) {
        throw new CommunityCommentNotFoundError();
      }

      const lockKey = `comment-applaud:${commentId}:${userId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const deletedRows = await tx.$queryRaw<Array<{ id: string }>>`
        DELETE FROM community_comment_reactions
        WHERE comment_id = ${commentId}::uuid
          AND user_id = ${userId}::uuid
          AND reaction_type = 'APPLAUD'
        RETURNING id
      `;

      if (deletedRows.length > 0) {
        const updatedRows = await tx.$queryRaw<Array<{ applauds_count: number }>>`
          UPDATE community_comments
          SET applauds_count = GREATEST(0, applauds_count - 1), updated_at = NOW()
          WHERE id = ${commentId}::uuid
          RETURNING applauds_count
        `;
        return {
          commentId,
          applauded: false,
          applaudsCount: Math.max(0, updatedRows[0]?.applauds_count ?? 0),
        };
      }

      const reactId = generateUuidV7();
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO community_comment_reactions (id, comment_id, user_id, reaction_type, created_at)
        VALUES (${reactId}::uuid, ${commentId}::uuid, ${userId}::uuid, 'APPLAUD', NOW())
        ON CONFLICT (comment_id, user_id, reaction_type) DO NOTHING
        RETURNING id
      `;

      let count = 0;
      if (inserted.length > 0) {
        const updatedRows = await tx.$queryRaw<Array<{ applauds_count: number }>>`
          UPDATE community_comments
          SET applauds_count = applauds_count + 1, updated_at = NOW()
          WHERE id = ${commentId}::uuid
          RETURNING applauds_count
        `;
        count = updatedRows[0]?.applauds_count ?? 1;
      } else {
        const cur = await tx.communityComment.findUnique({
          where: { id: commentId },
          select: { applaudsCount: true },
        });
        count = cur?.applaudsCount ?? 1;
      }

      return {
        commentId,
        applauded: true,
        applaudsCount: count,
      };
    });
  }

  // ==============================================================================
  // Moderation
  // ==============================================================================

  public async moderatePost(
    postId: string,
    moderatorId: string,
    action: 'HIDE' | 'UNHIDE' | 'DELETE',
    reason: string,
  ) {
    return await this.prisma.$transaction(async (tx) => {
      const post = await tx.communityPost.findUnique({
        where: { id: postId },
        select: { id: true, communityId: true, authorId: true, status: true },
      });

      if (!post) {
        throw new CommunityPostNotFoundError();
      }

      let newStatus: CommunityPostStatus;
      let deletedAt: Date | null = null;

      if (action === 'HIDE') {
        newStatus = CommunityPostStatus.HIDDEN;
      } else if (action === 'UNHIDE') {
        newStatus = CommunityPostStatus.ACTIVE;
      } else {
        newStatus = CommunityPostStatus.DELETED;
        deletedAt = new Date();
      }

      const updated = await tx.communityPost.update({
        where: { id: postId },
        data: {
          status: newStatus,
          ...(deletedAt ? { deletedAt } : action === 'UNHIDE' ? { deletedAt: null } : {}),
        },
      });

      if (
        post.communityId &&
        post.status === CommunityPostStatus.ACTIVE &&
        newStatus !== CommunityPostStatus.ACTIVE
      ) {
        await tx.$executeRaw`
          UPDATE communities
          SET posts_count = GREATEST(0, posts_count - 1), updated_at = NOW()
          WHERE id = ${post.communityId}::uuid
        `;
      } else if (
        post.communityId &&
        post.status !== CommunityPostStatus.ACTIVE &&
        newStatus === CommunityPostStatus.ACTIVE
      ) {
        await tx.$executeRaw`
          UPDATE communities
          SET posts_count = posts_count + 1, updated_at = NOW()
          WHERE id = ${post.communityId}::uuid
        `;
      }

      await tx.moderationAction.create({
        data: {
          id: generateUuidV7(),
          moderatorId,
          targetUserId: post.authorId,
          actionType: action === 'DELETE' ? 'CONTENT_REMOVED' : 'WARN',
          reason: `[Community Moderation] Action: ${action} on post ${postId}. Reason: ${reason}`,
        },
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: moderatorId,
          action: `COMMUNITY_POST_${action}`,
          entity: 'CommunityPost',
          entityId: postId,
          metadata: {
            communityId: post.communityId,
            previousStatus: post.status,
            newStatus,
            reason,
          },
        },
      });

      await tx.outboxEvent.create({
        data: {
          id: generateUuidV7(),
          eventType: 'community.post.moderated.v1',
          aggregateType: 'CommunityPost',
          aggregateId: postId,
          payload: {
            postId,
            communityId: post.communityId,
            authorId: post.authorId,
            moderatorId,
            action,
            reason,
            status: newStatus,
          },
          status: 'PENDING',
        },
      });

      return {
        id: updated.id,
        status: updated.status,
        action,
        moderatedAt: new Date().toISOString(),
      };
    });
  }
}
