import { getPrismaClient, type Category, type Skill, type Prisma } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';

const USER_PROFILE_MEDIA_SELECT = {
  id: true,
  status: true,
  bannerMediaAssetId: true,
  bannerMedia: {
    select: {
      id: true,
      status: true,
      storageKey: true,
      previewKey: true,
      thumbnailKey: true,
    },
  },
} as const;

export class ProfilesRepository {
  constructor(private prisma = getPrismaClient()) {}

  async findUserBannerState(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, bannerMediaAssetId: true },
    });
  }

  async findMediaAssetSummary(mediaId: string) {
    return this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
      select: { id: true, userId: true, purpose: true, status: true },
    });
  }

  // ==============================================================================
  // Creator Profile
  // ==============================================================================

  async findCreatorProfileById(id: string) {
    return this.prisma.creatorProfile.findUnique({
      where: { id },
      include: {
        categories: {
          include: { category: true },
        },
        user: { select: USER_PROFILE_MEDIA_SELECT },
      },
    });
  }

  async findCreatorProfileByUserId(userId: string) {
    return this.prisma.creatorProfile.findUnique({
      where: { userId },
      include: {
        categories: {
          include: { category: true },
        },
        user: { select: USER_PROFILE_MEDIA_SELECT },
      },
    });
  }

  async upsertCreatorProfile(
    userId: string,
    data: Prisma.CreatorProfileUpdateInput,
    createData: Prisma.CreatorProfileUncheckedCreateInput,
    categoryIds?: string[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.creatorProfile.upsert({
        where: { userId },
        update: data,
        create: createData,
      });

      if (categoryIds !== undefined) {
        await tx.creatorProfileCategory.deleteMany({
          where: { creatorProfileId: profile.id },
        });

        if (categoryIds.length > 0) {
          await tx.creatorProfileCategory.createMany({
            data: categoryIds.map((categoryId) => ({
              creatorProfileId: profile.id,
              categoryId,
            })),
          });
        }
      }

      return tx.creatorProfile.findUnique({
        where: { id: profile.id },
        include: {
          categories: { include: { category: true } },
          user: { select: USER_PROFILE_MEDIA_SELECT },
        },
      });
    });
  }

  // ==============================================================================
  // Professional Profile
  // ==============================================================================

  async findProfessionalProfileById(id: string) {
    return this.prisma.professionalProfile.findUnique({
      where: { id },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async findProfessionalProfileByUserId(userId: string) {
    return this.prisma.professionalProfile.findUnique({
      where: { userId },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async upsertProfessionalProfile(
    userId: string,
    data: Prisma.ProfessionalProfileUpdateInput,
    createData: Prisma.ProfessionalProfileUncheckedCreateInput,
  ) {
    return this.prisma.professionalProfile.upsert({
      where: { userId },
      update: data,
      create: createData,
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  // ==============================================================================
  // Brand Profile
  // ==============================================================================

  async findBrandProfileById(id: string) {
    return this.prisma.brandProfile.findUnique({
      where: { id },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async findBrandProfileByUserId(userId: string) {
    return this.prisma.brandProfile.findUnique({
      where: { userId },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async upsertBrandProfile(
    userId: string,
    data: Prisma.BrandProfileUpdateInput,
    createData: Prisma.BrandProfileUncheckedCreateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.brandProfile.upsert({
        where: { userId },
        update: data,
        create: createData,
        include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
      });

      const auditId = generateUuidV7();
      await tx.auditLog.create({
        data: {
          id: auditId,
          userId,
          action: 'BRAND_PROFILE_UPDATED',
          entity: 'BrandProfile',
          entityId: profile.id,
          metadata: {
            companyName: profile.companyName,
            industry: profile.industry,
            websiteUrl: profile.websiteUrl,
            visibility: profile.visibility,
          },
        },
      });

      return profile;
    });
  }

  async findBrandAuditLogs(userId: string) {
    return this.prisma.auditLog.findMany({
      where: { userId, entity: 'BrandProfile' },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async findCreatorProfileWithFullDetails(identifier: string) {
    let profile = await this.prisma.creatorProfile.findUnique({
      where: { id: identifier },
      include: {
        categories: { include: { category: true } },
        user: {
          include: {
            avatarMedia: {
              select: { id: true, status: true, storageKey: true },
            },
            bannerMedia: {
              select: { id: true, status: true, storageKey: true, previewKey: true },
            },
            userSkills: { include: { skill: true } },
            portfolioItems: {
              where: { deletedAt: null, visibility: 'PUBLIC' },
              include: {
                media: {
                  include: { mediaAsset: true },
                  orderBy: { displayOrder: 'asc' },
                },
              },
              orderBy: { displayOrder: 'asc' },
            },
          },
        },
      },
    });

    if (!profile) {
      profile = await this.prisma.creatorProfile.findUnique({
        where: { userId: identifier },
        include: {
          categories: { include: { category: true } },
          user: {
            include: {
              avatarMedia: {
                select: { id: true, status: true, storageKey: true },
              },
              bannerMedia: {
                select: { id: true, status: true, storageKey: true, previewKey: true },
              },
              userSkills: { include: { skill: true } },
              portfolioItems: {
                where: { deletedAt: null, visibility: 'PUBLIC' },
                include: {
                  media: {
                    include: { mediaAsset: true },
                    orderBy: { displayOrder: 'asc' },
                  },
                },
                orderBy: { displayOrder: 'asc' },
              },
            },
          },
        },
      });
    }

    return profile;
  }

  async findBrandProfileWithDetails(identifier: string) {
    const brandUserInclude = {
      user: {
        include: {
          avatarMedia: {
            select: { id: true, status: true, storageKey: true },
          },
          bannerMedia: {
            select: { id: true, status: true, storageKey: true, previewKey: true },
          },
        },
      },
    };
    let profile = await this.prisma.brandProfile.findUnique({
      where: { id: identifier },
      include: brandUserInclude,
    });
    if (!profile) {
      profile = await this.prisma.brandProfile.findUnique({
        where: { userId: identifier },
        include: brandUserInclude,
      });
    }
    return profile;
  }

  // ==============================================================================
  // Podcaster Profile
  // ==============================================================================

  async findPodcasterProfileById(id: string) {
    return this.prisma.podcasterProfile.findUnique({
      where: { id },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async findPodcasterProfileByUserId(userId: string) {
    return this.prisma.podcasterProfile.findUnique({
      where: { userId },
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  async upsertPodcasterProfile(
    userId: string,
    data: Prisma.PodcasterProfileUpdateInput,
    createData: Prisma.PodcasterProfileUncheckedCreateInput,
  ) {
    return this.prisma.podcasterProfile.upsert({
      where: { userId },
      update: data,
      create: createData,
      include: { user: { select: USER_PROFILE_MEDIA_SELECT } },
    });
  }

  // ==============================================================================
  // User Skills & Taxonomy
  // ==============================================================================

  async findUserSkills(userId: string) {
    return this.prisma.userSkill.findMany({
      where: { userId },
      include: { skill: true },
    });
  }

  async replaceUserSkills(
    userId: string,
    skills: Array<{ id: string; skillId: string; proficiency: any }>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.userSkill.deleteMany({ where: { userId } });
      if (skills.length > 0) {
        await tx.userSkill.createMany({
          data: skills.map((s) => ({
            id: s.id,
            userId,
            skillId: s.skillId,
            proficiency: s.proficiency,
          })),
        });
      }
      return tx.userSkill.findMany({
        where: { userId },
        include: { skill: true },
      });
    });
  }

  async findActiveCategoriesByIds(ids: string[]): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: { id: { in: ids }, isActive: true },
    });
  }

  async findActiveSkillsByIds(ids: string[]): Promise<Skill[]> {
    return this.prisma.skill.findMany({
      where: { id: { in: ids }, isActive: true },
    });
  }

  async findAllActiveCategories(): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  async findAllActiveSkills(): Promise<Skill[]> {
    return this.prisma.skill.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }
}

export const profilesRepository = new ProfilesRepository();
