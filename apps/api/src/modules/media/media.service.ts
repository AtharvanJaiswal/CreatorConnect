import pino from 'pino';
import { Queue } from 'bullmq';
import {
  generateUuidV7,
  normalizeRedisTarget,
  resolveMediaPurposePolicy,
} from '@creatorconnect/utils';
import type {
  RequestUploadUrlInput,
  RequestUploadUrlResponse,
  ConfirmUploadInput,
  InitiateMediaUploadInput,
  InitiateMediaUploadResponse,
  CompleteMediaUploadInput,
  DeleteMediaResponse,
  MediaAssetResponse,
} from '@creatorconnect/contracts';
import type { MediaAsset } from '@creatorconnect/database';
import {
  mediaRepository,
  type MediaAssetRepository,
  type MediaAssetWithParents,
} from './media.repository.js';
import {
  CLIENT_READ_CACHE_SECONDS,
  createStorageProvider,
  PRESIGNED_PUT_TTL_SECONDS,
  PRESIGNED_READ_TTL_SECONDS,
  PresignedUrlService,
  type IObjectStorageProvider,
} from './storage.service.js';
import {
  CANONICAL_EXT_BY_MIME,
  mediaValidationService,
  type MediaValidationService,
} from './media-validation.service.js';
import { legalHoldService, LegalHoldService } from '../lifecycle/legal-hold.service.js';
import { conversationAuthorizationService } from '../../services/conversation-authorization.service.js';
import { redisCache } from '../../services/redis-cache.js';
import { loggerConfig } from '../../plugins/logger.js';
import {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  InvalidMediaStateError,
  UploadSessionExpiredError,
  MediaInUseError,
  UploadQuotaExceededError,
  LegalHoldActiveError,
} from '../../errors/app-error.js';

const logger = pino(loggerConfig);

const MAX_PENDING_UPLOADS_PER_USER = Number(process.env.MEDIA_MAX_PENDING_UPLOADS || 15);
const MAX_DAILY_UPLOADS_PER_USER = Number(process.env.MEDIA_MAX_DAILY_UPLOADS || 100);
const MAX_PORTFOLIO_ATTACHMENTS = 50;

function resolveRuntimeEnvironment(): 'development' | 'staging' | 'production' | 'test' {
  const env = (process.env.APP_ENV || process.env.NODE_ENV || 'development').trim().toLowerCase();
  if (env === 'production' || env === 'staging' || env === 'test') {
    return env;
  }
  return 'development';
}

export class MediaService {
  private mediaQueue?: Queue;
  private presigner: PresignedUrlService;

  constructor(
    private repo: MediaAssetRepository = mediaRepository,
    private storage: IObjectStorageProvider = createStorageProvider(),
    private legalHoldSvc: LegalHoldService = legalHoldService,
    private validator: MediaValidationService = mediaValidationService,
    presigner?: PresignedUrlService,
  ) {
    // Dynamic accessor preserves test injection via `(mediaService as any).storage = mockStorage`
    this.presigner = presigner || new PresignedUrlService(() => this.storage);

    if (process.env.NODE_ENV !== 'test') {
      const redisUrl = process.env.REDIS_URL || 'redis://:redis_local_password@localhost:6379/0';
      try {
        const target = normalizeRedisTarget(redisUrl);
        this.mediaQueue = new Queue('media-processing', {
          connection: {
            host: target.host,
            port: target.port,
            ...(target.username ? { username: target.username } : {}),
            ...(target.password ? { password: target.password } : {}),
            ...(target.tls ? { tls: target.tls } : {}),
          },
        });
      } catch {
        // Fallback without queue if redis url is not set
      }
    }
  }

  /**
   * Resolves a short-lived signed GET URL for an active storage key (T_read = 900s).
   */
  public async getSignedReadUrl(
    key: string,
    expiresInSeconds = PRESIGNED_READ_TTL_SECONDS,
    isPrivate = true,
  ): Promise<string> {
    const signed = await this.presigner.createPresignedRead(key, isPrivate, expiresInSeconds);
    return signed.url;
  }

