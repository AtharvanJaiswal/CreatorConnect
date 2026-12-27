import {
  CommunityJoinPolicy,
  CommunityMemberRole,
  CommunityMemberStatus,
  CommunityStatus,
  CommunityType,
  CommunityVisibility,
  MediaAssetStatus,
  type Prisma,
  type PrismaClient,
} from '@creatorconnect/database';
import {
  decodeTimestampUuidCursor,
  encodeTimestampUuidCursor,
  type AdminCommunityListQuery,
  type CommunityListQuery,
  type CommunityMemberListQuery,
  type CreateCommunityInput,
  type ModerateMembershipDecisionInput,
  type UpdateCommunityInput,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  BadRequestError,
  CommunityInvalidTransitionError,
  CommunityLimitReachedError,
  CommunityNotFoundError,
  CommunitySlugConflictError,
  InvalidCommunityCursorError,
} from '../../errors/app-error.js';
import {
  AUTHOR_USER_SELECT,
  mapCommunityMemberItem,
  mapMembershipRecord,
} from './community.mappers.js';
import {
  CommunityAccessPolicy,
  normalizeCityName,
  normalizeCommunitySlug,
  resolveMembershipTransition,
  type MembershipAction,
  type ViewerMembershipStatus,
} from './community.policy.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class CommunityCoreRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private async assertValidCoverMedia(
    tx: Prisma.TransactionClient,
    coverMediaId: string,
    actorId: string,
    isAdmin: boolean,
  ): Promise<void> {
    const media = await tx.mediaAsset.findUnique({
      where: { id: coverMediaId },
      select: { id: true, userId: true, status: true, deletedAt: true },
    });
    if (!media || media.deletedAt || media.status !== MediaAssetStatus.ACTIVE) {
      throw new BadRequestError('Cover media asset must exist and be in ACTIVE status.');
    }
    if (!isAdmin && media.userId !== actorId) {
      throw new BadRequestError('Cover media asset must belong to the uploading user.');
    }
  }

  public async findCommunityByIdOrSlug(idOrSlug: string) {
    const trimmed = idOrSlug.trim();
    const isUuid = UUID_REGEX.test(trimmed);
    const community = await this.prisma.community.findUnique({
      where: isUuid ? { id: trimmed } : { slug: trimmed.toLowerCase() },
      include: {
        coverMedia: {
          select: { id: true, storageKey: true, status: true, deletedAt: true },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
      },
    });
    return community;
  }

  public async findDefaultCityCommunity(city: string) {
    const { normalizedCity } = normalizeCityName(city);
    return await this.prisma.community.findFirst({
      where: {
        normalizedCity,
        communityType: CommunityType.CITY,
        status: CommunityStatus.ACTIVE,
      },
      orderBy: [{ isOfficial: 'desc' }, { createdAt: 'asc' }],
    });
  }

  public async getViewerMembership(communityId: string, userId?: string) {
    if (!userId) return null;
    return await this.prisma.communityMembership.findUnique({
      where: { communityId_userId: { communityId, userId } },
    });
  }

  public async listCommunities(
    query: CommunityListQuery & AdminCommunityListQuery,
    options: { viewerUserId?: string | undefined; isAdminView?: boolean | undefined } = {},
  ) {
    const limit = Math.max(1, Math.min(query.limit ?? 20, 50));
    const isAdminView = Boolean(options.isAdminView);
    const viewerUserId = options.viewerUserId;

    let cursorClause: Prisma.CommunityWhereInput | undefined;
    if (query.cursor) {
      const decoded = decodeTimestampUuidCursor(query.cursor);
      if (!decoded) throw new InvalidCommunityCursorError();
      cursorClause = {
        OR: [
          { createdAt: { lt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { lt: decoded.id } },
        ],
      };
    }

    const andFilters: Prisma.CommunityWhereInput[] = [];
    if (cursorClause) andFilters.push(cursorClause);

    if (query.city?.trim()) {
      const { normalizedCity } = normalizeCityName(query.city);
      andFilters.push({ normalizedCity });
    }
    if ('category' in query && query.category?.trim()) {
      andFilters.push({ category: { equals: query.category.trim(), mode: 'insensitive' } });
    }
    if ('communityType' in query && query.communityType) {
      andFilters.push({ communityType: query.communityType });
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      andFilters.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { slug: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { city: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    if (isAdminView) {
      if ('status' in query && query.status) {
        andFilters.push({ status: query.status });
      }
      if ('visibility' in query && query.visibility) {
        andFilters.push({ visibility: query.visibility });
      }
    } else {
      andFilters.push({ status: CommunityStatus.ACTIVE });
      if ('joinedOnly' in query && query.joinedOnly) {
        if (!viewerUserId) {
          return {
            items: [],
            nextCursor: null,
            hasMore: false,
            total: query.includeTotal ? 0 : null,
          };
        }
        andFilters.push({
          memberships: {
            some: { userId: viewerUserId, status: CommunityMemberStatus.ACTIVE },
          },
        });
      } else if (viewerUserId) {
        andFilters.push({
          OR: [
            { visibility: CommunityVisibility.PUBLIC, isDiscoverable: true },
            { visibility: CommunityVisibility.PRIVATE, isDiscoverable: true },
            {
              memberships: {
                some: { userId: viewerUserId, status: CommunityMemberStatus.ACTIVE },
              },
            },
          ],
        });
      } else {
        andFilters.push({
          OR: [
            { visibility: CommunityVisibility.PUBLIC, isDiscoverable: true },
            { visibility: CommunityVisibility.PRIVATE, isDiscoverable: true },
          ],
        });
      }
    }

    const where: Prisma.CommunityWhereInput = andFilters.length > 0 ? { AND: andFilters } : {};

    const rows = await this.prisma.community.findMany({
      where,
      take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        coverMedia: {
          select: { id: true, storageKey: true, status: true, deletedAt: true },
        },
        createdBy: {
          select: { id: true, firstName: true, lastName: true },
        },
        ...(viewerUserId
          ? {
              memberships: {
                where: { userId: viewerUserId },
                select: { status: true, role: true },
                take: 1,
              },
            }
          : {}),
      },
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last ? encodeTimestampUuidCursor(last.createdAt, last.id, 'communities') : null;
    const total = query.includeTotal ? await this.prisma.community.count({ where }) : null;

    return { items: sliced, nextCursor, hasMore, total };
  }

  public async createCommunity(actorId: string, input: CreateCommunityInput) {
    const { displayCity, normalizedCity } = normalizeCityName(input.city);
    const slug = normalizeCommunitySlug(input.slug || `${input.name}`);
    const status = (input.status as CommunityStatus | undefined) ?? CommunityStatus.DRAFT;
    const visibility =
      (input.visibility as CommunityVisibility | undefined) ?? CommunityVisibility.PUBLIC;
    const joinPolicy =
      (input.joinPolicy as CommunityJoinPolicy | undefined) ?? CommunityJoinPolicy.OPEN;
    const isDiscoverable = input.isDiscoverable ?? visibility === CommunityVisibility.PUBLIC;

    return await this.prisma.$transaction(async (tx) => {
      const existingSlug = await tx.community.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (existingSlug) {
        throw new CommunitySlugConflictError(`A community with slug "${slug}" already exists.`);
      }

      if (input.coverMediaId) {
        await this.assertValidCoverMedia(tx, input.coverMediaId, actorId, true);
      }

      const id = generateUuidV7();
      const now = new Date();
      const created = await tx.community.create({
        data: {
          id,
          slug,
          name: input.name.normalize('NFC').trim(),
          description: input.description.trim(),
          rules: input.rules ?? null,
          communityType: (input.communityType as CommunityType | undefined) ?? CommunityType.CITY,
          category: input.category ?? null,
          city: displayCity,
          normalizedCity,
          state: input.state ?? null,
          country: (input.country ?? 'IN').toUpperCase(),
          visibility,
          joinPolicy,
          status,
          isDiscoverable,
          isOfficial: true,
          coverMediaId: input.coverMediaId ?? null,
          createdById: actorId,
          publishedAt: status === CommunityStatus.ACTIVE ? now : null,
        },
        include: {
          coverMedia: {
            select: { id: true, storageKey: true, status: true, deletedAt: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: 'COMMUNITY_CREATED',
          entity: 'Community',
          entityId: id,
          metadata: {
            slug,
            city: displayCity,
            visibility,
            joinPolicy,
            status,
          },
        },
      });

      return created;
    });
  }

  public async updateCommunity(communityId: string, actorId: string, input: UpdateCommunityInput) {
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.community.findUnique({
        where: { id: communityId },
      });
      if (!existing) {
        throw new CommunityNotFoundError();
      }

      if (input.coverMediaId) {
        await this.assertValidCoverMedia(tx, input.coverMediaId, actorId, true);
      }

      const cityUpdate = input.city !== undefined ? normalizeCityName(input.city) : undefined;
      const now = new Date();
      const nextStatus = input.status as CommunityStatus | undefined;

      const updated = await tx.community.update({
        where: { id: communityId },
        data: {
          ...(input.name !== undefined ? { name: input.name.normalize('NFC').trim() } : {}),
          ...(input.description !== undefined ? { description: input.description.trim() } : {}),
          ...(input.rules !== undefined ? { rules: input.rules } : {}),
          ...(input.communityType !== undefined ? { communityType: input.communityType } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(cityUpdate
            ? { city: cityUpdate.displayCity, normalizedCity: cityUpdate.normalizedCity }
            : {}),
          ...(input.state !== undefined ? { state: input.state } : {}),
          ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
          ...(input.joinPolicy !== undefined ? { joinPolicy: input.joinPolicy } : {}),
          ...(input.isDiscoverable !== undefined ? { isDiscoverable: input.isDiscoverable } : {}),
          ...(input.coverMediaId !== undefined ? { coverMediaId: input.coverMediaId } : {}),
          ...(nextStatus !== undefined
            ? {
                status: nextStatus,
                ...(nextStatus === CommunityStatus.ACTIVE && !existing.publishedAt
                  ? { publishedAt: now }
                  : {}),
                ...(nextStatus === CommunityStatus.ARCHIVED
                  ? { archivedAt: now }
                  : nextStatus === CommunityStatus.ACTIVE
                    ? { archivedAt: null }
                    : {}),
              }
            : {}),
        },
        include: {
          coverMedia: {
            select: { id: true, storageKey: true, status: true, deletedAt: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action:
            nextStatus && nextStatus !== existing.status
              ? `COMMUNITY_STATUS_${nextStatus}`
              : 'COMMUNITY_UPDATED',
          entity: 'Community',
          entityId: communityId,
          metadata: {
            previousStatus: existing.status,
            newStatus: updated.status,
            changes: Object.keys(input),
          },
        },
      });

      return updated;
    });
  }

  public async applyUserMembershipAction(params: {
    communityId: string;
    userId: string;
    action: 'JOIN' | 'LEAVE';
    note?: string | undefined;
  }) {
    const { communityId, userId, action, note } = params;

    return await this.prisma.$transaction(async (tx) => {
      const [community] = await tx.$queryRaw<
        Array<{
          id: string;
          name: string;
          slug: string;
          visibility: CommunityVisibility;
          join_policy: CommunityJoinPolicy;
          status: CommunityStatus;
          is_discoverable: boolean;
          members_count: number;
        }>
      >`
        SELECT id, name, slug, visibility, join_policy, status, is_discoverable, members_count
        FROM communities
        WHERE id = ${communityId}::uuid
        FOR UPDATE
      `;

      if (!community) {
        throw new CommunityNotFoundError();
      }

      const policyTarget = {
        id: community.id,
        visibility: community.visibility,
        joinPolicy: community.join_policy,
        status: community.status,
        isDiscoverable: community.is_discoverable,
      };

      if (action === 'JOIN') {
        CommunityAccessPolicy.assertCanJoinCommunity(policyTarget);
      }

      const existing = await tx.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId } },
      });

      const currentStatus: ViewerMembershipStatus =
        (existing?.status as CommunityMemberStatus | undefined) ?? 'NONE';
      const transition = resolveMembershipTransition({
        currentStatus,
        action,
        joinPolicy: community.join_policy,
      });

      if (!transition.idempotent && action === 'JOIN' && transition.nextStatus === 'ACTIVE') {
        const setting = await tx.platformSetting.findUnique({
          where: { key: 'communities.max_per_user' },
          select: { value: true },
        });
        const maxHubs = Math.max(1, Number(setting?.value ?? 2) || 2);
        const currentActiveCount = await tx.communityMembership.count({
          where: { userId, status: CommunityMemberStatus.ACTIVE },
        });
        if (currentActiveCount >= maxHubs) {
          throw new CommunityLimitReachedError(maxHubs);
        }
      }

      const now = new Date();
      let membership = existing;

      if (!existing) {
        membership = await tx.communityMembership.create({
          data: {
            id: generateUuidV7(),
            communityId,
            userId,
            role: CommunityMemberRole.MEMBER,
            status: transition.nextStatus as CommunityMemberStatus,
            requestNote: note ?? null,
            requestedAt: now,
            joinedAt: transition.nextStatus === 'ACTIVE' ? now : null,
            approvedAt: transition.nextStatus === 'ACTIVE' ? now : null,
            leftAt: transition.nextStatus === 'LEFT' ? now : null,
          },
        });
      } else if (!transition.idempotent) {
        membership = await tx.communityMembership.update({
          where: { id: existing.id },
          data: {
            status: transition.nextStatus as CommunityMemberStatus,
            ...(action === 'JOIN'
              ? {
                  requestNote: note ?? existing.requestNote,
                  requestedAt: now,
                  leftAt: null,
                  ...(transition.nextStatus === 'ACTIVE' ? { joinedAt: now, approvedAt: now } : {}),
                }
              : {}),
            ...(action === 'LEAVE' ? { leftAt: now } : {}),
          },
        });
      }

      let updatedMembersCount = community.members_count;
      if (transition.membersDelta !== 0) {
        const updatedRows = await tx.$queryRaw<Array<{ members_count: number }>>`
          UPDATE communities
          SET members_count = GREATEST(0, members_count + ${transition.membersDelta}), updated_at = NOW()
          WHERE id = ${communityId}::uuid
          RETURNING members_count
        `;
        updatedMembersCount = updatedRows[0]?.members_count ?? community.members_count;
      }

      if (!transition.idempotent && transition.nextStatus === 'PENDING') {
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'community.membership.requested.v1',
            aggregateType: 'CommunityMembership',
            aggregateId: membership!.id,
            payload: {
              membershipId: membership!.id,
              communityId,
              communityName: community.name,
              requesterId: userId,
              createdAt: now.toISOString(),
            },
            status: 'PENDING',
          },
        });
      }

      return {
        communityId,
        membership: mapMembershipRecord(membership!),
        membersCount: updatedMembersCount,
      };
    });
  }

  public async decideMembership(params: {
    communityId: string;
    targetUserId: string;
    actorId: string;
    input: ModerateMembershipDecisionInput;
  }) {
    const { communityId, targetUserId, actorId, input } = params;

    return await this.prisma.$transaction(async (tx) => {
      const [community] = await tx.$queryRaw<
        Array<{
          id: string;
          name: string;
          slug: string;
          join_policy: CommunityJoinPolicy;
          members_count: number;
        }>
      >`
        SELECT id, name, slug, join_policy, members_count
        FROM communities
        WHERE id = ${communityId}::uuid
        FOR UPDATE
      `;

      if (!community) {
        throw new CommunityNotFoundError();
      }

      const existing = await tx.communityMembership.findUnique({
        where: { communityId_userId: { communityId, userId: targetUserId } },
      });

      const currentStatus: ViewerMembershipStatus =
        (existing?.status as CommunityMemberStatus | undefined) ?? 'NONE';
      const now = new Date();

      if (input.action === 'SET_ROLE') {
        if (!input.role) {
          throw new BadRequestError('Target role is required when action is SET_ROLE.');
        }
        if (!existing || existing.status !== CommunityMemberStatus.ACTIVE) {
          throw new CommunityInvalidTransitionError(
            'Roles can only be assigned to ACTIVE community members.',
          );
        }

        const updated = await tx.communityMembership.update({
          where: { id: existing.id },
          data: {
            role: input.role as CommunityMemberRole,
            decidedById: actorId,
            moderationReason: input.reason ?? existing.moderationReason,
          },
        });

        await tx.auditLog.create({
          data: {
            id: generateUuidV7(),
            userId: actorId,
            action: 'COMMUNITY_MEMBER_ROLE_UPDATED',
            entity: 'CommunityMembership',
            entityId: updated.id,
            metadata: {
              communityId,
              targetUserId,
              previousRole: existing.role,
              newRole: updated.role,
              reason: input.reason ?? null,
            },
          },
        });

        return {
          communityId,
          membership: mapMembershipRecord(updated),
          membersCount: community.members_count,
        };
      }

      const transition = resolveMembershipTransition({
        currentStatus,
        action: input.action as MembershipAction,
        joinPolicy: community.join_policy,
      });

      if (
        !transition.idempotent &&
        input.action === 'APPROVE' &&
        transition.nextStatus === 'ACTIVE'
      ) {
        const setting = await tx.platformSetting.findUnique({
          where: { key: 'communities.max_per_user' },
          select: { value: true },
        });
        const maxHubs = Math.max(1, Number(setting?.value ?? 2) || 2);
        const targetActiveCount = await tx.communityMembership.count({
          where: { userId: targetUserId, status: CommunityMemberStatus.ACTIVE },
        });
        if (targetActiveCount >= maxHubs) {
          throw new CommunityLimitReachedError(maxHubs);
        }
      }

      if (transition.requiresReason && (!input.reason || input.reason.trim().length < 3)) {
        throw new BadRequestError(
          `A moderation reason (>= 3 chars) is required for ${input.action}.`,
        );
      }

      let membership = existing;
      if (!existing) {
        membership = await tx.communityMembership.create({
          data: {
            id: generateUuidV7(),
            communityId,
            userId: targetUserId,
            role: CommunityMemberRole.MEMBER,
            status: transition.nextStatus as CommunityMemberStatus,
            moderationReason: input.reason ?? null,
            decidedById: actorId,
            requestedAt: now,
            bannedAt: transition.nextStatus === 'BANNED' ? now : null,
          },
        });
      } else if (!transition.idempotent) {
        membership = await tx.communityMembership.update({
          where: { id: existing.id },
          data: {
            status: transition.nextStatus as CommunityMemberStatus,
            moderationReason: input.reason ?? existing.moderationReason,
            decidedById: actorId,
            ...(transition.nextStatus === 'ACTIVE'
              ? {
                  joinedAt: existing.joinedAt ?? now,
                  approvedAt: now,
                  leftAt: null,
                  bannedAt: null,
                }
              : {}),
            ...(transition.nextStatus === 'BANNED'
              ? {
                  bannedAt: now,
                  ...(input.action === 'BAN' ? { role: CommunityMemberRole.MEMBER } : {}),
                }
              : {}),
            ...(input.action === 'UNBAN' ? { bannedAt: null, leftAt: now } : {}),
          },
        });
      }

      let membersCount = community.members_count;
      if (transition.membersDelta !== 0) {
        const updatedRows = await tx.$queryRaw<Array<{ members_count: number }>>`
          UPDATE communities
          SET members_count = GREATEST(0, members_count + ${transition.membersDelta}), updated_at = NOW()
          WHERE id = ${communityId}::uuid
          RETURNING members_count
        `;
        membersCount = updatedRows[0]?.members_count ?? community.members_count;
      }

      if (!transition.idempotent && input.action === 'APPROVE') {
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'community.membership.approved.v1',
            aggregateType: 'CommunityMembership',
            aggregateId: membership!.id,
            payload: {
              membershipId: membership!.id,
              communityId,
              communityName: community.name,
              communitySlug: community.slug,
              userId: targetUserId,
              decidedById: actorId,
              createdAt: now.toISOString(),
            },
            status: 'PENDING',
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorId,
          action: `COMMUNITY_MEMBERSHIP_${input.action}`,
          entity: 'CommunityMembership',
          entityId: membership!.id,
          metadata: {
            communityId,
            targetUserId,
            previousStatus: currentStatus,
            newStatus: membership!.status,
            reason: input.reason ?? null,
          },
        },
      });

      return {
        communityId,
        membership: mapMembershipRecord(membership!),
        membersCount,
      };
    });
  }

  public async setMemberDmBlocked(params: {
    communityId: string;
    targetUserId: string;
    actorId: string;
    isDmBlocked: boolean;
  }) {
    const existing = await this.prisma.communityMembership.findUnique({
      where: {
        communityId_userId: { communityId: params.communityId, userId: params.targetUserId },
      },
    });
    if (!existing) {
      throw new CommunityNotFoundError('Community membership not found.');
    }
    const updated = await this.prisma.communityMembership.update({
      where: { id: existing.id },
      data: {
        isDmBlocked: params.isDmBlocked,
        decidedById: params.actorId,
      },
    });
    return mapMembershipRecord(updated);
  }

  public async listMemberships(communityId: string, query: CommunityMemberListQuery) {
    const limit = Math.max(1, Math.min(query.limit ?? 20, 50));

    let cursorClause: Prisma.CommunityMembershipWhereInput | undefined;
    if (query.cursor) {
      const decoded = decodeTimestampUuidCursor(query.cursor);
      if (!decoded) throw new InvalidCommunityCursorError();
      cursorClause = {
        OR: [
          { createdAt: { lt: decoded.createdAt } },
          { createdAt: decoded.createdAt, id: { lt: decoded.id } },
        ],
      };
    }

    const where: Prisma.CommunityMembershipWhereInput = {
      communityId,
      status: (query.status as CommunityMemberStatus | undefined) ?? CommunityMemberStatus.ACTIVE,
      ...(query.role ? { role: query.role } : {}),
      ...(cursorClause ? cursorClause : {}),
    };

    const rows = await this.prisma.communityMembership.findMany({
      where,
      take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        user: { select: AUTHOR_USER_SELECT },
      },
    });

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced[sliced.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeTimestampUuidCursor(last.createdAt, last.id, 'community-members')
        : null;
    const total = query.includeTotal
      ? await this.prisma.communityMembership.count({ where })
      : null;

    return {
      items: sliced.map(mapCommunityMemberItem),
      nextCursor,
      hasMore,
      total,
    };
  }

  // ==============================================================================
  // Preserved Legacy City Hub Following (Subscriptions)
  // ==============================================================================

  public async followHub(userId: string, rawCity: string) {
    const { displayCity } = normalizeCityName(rawCity);
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityHubFollow.findFirst({
        where: { userId, city: { equals: displayCity, mode: 'insensitive' } },
      });

      if (!existing) {
        await tx.communityHubFollow.create({
          data: {
            id: generateUuidV7(),
            userId,
            city: displayCity,
          },
        });
      }

      const totalFollowers = await tx.communityHubFollow.count({
        where: { city: { equals: displayCity, mode: 'insensitive' } },
      });

      return {
        city: existing?.city || displayCity,
        isFollowing: true,
        totalFollowers,
      };
    });
  }

  public async unfollowHub(userId: string, rawCity: string) {
    const { displayCity } = normalizeCityName(rawCity);
    return await this.prisma.$transaction(async (tx) => {
      const existing = await tx.communityHubFollow.findFirst({
        where: { userId, city: { equals: displayCity, mode: 'insensitive' } },
      });

      if (existing) {
        await tx.communityHubFollow.delete({ where: { id: existing.id } });
      }

      const totalFollowers = await tx.communityHubFollow.count({
        where: { city: { equals: displayCity, mode: 'insensitive' } },
      });

      return {
        city: existing?.city || displayCity,
        isFollowing: false,
        totalFollowers,
      };
    });
  }

  public async getUserFollowedHubs(userId: string) {
    const follows = await this.prisma.communityHubFollow.findMany({
      where: { userId },
      select: { city: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      cities: follows.map((f) => f.city),
    };
  }
}
