import { generateUuidV7 } from '@creatorconnect/utils';
import { getPrismaClient } from '@creatorconnect/database';
import type {
  UpdateCreatorProfileInput,
  CreatorProfileResponse,
  UpdateProfessionalProfileInput,
  ProfessionalProfileResponse,
  UpdateBrandProfileInput,
  BrandProfileResponse,
  UpdatePodcasterProfileInput,
  PodcasterProfileResponse,
  UpdateUserSkillsInput,
  UserSkillResponse,
  CategoryResponse,
  SkillResponse,
  PublicCreatorProfileResponse,
  PublicBrandProfileResponse,
  ProfileCompletionBreakdown,
  BrandAuditLogResponse,
  CompleteMediaUploadInput,
  DeleteProfileBannerResponse,
  InitiateMediaUploadResponse,
  InitiateProfileBannerUploadInput,
  MediaAssetResponse,
} from '@creatorconnect/contracts';
import { profilesRepository, ProfilesRepository } from './profiles.repository.js';
import { mediaService, MediaService } from '../media/media.service.js';
import { sanitizeAuditMetadata } from '../admin/audit/audit-sanitizer.js';
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  AuthInsufficientRoleError,
  InactiveTaxonomyError,
} from '../../errors/app-error.js';

export class ProfilesService {
  constructor(
    private repo: ProfilesRepository = profilesRepository,
    private mediaSvc: MediaService = mediaService,
    private prisma = getPrismaClient(),
  ) {}

  // ==============================================================================
  // Creator Profile
  // ==============================================================================

  async getCreatorProfile(
    idOrUserId: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<CreatorProfileResponse> {
    let profile: Awaited<ReturnType<ProfilesRepository['findCreatorProfileById']>> | null =
      await this.repo.findCreatorProfileById(idOrUserId);
    if (!profile) {
      profile = await this.repo.findCreatorProfileByUserId(idOrUserId);
    }

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Creator profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new ForbiddenError('This creator profile is private.');
    }

    return this.mapCreatorProfile(profile);
  }

  async getMyCreatorProfile(userId: string): Promise<CreatorProfileResponse> {
    const profile = await this.repo.findCreatorProfileByUserId(userId);
    if (!profile || profile.deletedAt) {
      throw new NotFoundError('Creator profile not found.');
    }
    return this.mapCreatorProfile(profile);
  }

  async getCreatorProfileCompletion(userId: string): Promise<ProfileCompletionBreakdown> {
    const profile = await this.repo.findCreatorProfileByUserId(userId);
    const userSkills = await this.repo.findUserSkills(userId);

    const hasTagline = Boolean(profile?.tagline?.trim());
    const hasBio = Boolean(profile?.bio && profile.bio.trim().length >= 20);
    const hasLocation = Boolean(profile?.locationCountry && profile?.locationCity);
    const hasRate =
      profile?.startingRate !== null &&
      profile?.startingRate !== undefined &&
      profile.startingRate > 0;
    const hasCategories = Boolean(profile?.categories && profile.categories.length > 0);
    const hasSkills = userSkills.length > 0;
    const hasSocialLinks = Boolean(
      profile?.socialLinks && Array.isArray(profile.socialLinks) && profile.socialLinks.length > 0,
    );

    const sections = [
      {
        section: 'tagline',
        weight: 15,
        isComplete: hasTagline,
        description: 'Concise professional headline summarizing your creator niche.',
      },
      {
        section: 'bio',
        weight: 20,
        isComplete: hasBio,
        description:
          'Comprehensive biography detailing your content focus and creative philosophy.',
      },
      {
        section: 'location',
        weight: 15,
        isComplete: hasLocation,
        description: 'Country and city to qualify for localized brand campaigns.',
      },
      {
        section: 'rates',
        weight: 15,
        isComplete: hasRate,
        description: 'Base starting rate and currency for transparent deal scoping.',
      },
      {
        section: 'categories',
        weight: 15,
        isComplete: hasCategories,
        description: 'Taxonomy categories to surface your profile in relevant discovery queries.',
      },
      {
        section: 'skills',
        weight: 10,
        isComplete: hasSkills,
        description: 'Verified skills and proficiencies attached to your talent profile.',
      },
      {
        section: 'socialLinks',
        weight: 10,
        isComplete: hasSocialLinks,
        description: 'External public channels and social proof links.',
      },
    ];

    const completedSections: string[] = [];
    const missingSections: string[] = [];
    let completionScore = 0;

    for (const sec of sections) {
      if (sec.isComplete) {
        completedSections.push(sec.section);
        completionScore += sec.weight;
      } else {
        missingSections.push(sec.section);
      }
    }

    const validationTips: string[] = [];
    if (!hasTagline)
      validationTips.push('Add a compelling tagline to grab attention in creator search results.');
    if (!hasBio)
      validationTips.push(
        'Write a detailed biography of at least 20 characters describing your audience and style.',
      );
    if (!hasLocation)
      validationTips.push(
        'Specify your city and country so brands can discover you for local shoots.',
      );
    if (!hasRate)
      validationTips.push(
        'Set a starting rate in INR to attract serious brand sponsors and fast-track hiring.',
      );
    if (!hasCategories)
      validationTips.push('Select at least one taxonomy category to appear in discovery filters.');
    if (!hasSkills)
      validationTips.push(
        'Add skills with your proficiency level to qualify for specialized production gigs.',
      );
    if (!hasSocialLinks)
      validationTips.push(
        'Connect your public social links to demonstrate your reach and track record.',
      );

    return {
      completionScore,
      isComplete: completionScore === 100,
      completedSections,
      missingSections,
      sectionBreakdown: sections,
      validationTips,
    };
  }