  /**
   * Initiates a purpose-bound upload into user-isolated quarantine storage with a 300s PUT URL.
   */
  async initiateUpload(
    userId: string,
    input: InitiateMediaUploadInput,
  ): Promise<InitiateMediaUploadResponse> {
    const validated = this.validator.validateInitiation(userId, input);

    if (input.portfolioId !== undefined) {
      if (validated.purpose !== 'PORTFOLIO_IMAGE') {
        throw new BadRequestError('portfolioId may only be supplied for PORTFOLIO_IMAGE uploads.');
      }
      const portfolioItem = await this.repo.findOwnedPortfolioItem(input.portfolioId);
      if (!portfolioItem || portfolioItem.deletedAt) {
        throw new NotFoundError('Portfolio item not found.');
      }
      if (portfolioItem.userId !== userId) {
        throw new ForbiddenError('You do not own the target portfolio item.');
      }
      if (portfolioItem._count.media >= MAX_PORTFOLIO_ATTACHMENTS) {
        throw new BadRequestError(
          `Portfolio item has reached the maximum limit of ${MAX_PORTFOLIO_ATTACHMENTS} attached media assets.`,
        );
      }
    }

    const [pendingCount, dailyCount] = await Promise.all([
      this.repo.countPendingByUser(userId),
      this.repo.countUserUploadsSince(userId, new Date(Date.now() - 24 * 60 * 60 * 1000)),
    ]);

    if (pendingCount >= MAX_PENDING_UPLOADS_PER_USER) {
      throw new UploadQuotaExceededError(
        `Maximum concurrent pending uploads (${MAX_PENDING_UPLOADS_PER_USER}) exceeded.`,
      );
    }
    if (dailyCount >= MAX_DAILY_UPLOADS_PER_USER) {
      throw new UploadQuotaExceededError(
        `Daily upload quota (${MAX_DAILY_UPLOADS_PER_USER}) exceeded.`,
      );
    }

    const assetId = generateUuidV7();
    const runtimeEnv = resolveRuntimeEnvironment();
    const storageKey = this.validator.buildDeterministicQuarantineKey({
      userId,
      assetId,
      purpose: validated.purpose,
      canonicalExt: validated.canonicalExt,
      runtimeEnv,
    });
    this.validator.assertUserNamespacePrefix(storageKey, userId);

    const signedPut = await this.presigner.createPresignedPut({
      key: storageKey,
      mimeType: validated.normalizedMime,
      byteSize: validated.byteSize,
      checksumSha256: validated.checksumSha256,
      expiresInSeconds: PRESIGNED_PUT_TTL_SECONDS,
    });

    await this.repo.create({
      id: assetId,
      userId,
      storageKey,
      quarantineKey: storageKey,
      originalName: validated.safeFilename,
      mimeType: validated.normalizedMime,
      byteSize: validated.byteSize,
      mediaType: validated.mediaType,
      purpose: validated.purpose,
      processingStage: 'UPLOADING',
      storageProvider: this.storage.providerType,
      targetEntityId: input.portfolioId ?? null,
      checksumSha256: validated.checksumSha256 ?? null,
      status: 'QUARANTINED',
      expiresAt: signedPut.expiresAt,
    });

    await this.recordSafeAudit(userId, 'MEDIA_UPLOAD_INITIATED', assetId, {
      assetId,
      purpose: validated.purpose,
      mediaType: validated.mediaType,
      byteSize: validated.byteSize,
      storageProvider: this.storage.providerType,
    });

    logger.info(
      {
        event: 'MEDIA_UPLOAD_INITIATED',
        assetId,
        userId,
        purpose: validated.purpose,
        storageProvider: this.storage.providerType,
      },
      'Media upload session initiated',
    );

    return {
      uploadId: assetId,
      assetId,
      uploadUrl: signedPut.uploadUrl,
      method: 'PUT',
      requiredHeaders: signedPut.requiredHeaders,
      storageKey,
      expiresAt: signedPut.expiresAt.toISOString(),
      expiresInSeconds: signedPut.expiresInSeconds,
      purpose: validated.purpose,
      status: 'UPLOADING',
      dbStatus: 'QUARANTINED',
    };
  }

