import {
  type PrismaClient,
  RoleType,
  UserStatus,
  ProfileVisibility,
  ReviewStatus,
  getPrismaClient,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  AddAdminTagInput,
  AdminAuditNote,
  AdminInternalTag,
  AdminUserDetailsResponse,
  AdminUserListItem,
  AdminUserListQuery,
  AdminUserListResponse,
  AdminUserProfileTabData,
  AdminUserRolesTabResponse,
  AdminUserTabKey,
  AppendAdminNoteInput,
  BulkUserActionInput,
  InviteUserInput,
  PermanentBanInput,
  SendAdminDirectMessageInput,
  SuspendUserInput,
  ToggleVisibilityInput,
  UpdateUserRolesInput,
} from '@creatorconnect/contracts';
import { userRepository, type IUserRepository } from '../../../repositories/user.repository.js';
import { BadRequestError, NotFoundError } from '../../../errors/app-error.js';
import { redisCache } from '../../../services/redis-cache.js';
import { mediaService, MediaService } from '../../media/media.service.js';
import { sanitizeAuditMetadata } from '../audit/audit-sanitizer.js';
import {
  AdminUsersRepository,
  ROLE_FILTER_MAP,
  type EnrichedUserRecord,
  extractSocialProfileFields,
} from './admin-users.repository.js';
import { UserTabAggregator, type TabLoaderResult } from './admin-users.tab-aggregator.js';

const PRESIGNED_AVATAR_TTL_SECONDS = 900;
const TALENT_ROLES = new Set<RoleType>([
  RoleType.CREATOR,
  RoleType.PROFESSIONAL,
  RoleType.PODCASTER,
]);

export class AdminUsersService {
  private readonly prisma: PrismaClient;
  private readonly userRepo: IUserRepository;
  private readonly adminUsersRepo: AdminUsersRepository;
  private readonly tabAggregator: UserTabAggregator;
  private readonly mediaSvc: MediaService;

  constructor(
    prismaClient?: PrismaClient,
    repo?: IUserRepository,
    mediaSvcInstance?: MediaService,
  ) {
    this.prisma = prismaClient || getPrismaClient();
    this.userRepo = repo || userRepository;
    this.mediaSvc = mediaSvcInstance || mediaService;
    this.adminUsersRepo = new AdminUsersRepository(this.prisma);
    this.tabAggregator = new UserTabAggregator(this.prisma, this.mediaSvc);
  }

  private async resolveAvatarUrl(enriched: EnrichedUserRecord): Promise<string | null> {
    const key = enriched.user.avatarMedia?.storageKey;
    if (key) {
      try {
        return await this.mediaSvc.getSignedReadUrl(key, PRESIGNED_AVATAR_TTL_SECONDS, true);
      } catch {
        return enriched.user.avatarUrl ?? null;
      }
    }
    return enriched.user.avatarUrl ?? null;
  }

  public async listUsers(query: AdminUserListQuery): Promise<AdminUserListResponse> {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const { total, items, facets } = await this.adminUsersRepo.findPaginated(query);

    const mapped = await Promise.all(
      items.map(async (item) => {
        const avatarUrl = await this.resolveAvatarUrl(item);
        return this.adminUsersRepo.mapToListItem(item, avatarUrl);
      }),
    );

    const totalPages = Math.ceil(total / limit) || 1;
    return {
      items: mapped,
      total,
      page,
      limit,
      totalPages,
      nextCursor: page < totalPages ? String(page + 1) : null,
      facets,
    };
  }

