import {
  getPrismaClient,
  type MediaAsset,
  type MediaAssetStatus,
  type MediaProcessingStage,
  type Prisma,
} from '@creatorconnect/database';

export type MediaAssetWithParents = Prisma.MediaAssetGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        status: true;
        avatarMediaId: true;
        bannerMediaAssetId: true;
        creatorProfile: { select: { deletedAt: true } };
      };
    };
    portfolioMedia: {
      include: {
        portfolioItem: {
          select: {
            id: true;
            userId: true;
            visibility: true;
            deletedAt: true;
          };
        };
      };
    };
    deliverables: {
      include: {
        project: {
          select: {
            id: true;
            clientId: true;
            talentId: true;
          };
        };
      };
    };
    deliverableSubmissions: {
      include: {
        deliverable: {
          include: {
            project: {
              select: {
                id: true;
                clientId: true;
                talentId: true;
              };
            };
          };
        };
      };
    };
    disputeEvidence: {
      select: { id: true };
    };
    supportTicketMessages: {
      select: { id: true };
    };
    communitiesCover: {
      select: {
        id: true;
        status: true;
        visibility: true;
      };
    };
    communityPosts: {
      select: {
        id: true;
        communityId: true;
        deletedAt: true;
        status: true;
        community: {
          select: {
            status: true;
            visibility: true;
          };
        };
      };
    };
    messageAttachments: {
      select: {
        id: true;
        message: {
          select: {
            conversationId: true;
            deletedAt: true;
          };
        };
      };
    };
  };
}>;

export class MediaRepository {
  constructor(private prisma = getPrismaClient()) {}

  async create(data: Prisma.MediaAssetUncheckedCreateInput): Promise<MediaAsset> {
    return this.prisma.mediaAsset.create({ data });
  }

  async findById(id: string): Promise<MediaAsset | null> {
    return this.prisma.mediaAsset.findUnique({ where: { id } });
  }