  /**
   * Backward-compatible upload URL initiation used by deliverables/legacy callers.
   */
  async requestUploadUrl(
    userId: string,
    input: RequestUploadUrlInput,
  ): Promise<RequestUploadUrlResponse> {
    if (input.purpose) {
      const initiated = await this.initiateUpload(userId, {
        originalName: input.originalName,
        mimeType: input.mimeType,
        byteSize: input.byteSize,
        mediaType: input.mediaType,
        purpose: input.purpose,
        ...(input.portfolioId ? { portfolioId: input.portfolioId } : {}),
        ...(input.checksumSha256 ? { checksumSha256: input.checksumSha256 } : {}),
      });
      return {
        assetId: initiated.assetId,
        uploadUrl: initiated.uploadUrl,
        storageKey: initiated.storageKey,
        expiresAt: initiated.expiresAt,
      };
    }

    const validated = this.validator.validateInitiation(userId, {
      originalName: input.originalName,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      mediaType: input.mediaType,
      purpose: 'GENERAL',
      ...(input.checksumSha256 ? { checksumSha256: input.checksumSha256 } : {}),
    });

    const assetId = generateUuidV7();
    const storageKey = `quarantine/${userId}/${assetId}.${validated.canonicalExt}`;
    this.validator.assertUserNamespacePrefix(storageKey, userId);

    const signedPut = await this.presigner.createPresignedPut({
      key: storageKey,
      mimeType: validated.normalizedMime,
      byteSize: validated.byteSize,
      checksumSha256: validated.checksumSha256,
      expiresInSeconds: PRESIGNED_PUT_TTL_SECONDS,
    });

    await this.repo.create({
      id: assetId,
      userId,
      storageKey,
      quarantineKey: storageKey,
      originalName: validated.safeFilename,
      mimeType: validated.normalizedMime,
      byteSize: validated.byteSize,
      mediaType: validated.mediaType,
      purpose: 'GENERAL',
      processingStage: 'UPLOADING',
      storageProvider: this.storage.providerType,
      status: 'QUARANTINED',
      expiresAt: signedPut.expiresAt,
    });

    return {
      assetId,
      uploadUrl: signedPut.uploadUrl,
      storageKey,
      expiresAt: signedPut.expiresAt.toISOString(),
    };
  }