  public async getUserDetails(
    userId: string,
    actorAdminId?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserDetailsResponse> {
    const enriched = await this.adminUsersRepo.findEnrichedById(userId);
    if (!enriched) {
      throw new NotFoundError(`User not found: ${userId}`);
    }

    const u = enriched.user;
    const totalReviews = u._count?.reviewsReceived || 0;
    const averageRating =
      totalReviews > 0
        ? Number(
            (
              (u.reviewsReceived ?? []).reduce((acc: number, r: any) => acc + r.rating, 0) /
              totalReviews
            ).toFixed(2),
          )
        : 0;

    const [financialAggregate, auditLogs, profileTab, avatarUrl] = await Promise.all([
      this.prisma.paymentIntent.aggregate({
        where: {
          status: 'SUCCEEDED',
          OR: [{ clientId: userId }, { project: { talentId: userId } }],
        },
        _sum: { amount: true },
      }),
      this.prisma.auditLog.findMany({
        where: { OR: [{ entityId: userId }, { userId }] },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: {
          action: true,
          entity: true,
          createdAt: true,
          metadata: true,
        },
      }),
      this.tabAggregator.loadProfileTab(enriched),
      this.resolveAvatarUrl(enriched),
    ]);

    if (actorAdminId) {
      await this.prisma.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: actorAdminId,
          action: 'ADMIN_USER_DETAIL_VIEWED',
          entity: 'User',
          entityId: userId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: { targetUserId: userId },
        },
      });
    }

    const userItem = this.adminUsersRepo.mapToListItem(enriched, avatarUrl);

    return {
      user: userItem,
      profile:
        u.creatorProfile || u.professionalProfile || u.brandProfile || u.podcasterProfile || null,
      profileTab,
      activityTimeline: auditLogs.map((l) => ({
        action: l.action,
        entity: l.entity,
        createdAt: l.createdAt.toISOString(),
        metadata: sanitizeAuditMetadata(l.metadata),
      })),
      stats: {
        projectsCount: (u._count?.clientProjects || 0) + (u._count?.talentProjects || 0),
        reviewsCount: totalReviews,
        averageRating,
        lifetimeSpendOrEarningsMinor: (financialAggregate._sum?.amount || 0).toString(),
      },
    };
  }

  public async getUserTab(userId: string, tab: AdminUserTabKey): Promise<TabLoaderResult> {
    const enriched = await this.adminUsersRepo.findEnrichedById(userId);
    if (!enriched) {
      throw new NotFoundError(`User not found: ${userId}`);
    }
    return await this.tabAggregator.loadTab(tab, enriched);
  }

  public async suspendUser(
    targetUserId: string,
    inputOrReason: SuspendUserInput | string,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserListItem> {
    const input: SuspendUserInput =
      typeof inputOrReason === 'string' ? { reason: inputOrReason } : inputOrReason;

    const existing = await this.adminUsersRepo.findEnrichedById(targetUserId);
    if (!existing) {
      throw new NotFoundError(`User not found: ${targetUserId}`);
    }

    if (input.confirmUsername && input.confirmUsername.trim().length > 0) {
      const candidate = input.confirmUsername.trim().toLowerCase();
      const social = extractSocialProfileFields(existing.user);
      const displayName = [existing.user.firstName, existing.user.lastName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const handleBare = social.handle.replace(/^@/, '').toLowerCase();
      const allowedMatches = new Set(
        [
          existing.user.email.toLowerCase(),
          social.handle.toLowerCase(),
          handleBare,
          displayName,
        ].filter(Boolean),
      );
      if (!allowedMatches.has(candidate)) {
        throw new BadRequestError(
          'Confirmation username or handle does not match the target user.',
        );
      }
    }

    const previousStatus = existing.user.status;
    await this.userRepo.updateStatus(
      targetUserId,
      UserStatus.SUSPENDED,
      adminUserId,
      ipAddress,
      userAgent,
    );

    const isIndefinite = Boolean(input.indefinite) || input.durationDays === null;
    const expiresAt =
      !isIndefinite && input.durationDays
        ? new Date(Date.now() + input.durationDays * 86_400_000)
        : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.moderationAction.create({
        data: {
          id: generateUuidV7(),
          moderatorId: adminUserId,
          targetUserId,
          actionType: 'SUSPEND',
          reason: input.notes ? `${input.reason}: ${input.notes}` : input.reason,
          expiresAt,
        },
      });

      if (input.notifyUser) {
        await tx.notification.create({
          data: {
            id: generateUuidV7(),
            userId: targetUserId,
            type: 'SYSTEM_ANNOUNCEMENT',
            title: 'Account Suspended',
            body: `Your CreatorConnect account has been suspended. Reason: ${input.reason}`,
            data: {
              action: 'SUSPENDED',
              reason: input.reason,
              expiresAt: expiresAt ? expiresAt.toISOString() : null,
            },
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: 'ADMIN_USER_SUSPENDED',
          entity: 'User',
          entityId: targetUserId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            targetUserId,
            reason: input.reason,
            notes: input.notes ?? null,
            durationDays: isIndefinite ? null : (input.durationDays ?? null),
            expiresAt: expiresAt ? expiresAt.toISOString() : null,
            notifyUser: Boolean(input.notifyUser),
            previousState: { status: previousStatus },
            newState: { status: 'SUSPENDED' },
          },
        },
      });
    });

    await redisCache.invalidateUser(targetUserId, existing.user.supabaseAuthId);
    return await this.getUserItem(targetUserId);
  }

  public async reactivateUser(
    targetUserId: string,
    reason: string,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserListItem> {
    const existing = await this.adminUsersRepo.findEnrichedById(targetUserId);
    if (!existing) {
      throw new NotFoundError(`User not found: ${targetUserId}`);
    }

    const previousStatus = existing.user.status;
    await this.userRepo.updateStatus(
      targetUserId,
      UserStatus.ACTIVE,
      adminUserId,
      ipAddress,
      userAgent,
    );

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: 'ADMIN_USER_REACTIVATED',
        entity: 'User',
        entityId: targetUserId,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        metadata: {
          targetUserId,
          reason,
          previousState: { status: previousStatus },
          newState: { status: 'ACTIVE' },
        },
      },
    });

    await redisCache.invalidateUser(targetUserId, existing.user.supabaseAuthId);
    return await this.getUserItem(targetUserId);
  }

  public async banUser(
    targetUserId: string,
    input: PermanentBanInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserListItem> {
    const trimmedReason = input.reason.trim();
    if (trimmedReason.length < 20) {
      throw new BadRequestError('Permanent ban reason must be at least 20 characters.');
    }

    const existing = await this.adminUsersRepo.findEnrichedById(targetUserId);
    if (!existing) {
      throw new NotFoundError(`User not found: ${targetUserId}`);
    }

    const u = existing.user;
    const displayName =
      [u.firstName, u.lastName].filter(Boolean).join(' ') || u.brandProfile?.companyName || u.email;
    const phrase = input.confirmPhrase.trim();
    const expectedPhrases = new Set([
      `BAN ${displayName}`.toUpperCase(),
      `BAN ${u.email}`.toUpperCase(),
    ]);
    if (!expectedPhrases.has(phrase.toUpperCase())) {
      throw new BadRequestError(`Confirmation phrase must match "BAN ${displayName}".`);
    }

    const previousStatus = u.status;
    await this.userRepo.updateStatus(
      targetUserId,
      UserStatus.SUSPENDED,
      adminUserId,
      ipAddress,
      userAgent,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.moderationAction.create({
        data: {
          id: generateUuidV7(),
          moderatorId: adminUserId,
          targetUserId,
          actionType: 'BAN',
          reason: trimmedReason,
          expiresAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: 'ADMIN_USER_BANNED',
          entity: 'User',
          entityId: targetUserId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            targetUserId,
            reason: trimmedReason,
            previousState: { status: previousStatus, isBanned: existing.isBanned },
            newState: { status: 'SUSPENDED', isBanned: true },
          },
        },
      });
    });

    await redisCache.invalidateUser(targetUserId, u.supabaseAuthId);
    return await this.getUserItem(targetUserId);
  }

  public async addRole(
    targetUserId: string,
    input: UpdateUserRolesInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserRolesTabResponse> {
    const resolvedRole = ROLE_FILTER_MAP[input.role];
    if (!resolvedRole || resolvedRole === RoleType.ADMIN) {
      throw new BadRequestError(`Invalid assignable platform role: ${input.role}`);
    }

    const existing = await this.adminUsersRepo.findEnrichedById(targetUserId);
    if (!existing) {
      throw new NotFoundError(`User not found: ${targetUserId}`);
    }

    const currentRoles: RoleType[] = existing.user.userRoles.map((ur: any) => ur.role.name);
    const hasBrand = currentRoles.includes(RoleType.BRAND);
    const hasTalent = currentRoles.some((r) => TALENT_ROLES.has(r));

    if (resolvedRole === RoleType.BRAND && hasTalent) {
      throw new BadRequestError(
        'Business rule violation: Brand (BRAND) role cannot be added to a Creator, Production Pro, or Podcaster account.',
      );
    }
    if (TALENT_ROLES.has(resolvedRole) && hasBrand) {
      throw new BadRequestError(
        'Business rule violation: Creator, Production Pro, or Podcaster roles cannot be merged into an existing Brand account.',
      );
    }

    if (!currentRoles.includes(resolvedRole)) {
      await this.prisma.$transaction(async (tx) => {
        const roleRow = await tx.role.upsert({
          where: { name: resolvedRole },
          update: {},
          create: { id: generateUuidV7(), name: resolvedRole, description: resolvedRole },
        });
        await tx.userRole.create({
          data: {
            id: generateUuidV7(),
            userId: targetUserId,
            roleId: roleRow.id,
          },
        });
        await tx.auditLog.create({
          data: {
            id: generateUuidV7(),
            userId: adminUserId,
            action: 'ADMIN_USER_ROLE_ADDED',
            entity: 'User',
            entityId: targetUserId,
            ipAddress: ipAddress ?? null,
            userAgent: userAgent ?? null,
            metadata: {
              targetUserId,
              addedRole: resolvedRole,
              reason: input.reason ?? 'Administrative multi-role assignment',
              previousState: { roles: currentRoles },
              newState: { roles: [...currentRoles, resolvedRole] },
            },
          },
        });
      });

      await redisCache.invalidateUser(targetUserId, existing.user.supabaseAuthId);
    }

    const updated = await this.adminUsersRepo.findEnrichedById(targetUserId);
    return await this.tabAggregator.loadRolesTab(updated!);
  }

  public async removeRole(
    targetUserId: string,
    rawRole: string,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserRolesTabResponse> {
    const resolvedRole = ROLE_FILTER_MAP[rawRole.toUpperCase()];
    if (!resolvedRole || resolvedRole === RoleType.ADMIN) {
      throw new BadRequestError(`Cannot remove role '${rawRole}' via user directory.`);
    }

    const existing = await this.adminUsersRepo.findEnrichedById(targetUserId);
    if (!existing) {
      throw new NotFoundError(`User not found: ${targetUserId}`);
    }

    const userRoles = existing.user.userRoles as Array<{
      id: string;
      role: { id: string; name: RoleType };
    }>;
    if (userRoles.length <= 1) {
      throw new BadRequestError(
        'Cannot remove the user’s primary or sole remaining platform role.',
      );
    }

    const targetAssignment = userRoles.find((ur) => ur.role.name === resolvedRole);
    if (!targetAssignment) {
      throw new NotFoundError(`User does not hold role ${resolvedRole}.`);
    }

    const currentRoles = userRoles.map((ur) => ur.role.name);
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.delete({ where: { id: targetAssignment.id } });
      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: 'ADMIN_USER_ROLE_REMOVED',
          entity: 'User',
          entityId: targetUserId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            targetUserId,
            removedRole: resolvedRole,
            previousState: { roles: currentRoles },
            newState: { roles: currentRoles.filter((r) => r !== resolvedRole) },
          },
        },
      });
    });

    await redisCache.invalidateUser(targetUserId, existing.user.supabaseAuthId);
    const updated = await this.adminUsersRepo.findEnrichedById(targetUserId);
    return await this.tabAggregator.loadRolesTab(updated!);
  }

  public async addAdminTag(
    targetUserId: string,
    input: AddAdminTagInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminInternalTag[]> {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundError(`User not found: ${targetUserId}`);

    const cleanTag = input.tag.trim();
    if (!cleanTag) throw new BadRequestError('Tag label cannot be empty.');

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: 'ADMIN_USER_TAG_ADDED',
        entity: 'User',
        entityId: targetUserId,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        metadata: {
          tag: cleanTag,
          color: input.color ?? 'amber',
        },
      },
    });

    const refreshed = await this.adminUsersRepo.findEnrichedById(targetUserId);
    return refreshed?.adminTags ?? [];
  }

  public async appendAdminNote(
    targetUserId: string,
    input: AppendAdminNoteInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminAuditNote[]> {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundError(`User not found: ${targetUserId}`);

    const cleanNote = input.note.trim();
    if (cleanNote.length < 3)
      throw new BadRequestError('Admin note must be at least 3 characters.');

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: 'ADMIN_USER_NOTE',
        entity: 'User',
        entityId: targetUserId,
        ipAddress: ipAddress ?? null,
        userAgent: userAgent ?? null,
        metadata: {
          targetUserId,
          note: cleanNote,
        },
      },
    });

    const enriched = await this.adminUsersRepo.findEnrichedById(targetUserId);
    const profileTab: AdminUserProfileTabData = await this.tabAggregator.loadProfileTab(enriched!);
    return profileTab.adminNotes;
  }

  public async sendDirectMessage(
    targetUserId: string,
    input: SendAdminDirectMessageInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ delivered: boolean; notificationId: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundError(`User not found: ${targetUserId}`);

    const notificationId = generateUuidV7();
    await this.prisma.$transaction(async (tx) => {
      await tx.notification.create({
        data: {
          id: notificationId,
          userId: targetUserId,
          type: 'SYSTEM_ANNOUNCEMENT',
          title: input.subject.trim(),
          body: input.message.trim(),
          data: { source: 'ADMIN_DIRECT_MESSAGE', sentByAdminId: adminUserId },
        },
      });
      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: 'ADMIN_USER_DIRECT_MESSAGE',
          entity: 'User',
          entityId: targetUserId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            notificationId,
            subject: input.subject.trim(),
          },
        },
      });
    });

    return { delivered: true, notificationId };
  }

  public async togglePortfolioVisibility(
    targetUserId: string,
    portfolioItemId: string,
    input: ToggleVisibilityInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ id: string; visibility: string }> {
    const item = await this.prisma.portfolioItem.findFirst({
      where: { id: portfolioItemId, userId: targetUserId, deletedAt: null },
    });
    if (!item) throw new NotFoundError(`Portfolio item not found: ${portfolioItemId}`);

    const nextVisibility = input.hidden ? ProfileVisibility.PRIVATE : ProfileVisibility.PUBLIC;
    await this.prisma.$transaction(async (tx) => {
      await tx.portfolioItem.update({
        where: { id: item.id },
        data: { visibility: nextVisibility },
      });
      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: input.hidden ? 'ADMIN_PORTFOLIO_HIDDEN' : 'ADMIN_PORTFOLIO_RESTORED',
          entity: 'PortfolioItem',
          entityId: item.id,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            targetUserId,
            previousState: { visibility: item.visibility },
            newState: { visibility: nextVisibility },
            reason: input.reason ?? 'Administrative portfolio moderation',
          },
        },
      });
    });

    return { id: item.id, visibility: nextVisibility };
  }

  public async toggleReviewVisibility(
    targetUserId: string,
    reviewId: string,
    input: ToggleVisibilityInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ id: string; status: string }> {
    const review = await this.prisma.review.findFirst({
      where: { id: reviewId, revieweeId: targetUserId },
    });
    if (!review) throw new NotFoundError(`Review not found: ${reviewId}`);

    const nextStatus = input.hidden ? ReviewStatus.HIDDEN : ReviewStatus.PUBLISHED;
    await this.prisma.$transaction(async (tx) => {
      await tx.review.update({
        where: { id: review.id },
        data: { status: nextStatus },
      });
      await tx.reviewModerationAudit.create({
        data: {
          id: generateUuidV7(),
          reviewId: review.id,
          moderatorId: adminUserId,
          actionType: input.hidden ? 'HIDE' : 'RESTORE',
          fromStatus: review.status,
          toStatus: nextStatus,
          reason: input.reason ?? 'Administrative review visibility toggle',
        },
      });
      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: input.hidden ? 'ADMIN_REVIEW_HIDDEN' : 'ADMIN_REVIEW_RESTORED',
          entity: 'Review',
          entityId: review.id,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            targetUserId,
            previousState: { status: review.status },
            newState: { status: nextStatus },
          },
        },
      });
    });

    return { id: review.id, status: nextStatus };
  }

  public async inviteUser(
    input: InviteUserInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<AdminUserListItem> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new BadRequestError(`A user with email '${normalizedEmail}' already exists.`);
    }

    const mappedRole = ROLE_FILTER_MAP[input.role] ?? RoleType.CREATOR;
    const parts = input.fullName.trim().split(/\s+/);
    const firstName = parts[0] || input.fullName.trim();
    const lastName = parts.slice(1).join(' ') || null;
    const userId = generateUuidV7();
    const emailLocal = normalizedEmail.split('@')[0] || 'member';
    const [city, state] = (input.cityState || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    await this.prisma.$transaction(async (tx) => {
      const roleRow = await tx.role.upsert({
        where: { name: mappedRole },
        update: {},
        create: { id: generateUuidV7(), name: mappedRole, description: mappedRole },
      });

      await tx.user.create({
        data: {
          id: userId,
          supabaseAuthId: `invited_${userId}`,
          email: normalizedEmail,
          firstName,
          lastName,
          status: UserStatus.ACTIVE,
        },
      });

      await tx.userRole.create({
        data: { id: generateUuidV7(), userId, roleId: roleRow.id },
      });

      const socialMeta: Record<string, unknown> = {
        handle: `@${emailLocal.replace(/[^a-zA-Z0-9._]/g, '_')}`,
        ...(input.phone?.trim() ? { phone: input.phone.trim() } : {}),
        ...(state ? { state } : {}),
      };

      if (mappedRole === RoleType.BRAND) {
        await tx.brandProfile.create({
          data: {
            id: generateUuidV7(),
            userId,
            companyName: input.fullName.trim(),
          },
        });
      } else if (mappedRole === RoleType.PODCASTER) {
        await tx.podcasterProfile.create({
          data: {
            id: generateUuidV7(),
            userId,
            podcastName: input.fullName.trim(),
          },
        });
      } else if (mappedRole === RoleType.PROFESSIONAL) {
        await tx.professionalProfile.create({
          data: {
            id: generateUuidV7(),
            userId,
            locationCity: city ?? null,
          },
        });
      } else {
        await tx.creatorProfile.create({
          data: {
            id: generateUuidV7(),
            userId,
            locationCity: city ?? null,
            socialLinks: socialMeta as object,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: adminUserId,
          action: 'ADMIN_USER_INVITED',
          entity: 'User',
          entityId: userId,
          ipAddress: ipAddress ?? null,
          userAgent: userAgent ?? null,
          metadata: {
            invitedEmail: normalizedEmail,
            role: mappedRole,
          },
        },
      });
    });

    return await this.getUserItem(userId);
  }

  public async bulkAction(
    input: BulkUserActionInput,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ processed: number; action: string }> {
    let processed = 0;

    if (input.action === 'SUSPEND') {
      const reason = input.reason?.trim() || 'Bulk administrative suspension';
      for (const uid of input.userIds) {
        await this.suspendUser(
          uid,
          { reason, durationDays: input.durationDays ?? 7, notifyUser: true },
          adminUserId,
          ipAddress,
          userAgent,
        );
        processed++;
      }
    } else if (input.action === 'TAG') {
      const tag = input.tag?.trim();
      if (!tag) throw new BadRequestError('Tag label is required for bulk tagging.');
      for (const uid of input.userIds) {
        await this.addAdminTag(uid, { tag }, adminUserId, ipAddress, userAgent);
        processed++;
      }
    } else if (input.action === 'NOTIFY') {
      const subject = input.subject?.trim();
      const message = input.message?.trim();
      if (!subject || !message) {
        throw new BadRequestError('Subject and message are required for bulk notifications.');
      }
      for (const uid of input.userIds) {
        await this.sendDirectMessage(uid, { subject, message }, adminUserId, ipAddress, userAgent);
        processed++;
      }
    }

    return { processed, action: input.action };
  }

  public async getUserActivity(userId: string, limit = 50): Promise<any[]> {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        OR: [{ entityId: userId }, { userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
    });

    return logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      action: l.action,
      entity: l.entity,
      entityId: l.entityId,
      ipAddress: l.ipAddress,
      userAgent: l.userAgent,
      metadata: sanitizeAuditMetadata(l.metadata),
      createdAt: l.createdAt.toISOString(),
    }));
  }

  private async getUserItem(userId: string): Promise<AdminUserListItem> {
    const enriched = await this.adminUsersRepo.findEnrichedById(userId);
    if (!enriched) {
      throw new NotFoundError(`User not found: ${userId}`);
    }
    const avatarUrl = await this.resolveAvatarUrl(enriched);
    return this.adminUsersRepo.mapToListItem(enriched, avatarUrl);
  }
}

export const adminUsersService = new AdminUsersService();