  async findByIdWithParents(id: string): Promise<MediaAssetWithParents | null> {
    return this.prisma.mediaAsset.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            status: true,
            avatarMediaId: true,
            bannerMediaAssetId: true,
            creatorProfile: { select: { deletedAt: true } },
          },
        },
        portfolioMedia: {
          include: {
            portfolioItem: {
              select: {
                id: true,
                userId: true,
                visibility: true,
                deletedAt: true,
              },
            },
          },
        },
        deliverables: {
          include: {
            project: {
              select: {
                id: true,
                clientId: true,
                talentId: true,
              },
            },
          },
        },
        deliverableSubmissions: {
          include: {
            deliverable: {
              include: {
                project: {
                  select: {
                    id: true,
                    clientId: true,
                    talentId: true,
                  },
                },
              },
            },
          },
        },
        disputeEvidence: {
          select: { id: true },
        },
        supportTicketMessages: {
          select: { id: true },
        },
        communitiesCover: {
          select: {
            id: true,
            status: true,
            visibility: true,
          },
        },
        communityPosts: {
          select: {
            id: true,
            communityId: true,
            deletedAt: true,
            status: true,
            community: {
              select: {
                status: true,
                visibility: true,
              },
            },
          },
        },
        messageAttachments: {
          select: {
            id: true,
            message: {
              select: {
                conversationId: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });
  }

  async findByStorageKey(storageKey: string): Promise<MediaAsset | null> {
    return this.prisma.mediaAsset.findUnique({ where: { storageKey } });
  }

  async countPendingByUser(userId: string): Promise<number> {
    return this.prisma.mediaAsset.count({
      where: {
        userId,
        status: { in: ['QUARANTINED', 'PENDING_SCAN'] },
      },
    });
  }

  async countUserUploadsSince(userId: string, since: Date): Promise<number> {
    return this.prisma.mediaAsset.count({
      where: {
        userId,
        createdAt: { gte: since },
      },
    });
  }

  async findOwnedPortfolioItem(portfolioItemId: string) {
    return this.prisma.portfolioItem.findUnique({
      where: { id: portfolioItemId },
      select: {
        id: true,
        userId: true,
        deletedAt: true,
        _count: { select: { media: true } },
      },
    });
  }

  async updateStatusCAS(
    id: string,
    fromStatus: MediaAssetStatus,
    toStatus: MediaAssetStatus,
    processingStage?: MediaProcessingStage,
  ): Promise<number> {
    const res = await this.prisma.mediaAsset.updateMany({
      where: { id, status: fromStatus },
      data: {
        status: toStatus,
        ...(processingStage ? { processingStage } : {}),
      },
    });
    return res.count;
  }

  async update(id: string, data: Prisma.MediaAssetUpdateInput): Promise<MediaAsset> {
    return this.prisma.mediaAsset.update({ where: { id }, data });
  }

  async markDeletedAndDetachAvatar(
    assetId: string,
    userId: string,
    actorId: string,
    auditAction: string,
    auditId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Clear active avatar/banner reference ONLY if this exact asset is the current one
      await tx.user.updateMany({
        where: { id: userId, avatarMediaId: assetId },
        data: { avatarMediaId: null, avatarUrl: null },
      });
      await tx.user.updateMany({
        where: { id: userId, bannerMediaAssetId: assetId },
        data: { bannerMediaAssetId: null },
      });

      await tx.mediaAsset.update({
        where: { id: assetId },
        data: {
          status: 'DELETED',
          processingStage: 'DELETED',
          deletedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          id: auditId,
          userId: actorId,
          action: auditAction,
          entity: 'MediaAsset',
          entityId: assetId,
          metadata: { assetId },
        },
      });
    });
  }

  async createAuditEvent(
    auditId: string,
    userId: string,
    action: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        id: auditId,
        userId,
        action,
        entity: 'MediaAsset',
        entityId,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }

  async findExpiredQuarantined(now: Date, limit = 100): Promise<MediaAsset[]> {
    return this.prisma.mediaAsset.findMany({
      where: {
        status: 'QUARANTINED',
        expiresAt: { lt: now },
      },
      take: limit,
    });
  }

  /**
   * Transactionally promotes a verified PROFILE_AVATAR asset to ACTIVE and binds
   * users.avatar_media_id under a FOR UPDATE lock so older concurrent uploads cannot
   * overwrite newer avatars. Returns superseded avatar keys for post-commit cleanup.
   */
  async promoteAvatarAndBindUser(params: {
    assetId: string;
    userId: string;
    destinationKey: string;
    auditId: string;
  }): Promise<{
    asset: MediaAsset;
    supabaseAuthId: string | null;
    previousKeysToDelete: string[];
  }> {
    return this.prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          avatar_media_id: string | null;
          supabase_auth_id: string | null;
        }>
      >`SELECT id, status, avatar_media_id, supabase_auth_id FROM users WHERE id = ${params.userId}::uuid FOR UPDATE`;

      const currentUser = lockedUsers[0];
      if (!currentUser || currentUser.status !== 'ACTIVE') {
        throw new Error('Cannot promote avatar for missing or inactive user account.');
      }

      const incomingAsset = await tx.mediaAsset.findUniqueOrThrow({
        where: { id: params.assetId },
      });

      let shouldBind = true;
      const previousKeysToDelete: string[] = [];

      if (currentUser.avatar_media_id && currentUser.avatar_media_id !== params.assetId) {
        const previousAsset = await tx.mediaAsset.findUnique({
          where: { id: currentUser.avatar_media_id },
          select: {
            id: true,
            createdAt: true,
            storageKey: true,
            thumbnailKey: true,
            previewKey: true,
          },
        });
        if (previousAsset && previousAsset.createdAt > incomingAsset.createdAt) {
          // A newer avatar has already been bound; keep user pointed to newer asset.
          shouldBind = false;
        } else if (previousAsset) {
          for (const k of [
            previousAsset.storageKey,
            previousAsset.thumbnailKey,
            previousAsset.previewKey,
          ]) {
            if (k) previousKeysToDelete.push(k);
          }
          await tx.mediaAsset.update({
            where: { id: previousAsset.id },
            data: { status: 'DELETED', processingStage: 'DELETED', deletedAt: new Date() },
          });
        }
      }

      const promotedAsset = await tx.mediaAsset.update({
        where: { id: params.assetId },
        data: {
          storageKey: params.destinationKey,
          status: 'ACTIVE',
          processingStage: 'READY',
          failureReason: null,
        },
      });

      if (shouldBind) {
        await tx.user.update({
          where: { id: params.userId },
          data: {
            avatarMediaId: params.assetId,
            avatarUrl: null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          id: params.auditId,
          userId: params.userId,
          action: 'PROFILE_AVATAR_PROMOTED',
          entity: 'MediaAsset',
          entityId: params.assetId,
          metadata: {
            assetId: params.assetId,
            boundToUser: shouldBind,
          },
        },
      });

      return {
        asset: promotedAsset,
        supabaseAuthId: currentUser.supabase_auth_id,
        previousKeysToDelete,
      };
    });
  }
}

export class MediaAssetRepository extends MediaRepository {}

export const mediaRepository = new MediaRepository();
export const mediaAssetRepository = mediaRepository;