  /**
   * Idempotent completion verification checking ownership, O(1) prefix isolation,
   * expiry, HeadObject size/Content-Type/SHA-256, and inline file-type magic bytes.
   * For PROFILE_AVATAR, atomically promotes to profiles/{internalUserId}/avatar/{uuidv7}.{ext},
   * binds users.avatar_media_id in PostgreSQL, and cleans up quarantine & superseded avatars.
   */
  async completeUpload(
    userId: string,
    uploadId: string,
    input: CompleteMediaUploadInput = {},
  ): Promise<MediaAssetResponse> {
    this.validator.assertValidInternalUserId(userId);

    const asset = await this.repo.findById(uploadId);
    if (!asset) {
      throw new NotFoundError('Media asset not found.');
    }

    if (asset.userId !== userId) {
      throw new ForbiddenError('You do not have access to this media asset.');
    }

    this.validator.assertUserNamespacePrefix(asset.storageKey, userId);

    if (asset.status === 'PENDING_SCAN' || asset.status === 'ACTIVE') {
      return this.mapToResponse(asset, asset.status === 'ACTIVE', true);
    }

    if (asset.status === 'REJECTED_INVALID' || asset.status === 'DELETED') {
      throw new InvalidMediaStateError(
        `Media asset cannot be confirmed in its current state: ${asset.status}`,
      );
    }

    if (asset.expiresAt && asset.expiresAt.getTime() < Date.now()) {
      await this.repo.update(asset.id, {
        status: 'REJECTED_INVALID',
        processingStage: 'FAILED',
        failureReason: 'Presigned upload URL expired prior to completion.',
      });
      await this.storage.deleteObject(asset.storageKey).catch(() => {});
      throw new UploadSessionExpiredError();
    }

    const updatedCount = await this.repo.updateStatusCAS(
      asset.id,
      'QUARANTINED',
      'PENDING_SCAN',
      'SCANNING',
    );
    if (updatedCount === 0) {
      const reloaded = await this.repo.findById(asset.id);
      if (reloaded && (reloaded.status === 'PENDING_SCAN' || reloaded.status === 'ACTIVE')) {
        return this.mapToResponse(reloaded, reloaded.status === 'ACTIVE', true);
      }
      throw new InvalidMediaStateError(
        `Media asset cannot be confirmed in its current state: ${reloaded?.status ?? asset.status}`,
      );
    }

    const head = await this.storage.getHeadObject(asset.storageKey);
    let verifiedByteSize = asset.byteSize;
    try {
      const verifiedHead = this.validator.validateHeadObjectMetadata({
        head,
        declaredByteSize: asset.byteSize,
        declaredMime: asset.mimeType,
        expectedChecksumSha256: input.checksumSha256 || asset.checksumSha256 || undefined,
      });
      verifiedByteSize = verifiedHead.contentLength;

      if (asset.mediaType === 'VIDEO') {
        throw new BadRequestError(
          'Video uploads are not supported. Only images and documents are allowed.',
        );
      }

      await this.validator.verifyMagicBytesFromStorage(
        this.storage,
        asset.storageKey,
        asset.mimeType,
        asset.mediaType,
      );
    } catch (validationError: any) {
      await this.repo.update(asset.id, {
        status: 'REJECTED_INVALID',
        processingStage: 'REJECTED',
        failureReason: String(validationError?.message || 'Upload validation failed.').slice(
          0,
          500,
        ),
      });
      await this.storage.deleteObject(asset.storageKey).catch(() => {});
      throw validationError;
    }

    const purposePolicy = resolveMediaPurposePolicy(asset.purpose);
    if (purposePolicy.processingMode === 'SYNC_API_PROMOTE') {
      const ext = CANONICAL_EXT_BY_MIME[asset.mimeType.toLowerCase()] || 'png';
      const destinationKey = this.validator.buildProfileAvatarDestinationKey(userId, asset.id, ext);
      this.validator.assertUserNamespacePrefix(destinationKey, userId);

      await this.storage.copyObject(asset.storageKey, destinationKey);

      const promoted = await this.repo.promoteAvatarAndBindUser({
        assetId: asset.id,
        userId,
        destinationKey,
        auditId: generateUuidV7(),
      });

      await Promise.all([
        promoted.supabaseAuthId
          ? redisCache.invalidateUser(userId, promoted.supabaseAuthId).catch(() => {})
          : Promise.resolve(),
        redisCache.invalidateMediaUrls(asset.id).catch(() => {}),
        redisCache.invalidateDiscoveryCaches().catch(() => {}),
      ]);

      const keysToClean = Array.from(
        new Set([asset.storageKey, ...promoted.previousKeysToDelete]),
      ).filter((k) => k && k !== destinationKey);

      void Promise.all(keysToClean.map((k) => this.storage.deleteObject(k).catch(() => {})));

      logger.info(
        {
          event: 'PROFILE_AVATAR_PROMOTED',
          assetId: asset.id,
          userId,
          destinationKey,
        },
        'Profile avatar verified via magic bytes, promoted, and bound to user',
      );

      return this.mapToResponse(promoted.asset, true, true);
    }

    if (this.mediaQueue) {
      await this.mediaQueue.add(
        'media-scan-and-process',
        {
          assetId: asset.id,
          userId: asset.userId,
          storageKey: asset.storageKey,
          mimeType: asset.mimeType,
          mediaType: asset.mediaType,
          byteSize: verifiedByteSize,
          purpose: asset.purpose,
          originalName: asset.originalName,
          targetEntityId: asset.targetEntityId ?? undefined,
        },
        {
          jobId: asset.id,
          attempts: 4,
          backoff: { type: 'exponential', delay: 2000, jitter: 0.5 },
          removeOnComplete: true,
        },
      );
    }

    await this.recordSafeAudit(userId, 'MEDIA_UPLOAD_COMPLETED', asset.id, {
      assetId: asset.id,
      purpose: asset.purpose,
      byteSize: verifiedByteSize,
    });

    logger.info(
      { event: 'MEDIA_UPLOAD_COMPLETED', assetId: asset.id, userId, purpose: asset.purpose },
      'Media upload confirmed and queued for malware scan and processing',
    );

    const updatedAsset = (await this.repo.findById(asset.id))!;
    return this.mapToResponse(updatedAsset, false);
  }