  async getPublicCreatorProfile(
    identifier: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<PublicCreatorProfileResponse> {
    const profile = await this.repo.findCreatorProfileWithFullDetails(identifier);

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Creator profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new NotFoundError('Creator profile not found.');
    }

    const displayName =
      [profile.user.firstName, profile.user.lastName].filter(Boolean).join(' ').trim() || 'Creator';

    const portfolioItems = await Promise.all(
      (profile.user.portfolioItems || []).map(async (item: any) => {
        const media = await Promise.all(
          (item.media || []).map(async (pm: any) => ({
            id: pm.id,
            mediaAssetId: pm.mediaAssetId,
            displayOrder: pm.displayOrder,
            caption: pm.caption,
            mediaAsset: await this.mediaSvc.mapToResponse(
              pm.mediaAsset,
              pm.mediaAsset?.status === 'ACTIVE',
              true,
            ),
            createdAt: pm.createdAt.toISOString(),
          })),
        );

        return {
          id: item.id,
          title: item.title,
          description: item.description,
          externalUrl: item.externalUrl,
          displayOrder: item.displayOrder,
          tags: item.tags || [],
          media,
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        };
      }),
    );

    const skills = (profile.user.userSkills || []).map((us: any) => ({
      id: us.id,
      skillId: us.skillId,
      name: us.skill.name,
      slug: us.skill.slug,
      proficiency: us.proficiency as any,
      createdAt: us.createdAt.toISOString(),
    }));

    const categories = (profile.categories || []).map((c: any) => ({
      id: c.category?.id || c.categoryId,
      slug: c.category?.slug || '',
      name: c.category?.name || '',
    }));

    const userFollow = (this.prisma as any)?.userFollow;
    const [resolvedAvatarUrl, banner, followersCount, followingCount, followEdge] =
      await Promise.all([
        profile.user.avatarMedia && profile.user.avatarMedia.status === 'ACTIVE'
          ? this.mediaSvc
              .getSignedReadUrl(profile.user.avatarMedia.storageKey, 300, true)
              .catch(() => profile.user.avatarUrl)
          : Promise.resolve(profile.user.avatarUrl),
        this.resolveUserBanner(profile.user, 300),
        userFollow?.count
          ? Promise.resolve(userFollow.count({ where: { followingId: profile.userId } })).catch(
              () => 0,
            )
          : Promise.resolve(0),
        userFollow?.count
          ? Promise.resolve(userFollow.count({ where: { followerId: profile.userId } })).catch(
              () => 0,
            )
          : Promise.resolve(0),
        callerId && callerId !== profile.userId && userFollow?.findUnique
          ? Promise.resolve(
              userFollow.findUnique({
                where: {
                  followerId_followingId: {
                    followerId: callerId,
                    followingId: profile.userId,
                  },
                },
                select: { id: true },
              }),
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

    return {
      id: profile.id,
      userId: profile.userId,
      displayName,
      avatarUrl: resolvedAvatarUrl,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      tagline: profile.tagline,
      bio: profile.bio,
      locationCountry: profile.locationCountry,
      locationCity: profile.locationCity,
      isRemote: profile.isRemote,
      startingRate: profile.startingRate,
      currency: profile.currency,
      isVerified: profile.isVerified,
      followersCount,
      followingCount,
      isFollowing: Boolean(followEdge),
      socialLinks: profile.socialLinks as any,
      categories,
      skills,
      portfolio: portfolioItems,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  async updateCreatorProfile(
    userId: string,
    roles: string[],
    input: UpdateCreatorProfileInput,
  ): Promise<CreatorProfileResponse> {
    if (!roles.includes('CREATOR')) {
      throw new AuthInsufficientRoleError('User does not have CREATOR role.');
    }

    if (input.categoryIds && input.categoryIds.length > 0) {
      const activeCategories = await this.repo.findActiveCategoriesByIds(input.categoryIds);
      if (activeCategories.length !== input.categoryIds.length) {
        throw new InactiveTaxonomyError('One or more selected categories are inactive or invalid.');
      }
    }

    const existing = await this.repo.findCreatorProfileByUserId(userId);

    // Compute completion score based on merged fields (PATCH semantics)
    const mergedTagline = input.tagline !== undefined ? input.tagline : existing?.tagline;
    const mergedBio = input.bio !== undefined ? input.bio : existing?.bio;
    const mergedCountry =
      input.locationCountry !== undefined ? input.locationCountry : existing?.locationCountry;
    const mergedCity =
      input.locationCity !== undefined ? input.locationCity : existing?.locationCity;
    const mergedStartingRate =
      input.startingRate !== undefined ? input.startingRate : existing?.startingRate;
    const hasCategories =
      input.categoryIds !== undefined
        ? input.categoryIds.length > 0
        : (existing?.categories?.length ?? 0) > 0;

    let completionScore = 0;
    if (mergedTagline) completionScore += 20;
    if (mergedBio) completionScore += 20;
    if (mergedCountry && mergedCity) completionScore += 20;
    if (mergedStartingRate !== undefined && mergedStartingRate !== null) completionScore += 20;
    if (hasCategories) completionScore += 20;

    // PATCH semantics: only update fields explicitly passed in the request
    const updateData: any = { completionScore };
    if (input.tagline !== undefined) updateData.tagline = input.tagline;
    if (input.bio !== undefined) updateData.bio = input.bio;
    if (input.locationCountry !== undefined) updateData.locationCountry = input.locationCountry;
    if (input.locationCity !== undefined) updateData.locationCity = input.locationCity;
    if (input.isRemote !== undefined) updateData.isRemote = input.isRemote;
    if (input.startingRate !== undefined) updateData.startingRate = input.startingRate;
    if (input.currency !== undefined) updateData.currency = input.currency;
    if (input.visibility !== undefined) updateData.visibility = input.visibility;
    if (input.socialLinks !== undefined) {
      updateData.socialLinks = input.socialLinks
        ? JSON.parse(JSON.stringify(input.socialLinks))
        : null;
    }

    const id = generateUuidV7();
    const createData = {
      id,
      userId,
      tagline: input.tagline ?? null,
      bio: input.bio ?? null,
      locationCountry: input.locationCountry ?? null,
      locationCity: input.locationCity ?? null,
      isRemote: input.isRemote ?? true,
      startingRate: input.startingRate ?? null,
      currency: input.currency || 'INR',
      visibility: input.visibility || 'PUBLIC',
      socialLinks: input.socialLinks ? JSON.parse(JSON.stringify(input.socialLinks)) : undefined,
      completionScore,
    };

    const updated = await this.repo.upsertCreatorProfile(
      userId,
      updateData,
      createData,
      input.categoryIds,
    );

    return this.mapCreatorProfile(updated!);
  }

  // ==============================================================================
  // Professional Profile
  // ==============================================================================

  async getProfessionalProfile(
    idOrUserId: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<ProfessionalProfileResponse> {
    let profile: Awaited<ReturnType<ProfilesRepository['findProfessionalProfileById']>> | null =
      await this.repo.findProfessionalProfileById(idOrUserId);
    if (!profile) {
      profile = await this.repo.findProfessionalProfileByUserId(idOrUserId);
    }

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Professional profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new ForbiddenError('This professional profile is private.');
    }

    return this.mapProfessionalProfile(profile);
  }

  async updateProfessionalProfile(
    userId: string,
    roles: string[],
    input: UpdateProfessionalProfileInput,
  ): Promise<ProfessionalProfileResponse> {
    if (!roles.includes('PROFESSIONAL')) {
      throw new AuthInsufficientRoleError('User does not have PROFESSIONAL role.');
    }

    // PATCH semantics: only update fields explicitly passed in the request
    const updateData: any = {};
    if (input.headline !== undefined) updateData.headline = input.headline;
    if (input.bio !== undefined) updateData.bio = input.bio;
    if (input.yearsExperience !== undefined) updateData.yearsExperience = input.yearsExperience;
    if (input.dayRate !== undefined) updateData.dayRate = input.dayRate;
    if (input.currency !== undefined) updateData.currency = input.currency;
    if (input.isAvailable !== undefined) updateData.isAvailable = input.isAvailable;
    if (input.visibility !== undefined) updateData.visibility = input.visibility;
    if (input.locationCountry !== undefined) updateData.locationCountry = input.locationCountry;
    if (input.locationCity !== undefined) updateData.locationCity = input.locationCity;
    if (input.equipmentList !== undefined) updateData.equipmentList = input.equipmentList;

    const id = generateUuidV7();
    const createData = {
      id,
      userId,
      headline: input.headline ?? null,
      bio: input.bio ?? null,
      yearsExperience: input.yearsExperience ?? null,
      dayRate: input.dayRate ?? null,
      currency: input.currency || 'INR',
      isAvailable: input.isAvailable ?? true,
      visibility: input.visibility || 'PUBLIC',
      locationCountry: input.locationCountry ?? null,
      locationCity: input.locationCity ?? null,
      equipmentList: input.equipmentList || [],
    };

    const updated = await this.repo.upsertProfessionalProfile(userId, updateData, createData);

    return this.mapProfessionalProfile(updated);
  }

  // ==============================================================================
  // Brand Profile
  // ==============================================================================

  async getBrandProfile(
    idOrUserId: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<BrandProfileResponse> {
    let profile: Awaited<ReturnType<ProfilesRepository['findBrandProfileById']>> | null =
      await this.repo.findBrandProfileById(idOrUserId);
    if (!profile) {
      profile = await this.repo.findBrandProfileByUserId(idOrUserId);
    }

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Brand profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new ForbiddenError('This brand profile is private.');
    }

    return this.mapBrandProfile(profile);
  }

  async getMyBrandProfile(userId: string): Promise<BrandProfileResponse> {
    const profile = await this.repo.findBrandProfileByUserId(userId);
    if (!profile || profile.deletedAt) {
      throw new NotFoundError('Brand profile not found.');
    }
    return this.mapBrandProfile(profile);
  }

  async getPublicBrandProfile(
    identifier: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<PublicBrandProfileResponse> {
    const profile = await this.repo.findBrandProfileWithDetails(identifier);

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Brand profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new NotFoundError('Brand profile not found.');
    }

    const userFollow = (this.prisma as any)?.userFollow;
    const [resolvedAvatarUrl, banner, followersCount, followingCount, followEdge] =
      await Promise.all([
        (profile.user as any).avatarMedia && (profile.user as any).avatarMedia.status === 'ACTIVE'
          ? this.mediaSvc
              .getSignedReadUrl((profile.user as any).avatarMedia.storageKey, 300, true)
              .catch(() => profile.user.avatarUrl)
          : Promise.resolve(profile.user.avatarUrl),
        this.resolveUserBanner(profile.user, 300),
        userFollow?.count
          ? Promise.resolve(userFollow.count({ where: { followingId: profile.userId } })).catch(
              () => 0,
            )
          : Promise.resolve(0),
        userFollow?.count
          ? Promise.resolve(userFollow.count({ where: { followerId: profile.userId } })).catch(
              () => 0,
            )
          : Promise.resolve(0),
        callerId && callerId !== profile.userId && userFollow?.findUnique
          ? Promise.resolve(
              userFollow.findUnique({
                where: {
                  followerId_followingId: {
                    followerId: callerId,
                    followingId: profile.userId,
                  },
                },
                select: { id: true },
              }),
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

    return {
      id: profile.id,
      userId: profile.userId,
      companyName: profile.companyName,
      avatarUrl: resolvedAvatarUrl,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      industry: profile.industry,
      websiteUrl: profile.websiteUrl,
      companySize: profile.companySize,
      bio: profile.bio,
      isVerified: profile.isVerified,
      followersCount,
      followingCount,
      isFollowing: Boolean(followEdge),
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  async getBrandAuditLogs(userId: string): Promise<BrandAuditLogResponse[]> {
    const logs = await this.repo.findBrandAuditLogs(userId);
    return logs.map((l) => ({
      id: l.id,
      action: l.action,
      entity: l.entity,
      entityId: l.entityId,
      metadata: sanitizeAuditMetadata(l.metadata),
      createdAt: l.createdAt.toISOString(),
    }));
  }

  async updateBrandProfile(
    userId: string,
    roles: string[],
    input: UpdateBrandProfileInput,
  ): Promise<BrandProfileResponse> {
    if (!roles.includes('BRAND')) {
      throw new AuthInsufficientRoleError('User does not have BRAND role.');
    }

    // PATCH semantics: only update fields explicitly passed in the request
    const updateData: any = {};
    if (input.companyName !== undefined) updateData.companyName = input.companyName;
    if (input.industry !== undefined) updateData.industry = input.industry;
    if (input.websiteUrl !== undefined) updateData.websiteUrl = input.websiteUrl;
    if (input.companySize !== undefined) updateData.companySize = input.companySize;
    if (input.bio !== undefined) updateData.bio = input.bio;
    if (input.visibility !== undefined) updateData.visibility = input.visibility;

    const id = generateUuidV7();
    const createData = {
      id,
      userId,
      companyName: input.companyName,
      industry: input.industry ?? null,
      websiteUrl: input.websiteUrl ?? null,
      companySize: input.companySize ?? null,
      bio: input.bio ?? null,
      visibility: input.visibility || 'PUBLIC',
    };

    const updated = await this.repo.upsertBrandProfile(userId, updateData, createData);

    return this.mapBrandProfile(updated);
  }

  // ==============================================================================
  // Podcaster Profile
  // ==============================================================================

  async getPodcasterProfile(
    idOrUserId: string,
    callerId?: string,
    isAdmin = false,
  ): Promise<PodcasterProfileResponse> {
    let profile: Awaited<ReturnType<ProfilesRepository['findPodcasterProfileById']>> | null =
      await this.repo.findPodcasterProfileById(idOrUserId);
    if (!profile) {
      profile = await this.repo.findPodcasterProfileByUserId(idOrUserId);
    }

    if (!profile || profile.deletedAt || profile.user.status !== 'ACTIVE') {
      throw new NotFoundError('Podcaster profile not found.');
    }

    if (profile.visibility === 'PRIVATE' && profile.userId !== callerId && !isAdmin) {
      throw new ForbiddenError('This podcaster profile is private.');
    }

    return this.mapPodcasterProfile(profile);
  }

  async updatePodcasterProfile(
    userId: string,
    roles: string[],
    input: UpdatePodcasterProfileInput,
  ): Promise<PodcasterProfileResponse> {
    if (!roles.includes('PODCASTER')) {
      throw new AuthInsufficientRoleError('User does not have PODCASTER role.');
    }

    // PATCH semantics: only update fields explicitly passed in the request
    const updateData: any = {};
    if (input.podcastName !== undefined) updateData.podcastName = input.podcastName;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.rssFeedUrl !== undefined) updateData.rssFeedUrl = input.rssFeedUrl;
    if (input.guestGuidelines !== undefined) updateData.guestGuidelines = input.guestGuidelines;
    if (input.visibility !== undefined) updateData.visibility = input.visibility;

    const id = generateUuidV7();
    const createData = {
      id,
      userId,
      podcastName: input.podcastName,
      description: input.description ?? null,
      rssFeedUrl: input.rssFeedUrl ?? null,
      guestGuidelines: input.guestGuidelines ?? null,
      visibility: input.visibility || 'PUBLIC',
    };

    const updated = await this.repo.upsertPodcasterProfile(userId, updateData, createData);

    return this.mapPodcasterProfile(updated);
  }

  // ==============================================================================
  // User Skills & Taxonomy
  // ==============================================================================

  async getUserSkills(userId: string): Promise<UserSkillResponse[]> {
    const userSkills = await this.repo.findUserSkills(userId);
    return userSkills.map((us) => ({
      id: us.id,
      skillId: us.skillId,
      name: us.skill.name,
      slug: us.skill.slug,
      proficiency: us.proficiency as any,
      createdAt: us.createdAt.toISOString(),
    }));
  }

  async updateUserSkills(
    userId: string,
    input: UpdateUserSkillsInput,
  ): Promise<UserSkillResponse[]> {
    if (input.skills.length > 0) {
      const skillIds = input.skills.map((s) => s.skillId);
      const activeSkills = await this.repo.findActiveSkillsByIds(skillIds);
      if (activeSkills.length !== skillIds.length) {
        throw new InactiveTaxonomyError('One or more selected skills are inactive or invalid.');
      }
    }

    const records = input.skills.map((s) => ({
      id: generateUuidV7(),
      skillId: s.skillId,
      proficiency: s.proficiency || 'INTERMEDIATE',
    }));

    const updated = await this.repo.replaceUserSkills(userId, records);
    return updated.map((us) => ({
      id: us.id,
      skillId: us.skillId,
      name: us.skill.name,
      slug: us.skill.slug,
      proficiency: us.proficiency as any,
      createdAt: us.createdAt.toISOString(),
    }));
  }

  async getActiveCategories(): Promise<CategoryResponse[]> {
    const categories = await this.repo.findAllActiveCategories();
    return categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
    }));
  }

  async getActiveSkills(): Promise<SkillResponse[]> {
    const skills = await this.repo.findAllActiveSkills();
    return skills.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      isActive: s.isActive,
      createdAt: s.createdAt.toISOString(),
    }));
  }

  // ==============================================================================
  // Profile Banner Lifecycle
  // ==============================================================================

  async initiateBannerUpload(
    userId: string,
    input: InitiateProfileBannerUploadInput,
  ): Promise<InitiateMediaUploadResponse> {
    return this.mediaSvc.initiateUpload(userId, {
      ...input,
      mediaType: 'IMAGE',
      purpose: 'PROFILE_BANNER',
    });
  }

  async confirmBannerUpload(
    userId: string,
    mediaId: string,
    input: CompleteMediaUploadInput = {},
  ): Promise<MediaAssetResponse> {
    const summary = await this.repo.findMediaAssetSummary(mediaId);
    if (summary && summary.userId === userId && summary.purpose !== 'PROFILE_BANNER') {
      throw new BadRequestError(
        'Only PROFILE_BANNER media assets can be confirmed on /profiles/banner.',
      );
    }
    return this.mediaSvc.completeUpload(userId, mediaId, input);
  }

  async removeBanner(userId: string): Promise<DeleteProfileBannerResponse> {
    const user = await this.repo.findUserBannerState(userId);
    if (!user) {
      throw new NotFoundError('User profile not found.');
    }

    const mediaId = user.bannerMediaAssetId ?? null;
    if (mediaId) {
      await this.mediaSvc.deleteAsset(userId, mediaId, false, { detachActiveBanner: true });
    }

    return {
      deleted: true,
      mediaId,
      bannerMediaAssetId: null,
      bannerUrl: null,
    };
  }

  // ==============================================================================
  // Aggregated Me Profiles
  // ==============================================================================

  async getMeProfiles(userId: string) {
    const [creator, professional, brand, podcaster, skills] = await Promise.all([
      this.repo.findCreatorProfileByUserId(userId),
      this.repo.findProfessionalProfileByUserId(userId),
      this.repo.findBrandProfileByUserId(userId),
      this.repo.findPodcasterProfileByUserId(userId),
      this.getUserSkills(userId),
    ]);

    const [mappedCreator, mappedProfessional, mappedBrand, mappedPodcaster] = await Promise.all([
      creator && !creator.deletedAt ? this.mapCreatorProfile(creator) : Promise.resolve(null),
      professional && !professional.deletedAt
        ? this.mapProfessionalProfile(professional)
        : Promise.resolve(null),
      brand && !brand.deletedAt ? this.mapBrandProfile(brand) : Promise.resolve(null),
      podcaster && !podcaster.deletedAt
        ? this.mapPodcasterProfile(podcaster)
        : Promise.resolve(null),
    ]);

    return {
      creator: mappedCreator,
      professional: mappedProfessional,
      brand: mappedBrand,
      podcaster: mappedPodcaster,
      skills,
    };
  }

  // ==============================================================================
  // Mappers
  // ==============================================================================

  private async resolveUserBanner(
    user?: {
      bannerMediaAssetId?: string | null;
      bannerMedia?: {
        id: string;
        status: string;
        storageKey: string;
        previewKey?: string | null;
      } | null;
    } | null,
    ttlSeconds = 900,
  ): Promise<{ bannerUrl: string | null; bannerMediaAssetId: string | null }> {
    const bannerMediaAssetId = user?.bannerMediaAssetId ?? null;
    if (user?.bannerMedia && user.bannerMedia.status === 'ACTIVE') {
      const readKey = user.bannerMedia.previewKey || user.bannerMedia.storageKey;
      try {
        const bannerUrl = await this.mediaSvc.getSignedReadUrl(readKey, ttlSeconds, true);
        return { bannerUrl, bannerMediaAssetId: user.bannerMedia.id };
      } catch {
        return { bannerUrl: null, bannerMediaAssetId };
      }
    }
    return { bannerUrl: null, bannerMediaAssetId };
  }

  private async mapCreatorProfile(profile: any): Promise<CreatorProfileResponse> {
    const banner = await this.resolveUserBanner(profile.user);
    return {
      id: profile.id,
      userId: profile.userId,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      tagline: profile.tagline,
      bio: profile.bio,
      locationCountry: profile.locationCountry,
      locationCity: profile.locationCity,
      isRemote: profile.isRemote,
      startingRate: profile.startingRate,
      currency: profile.currency,
      visibility: profile.visibility,
      isVerified: profile.isVerified,
      socialLinks: profile.socialLinks,
      completionScore: profile.completionScore,
      categories: (profile.categories || []).map((c: any) => ({
        id: c.category?.id || c.categoryId,
        slug: c.category?.slug || '',
        name: c.category?.name || '',
      })),
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  private async mapProfessionalProfile(profile: any): Promise<ProfessionalProfileResponse> {
    const banner = await this.resolveUserBanner(profile.user);
    return {
      id: profile.id,
      userId: profile.userId,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      headline: profile.headline,
      bio: profile.bio,
      yearsExperience: profile.yearsExperience,
      dayRate: profile.dayRate,
      currency: profile.currency,
      isAvailable: profile.isAvailable,
      visibility: profile.visibility,
      locationCountry: profile.locationCountry,
      locationCity: profile.locationCity,
      equipmentList: profile.equipmentList || [],
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  private async mapBrandProfile(profile: any): Promise<BrandProfileResponse> {
    const banner = await this.resolveUserBanner(profile.user);
    return {
      id: profile.id,
      userId: profile.userId,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      companyName: profile.companyName,
      industry: profile.industry,
      websiteUrl: profile.websiteUrl,
      companySize: profile.companySize,
      bio: profile.bio,
      isVerified: profile.isVerified,
      visibility: profile.visibility,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }

  private async mapPodcasterProfile(profile: any): Promise<PodcasterProfileResponse> {
    const banner = await this.resolveUserBanner(profile.user);
    return {
      id: profile.id,
      userId: profile.userId,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
      podcastName: profile.podcastName,
      description: profile.description,
      rssFeedUrl: profile.rssFeedUrl,
      guestGuidelines: profile.guestGuidelines,
      visibility: profile.visibility,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
  }
}

export const profilesService = new ProfilesService();