  /**
   * Backward-compatible confirmation endpoint delegating directly to completeUpload().
   */
  async confirmUpload(userId: string, input: ConfirmUploadInput): Promise<MediaAssetResponse> {
    return this.completeUpload(userId, input.assetId, {
      ...(input.checksumSha256 ? { checksumSha256: input.checksumSha256 } : {}),
    });
  }

  async getAsset(
    callerUserId: string,
    assetId: string,
    isAdmin = false,
  ): Promise<MediaAssetResponse> {
    const asset: MediaAssetWithParents | null = await this.repo.findByIdWithParents(assetId);
    if (!asset || asset.status === 'DELETED') {
      throw new NotFoundError('Media asset not found.');
    }

    const isOwnerOrAdmin = asset.userId === callerUserId || isAdmin;

    if (asset.status !== 'ACTIVE') {
      if (!isOwnerOrAdmin) {
        throw new ForbiddenError('Access to non-active media asset denied.');
      }
      return this.mapToResponse(asset, false);
    }

    if (asset.user) {
      if (asset.user.status === 'SUSPENDED') {
        throw new ForbiddenError('Owner account is suspended. Access denied.');
      }
      if (asset.user.status === 'DEACTIVATED') {
        throw new ForbiddenError('Owner account is deactivated. Access denied.');
      }
      if (asset.user.creatorProfile?.deletedAt) {
        throw new ForbiddenError('Owner profile has been deleted. Access denied.');
      }
    }

    if (asset.purpose === 'PROFILE_AVATAR') {
      const isCurrentAvatar = asset.user?.avatarMediaId === asset.id;
      if (!isOwnerOrAdmin && !isCurrentAvatar) {
        throw new ForbiddenError('Access denied to non-active profile avatar.');
      }
      return this.mapToResponse(asset, true, true);
    }

    if (asset.purpose === 'PROFILE_BANNER') {
      const isCurrentBanner = asset.user?.bannerMediaAssetId === asset.id;
      if (!isOwnerOrAdmin && !isCurrentBanner) {
        throw new ForbiddenError('Access denied to non-active profile banner.');
      }
      return this.mapToResponse(asset, true, true);
    }

    if (asset.purpose === 'COMMUNITY_MEDIA') {
      const hasPublicCommunityCover = asset.communitiesCover?.some(
        (c) => c.status === 'ACTIVE' && c.visibility === 'PUBLIC',
      );
      const hasPublicCommunityPost = asset.communityPosts?.some(
        (p) =>
          !p.deletedAt &&
          p.status === 'ACTIVE' &&
          (!p.community ||
            (p.community.status === 'ACTIVE' && p.community.visibility === 'PUBLIC')),
      );
      if (isOwnerOrAdmin || hasPublicCommunityCover || hasPublicCommunityPost) {
        return this.mapToResponse(asset, true, true);
      }
      throw new ForbiddenError('Access denied to community media asset.');
    }

    const isDeliverableParticipant =
      asset.deliverables.some(
        (d) => d.project.clientId === callerUserId || d.project.talentId === callerUserId,
      ) ||
      asset.deliverableSubmissions.some(
        (s) =>
          s.deliverable.project.clientId === callerUserId ||
          s.deliverable.project.talentId === callerUserId,
      );

    if (isDeliverableParticipant) {
      return this.mapToResponse(asset, true, true);
    }

    if (asset.messageAttachments && asset.messageAttachments.length > 0) {
      for (const att of asset.messageAttachments) {
        if (!att.message || att.message.deletedAt !== null) continue;
        const membership = await conversationAuthorizationService.checkMembership(
          att.message.conversationId,
          callerUserId,
        );
        if (membership.isParticipant) {
          const blocked =
            asset.userId !== callerUserId &&
            (await conversationAuthorizationService.isBlocked(callerUserId, asset.userId));
          if (!blocked) {
            return this.mapToResponse(asset, true, true);
          }
        }
      }
    }

    if (!asset.portfolioMedia || asset.portfolioMedia.length === 0) {
      if (!isOwnerOrAdmin) {
        throw new ForbiddenError(
          'Access denied to unattached media asset. Only the owner can access unattached media.',
        );
      }
      return this.mapToResponse(asset, true, true);
    }

    const activeParents = asset.portfolioMedia
      .map((pm) => pm.portfolioItem)
      .filter((pi) => !pi.deletedAt);

    if (activeParents.length === 0) {
      if (!isOwnerOrAdmin) {
        throw new ForbiddenError('Access denied. Parent portfolio item has been deleted.');
      }
      return this.mapToResponse(asset, true, true);
    }

    if (isOwnerOrAdmin) {
      return this.mapToResponse(asset, true, true);
    }

    const hasPublicOrUnlistedParent = activeParents.some(
      (pi) => pi.visibility === 'PUBLIC' || pi.visibility === 'UNLISTED',
    );
    const allPrivate = activeParents.every((pi) => pi.visibility === 'PRIVATE');

    if (allPrivate || !hasPublicOrUnlistedParent) {
      throw new ForbiddenError(
        'Access to private media denied. Only the owner can view this asset.',
      );
    }

    return this.mapToResponse(asset, true, true);
  }

  /**
   * Idempotent media deletion respecting ownership, legal holds, and attachment lifecycle.
   */
  async deleteAsset(
    callerUserId: string,
    mediaId: string,
    isAdmin = false,
    options?: { detachActiveBanner?: boolean },
  ): Promise<DeleteMediaResponse> {
    const asset = await this.repo.findByIdWithParents(mediaId);
    if (!asset) {
      throw new NotFoundError('Media asset not found.');
    }

    if (asset.userId !== callerUserId && !isAdmin) {
      throw new ForbiddenError('You are not authorized to delete this media asset.');
    }

    if (asset.status === 'DELETED') {
      return {
        mediaId: asset.id,
        status: 'DELETED',
        processingStage: 'DELETED',
        deleted: true,
      };
    }

    const activeHolds = await this.legalHoldSvc.getActiveHolds(asset.userId);
    if (activeHolds.length > 0) {
      throw new LegalHoldActiveError(
        'Account is subject to an active legal hold. Media deletion is blocked.',
      );
    }

    const isBoundBanner =
      asset.purpose === 'PROFILE_BANNER' && asset.user?.bannerMediaAssetId === asset.id;
    if (isBoundBanner && !options?.detachActiveBanner) {
      throw new MediaInUseError(
        'Cannot delete media asset while it is actively bound as a profile banner. Use DELETE /api/v1/profiles/banner instead.',
      );
    }

    const activePortfolioLinks = asset.portfolioMedia.filter((pm) => !pm.portfolioItem.deletedAt);
    const activeCommunityLinks =
      (asset.communitiesCover?.filter((c) => c.status !== 'ARCHIVED').length ?? 0) +
      (asset.communityPosts?.filter((p) => !p.deletedAt).length ?? 0);
    if (
      activePortfolioLinks.length > 0 ||
      activeCommunityLinks > 0 ||
      asset.deliverables.length > 0 ||
      asset.deliverableSubmissions.length > 0 ||
      asset.disputeEvidence.length > 0 ||
      asset.supportTicketMessages.length > 0 ||
      asset.messageAttachments.length > 0
    ) {
      throw new MediaInUseError(
        'Cannot delete media asset while it is still attached to an active portfolio item, community, deliverable, message, dispute, or ticket.',
      );
    }

    await this.repo.markDeletedAndDetachAvatar(
      asset.id,
      asset.userId,
      callerUserId,
      'MEDIA_ASSET_DELETED',
      generateUuidV7(),
    );

    if (asset.purpose === 'PROFILE_AVATAR') {
      await Promise.all([
        redisCache.invalidateMediaUrls(asset.id).catch(() => {}),
        redisCache.invalidateDiscoveryCaches().catch(() => {}),
      ]);
    }

    const keysToDelete = Array.from(
      new Set(
        [asset.storageKey, asset.quarantineKey, asset.thumbnailKey, asset.previewKey].filter(
          (k): k is string => Boolean(k),
        ),
      ),
    );

    if (asset.storageProvider === this.storage.providerType || asset.storageProvider === 'MOCK') {
      await Promise.all(keysToDelete.map((key) => this.storage.deleteObject(key).catch(() => {})));
    }

    logger.info(
      {
        event: 'MEDIA_ASSET_DELETED',
        assetId: asset.id,
        userId: asset.userId,
        actorId: callerUserId,
      },
      'Media asset deleted cleanly',
    );

    return {
      mediaId: asset.id,
      status: 'DELETED',
      processingStage: 'DELETED',
      deleted: true,
    };
  }

  private async recordSafeAudit(
    userId: string,
    action: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.repo.createAuditEvent(generateUuidV7(), userId, action, entityId, metadata);
    } catch {
      // Do not fail upload initiation if optional audit write encounters contention
    }
  }

  async mapToResponse(
    asset: MediaAsset,
    generateUrls = true,
    isPrivate = true,
  ): Promise<MediaAssetResponse> {
    const isActive = asset.status === 'ACTIVE';

    const urlTarget =
      isActive && generateUrls
        ? await this.presigner.createPresignedRead(
            asset.storageKey,
            isPrivate,
            PRESIGNED_READ_TTL_SECONDS,
          )
        : null;
    const thumbTarget =
      isActive && generateUrls && asset.thumbnailKey
        ? await this.presigner.createPresignedRead(
            asset.thumbnailKey,
            isPrivate,
            PRESIGNED_READ_TTL_SECONDS,
          )
        : null;
    const previewTarget =
      isActive && generateUrls && asset.previewKey
        ? await this.presigner.createPresignedRead(
            asset.previewKey,
            isPrivate,
            PRESIGNED_READ_TTL_SECONDS,
          )
        : null;

    return {
      id: asset.id,
      userId: asset.userId,
      storageKey: asset.storageKey,
      thumbnailKey: asset.thumbnailKey,
      previewKey: asset.previewKey,
      originalName: asset.originalName,
      mimeType: asset.mimeType,
      byteSize: asset.byteSize,
      mediaType: asset.mediaType === 'VIDEO' ? 'DOCUMENT' : asset.mediaType,
      status: asset.status,
      purpose: asset.purpose,
      processingStage: asset.processingStage,
      storageProvider: asset.storageProvider,
      targetEntityId: asset.targetEntityId ?? null,
      checksumSha256: asset.checksumSha256 ?? null,
      failureReason: asset.failureReason ?? null,
      width: asset.width,
      height: asset.height,
      durationSec: asset.durationSec,
      wasCompressed: asset.wasCompressed ?? false,
      originalByteSize: asset.originalByteSize ?? null,
      url: urlTarget?.url ?? null,
      thumbnailUrl: thumbTarget?.url ?? null,
      previewUrl: previewTarget?.url ?? null,
      cacheTtlSeconds: isActive && generateUrls ? CLIENT_READ_CACHE_SECONDS : null,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
    };
  }
}

export const mediaService = new MediaService();
