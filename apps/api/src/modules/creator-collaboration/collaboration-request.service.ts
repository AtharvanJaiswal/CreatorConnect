import { createHash } from 'node:crypto';
import {
  getPrismaClient,
  type PrismaClient,
  conversationAuthorizationService,
  type IConversationAuthorizationService,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  decodeTimestampUuidCursor,
  encodeTimestampUuidCursor,
  type CancelCollabRequestInput,
  type CollabInterestAttachmentSummary,
  type CollabInterestDecisionInput,
  type CollabInterestListResponse,
  type CollabInterestResponse,
  type CollabRequestListResponse,
  type CollabRequestResponse,
  type CollabSelectInterestResponse,
  type CreateCollabInterestInput,
  type CreateCollabRequestInput,
  type ListCollabInterestsQuery,
  type ListCollabRequestsQuery,
  type ListMyCollabRequestsQuery,
  type UpdateCollabRequestInput,
} from '@creatorconnect/contracts';
import {
  AppError,
  BadRequestError,
  CollabMediaNotAuthorizedError,
  CollabRequestNotFoundError,
  ForbiddenError,
  InactiveTaxonomyError,
} from '../../errors/app-error.js';
import {
  MockStorageService,
  PRESIGNED_READ_TTL_SECONDS,
  S3StorageService,
  type IStorageService,
} from '../media/storage.service.js';
import { avatarUrlResolver, type AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import {
  mapCollabInterestResponse,
  mapCollabRequestResponse,
  type SignedUrlMapEntry,
} from './collaboration-request.mapper.js';
import {
  assertEligibleCollabRole,
  assertNoFinancialFields,
  normalizeVibeTags,
  parseAndValidateFutureDeadline,
  validateAndNormalizeWorkLocation,
} from './collaboration-request.policy.js';
import {
  collaborationRequestRepository,
  decodeDiscoveryCursor,
  type ICollaborationRequestRepository,
  type UpdateRequestPersistPatch,
} from './collaboration-request.repository.js';
import {
  entitlementService,
  type EntitlementService,
} from '../entitlements/entitlements.service.js';

export class IdempotencyConflictError extends AppError {
  constructor(detail = 'Idempotency key already used with a different request payload.') {
    super(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency Payload Mismatch', detail);
  }
}

export interface ITaxonomyVerifier {
  verifyCategoryAndSkills(categoryId?: string | null, skillIds?: readonly string[]): Promise<void>;
}

export interface IMediaVerifier {
  verifyOwnedActiveAssets(userId: string, assetIds: readonly string[]): Promise<void>;
  signAssetIds(
    assetIds: readonly string[],
  ): Promise<
    Map<string, SignedUrlMapEntry & { mediaType: string; mimeType: string; originalName: string }>
  >;
}

class PrismaTaxonomyVerifier implements ITaxonomyVerifier {
  constructor(private readonly prisma: PrismaClient = getPrismaClient()) {}

  async verifyCategoryAndSkills(
    categoryId?: string | null,
    skillIds?: readonly string[],
  ): Promise<void> {
    if (categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: categoryId, isActive: true },
        select: { id: true },
      });
      if (!cat) {
        throw new InactiveTaxonomyError(
          'Selected collaboration category is inactive or not found.',
        );
      }
    }

    if (skillIds && skillIds.length > 0) {
      const uniqueIds = Array.from(new Set(skillIds));
      const activeSkills = await this.prisma.skill.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      if (activeSkills.length !== uniqueIds.length) {
        throw new InactiveTaxonomyError('One or more selected skills are inactive or invalid.');
      }
    }
  }
}

class PrismaMediaVerifier implements IMediaVerifier {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly storage: IStorageService = process.env.NODE_ENV === 'test'
      ? new MockStorageService()
      : new S3StorageService(),
  ) {}

  async verifyOwnedActiveAssets(userId: string, assetIds: readonly string[]): Promise<void> {
    if (assetIds.length === 0) return;
    const uniqueIds = Array.from(new Set(assetIds));
    const assets = await this.prisma.mediaAsset.findMany({
      where: {
        id: { in: uniqueIds },
        userId,
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true },
    });
    if (assets.length !== uniqueIds.length) {
      throw new CollabMediaNotAuthorizedError();
    }
  }

  async signAssetIds(assetIds: readonly string[]) {
    const out = new Map<
      string,
      SignedUrlMapEntry & { mediaType: string; mimeType: string; originalName: string }
    >();
    const uniqueIds = Array.from(new Set(assetIds));
    if (uniqueIds.length === 0) return out;

    const assets = await this.prisma.mediaAsset.findMany({
      where: { id: { in: uniqueIds }, status: 'ACTIVE', deletedAt: null },
      select: {
        id: true,
        mediaType: true,
        mimeType: true,
        originalName: true,
        storageKey: true,
        thumbnailKey: true,
        previewKey: true,
      },
    });

    await Promise.all(
      assets.map(async (asset) => {
        try {
          const [downloadUrl, thumbnailUrl, previewUrl] = await Promise.all([
            this.storage.getDownloadUrl(asset.storageKey, PRESIGNED_READ_TTL_SECONDS, true),
            asset.thumbnailKey
              ? this.storage.getDownloadUrl(asset.thumbnailKey, PRESIGNED_READ_TTL_SECONDS, true)
              : Promise.resolve(null),
            asset.previewKey
              ? this.storage.getDownloadUrl(asset.previewKey, PRESIGNED_READ_TTL_SECONDS, true)
              : Promise.resolve(null),
          ]);
          out.set(asset.id, {
            mediaType: asset.mediaType,
            mimeType: asset.mimeType,
            originalName: asset.originalName,
            downloadUrl,
            thumbnailUrl,
            previewUrl,
            expiresInSeconds: PRESIGNED_READ_TTL_SECONDS,
          });
        } catch {
          out.set(asset.id, {
            mediaType: asset.mediaType,
            mimeType: asset.mimeType,
            originalName: asset.originalName,
            downloadUrl: null,
            thumbnailUrl: null,
            previewUrl: null,
            expiresInSeconds: null,
          });
        }
      }),
    );

    return out;
  }
}

export class CollaborationRequestService {
  private readonly taxonomyVerifier: ITaxonomyVerifier;
  private readonly mediaVerifier: IMediaVerifier;

  constructor(
    private readonly repo: ICollaborationRequestRepository = collaborationRequestRepository,
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly authService: IConversationAuthorizationService = conversationAuthorizationService,
    taxonomyVerifier?: ITaxonomyVerifier,
    mediaVerifier?: IMediaVerifier,
    private readonly entitlements: EntitlementService = entitlementService,
    private readonly avatarResolver: AvatarUrlResolver = avatarUrlResolver,
  ) {
    this.taxonomyVerifier = taxonomyVerifier || new PrismaTaxonomyVerifier(this.prisma);
    this.mediaVerifier = mediaVerifier || new PrismaMediaVerifier(this.prisma);
  }

  private async enrichRequestsAvatars(
    items: CollabRequestResponse[],
  ): Promise<CollabRequestResponse[]> {
    if (items.length === 0) return items;
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(
      items.map((item) => item.author.userId),
      { preferThumbnail: true },
    );
    return items.map((item) => ({
      ...item,
      author: {
        ...item.author,
        avatarUrl: avatarMap.has(item.author.userId)
          ? (avatarMap.get(item.author.userId) ?? null)
          : item.author.avatarUrl,
      },
    }));
  }

  private async enrichInterestsAvatars(
    items: CollabInterestResponse[],
  ): Promise<CollabInterestResponse[]> {
    if (items.length === 0) return items;
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(
      items.map((item) => item.responder.userId),
      { preferThumbnail: true },
    );
    return items.map((item) => ({
      ...item,
      responder: {
        ...item.responder,
        avatarUrl: avatarMap.has(item.responder.userId)
          ? (avatarMap.get(item.responder.userId) ?? null)
          : item.responder.avatarUrl,
      },
    }));
  }

  private hashIdempotencyPayload(payload: unknown): string {
    return createHash('sha256')
      .update(JSON.stringify(payload ?? null))
      .digest('hex');
  }

  private deriveScopedIdempotencyKey(actorId: string, resourceId: string, rawKey: string): string {
    return createHash('sha256').update(`${actorId}:${resourceId}:${rawKey.trim()}`).digest('hex');
  }

  private async checkIdempotency<T>(
    scope: string,
    actorId: string,
    resourceId: string,
    key: string | undefined,
    payload: unknown,
  ): Promise<
    | { hit: true; responseStatus: number; responseBody: T }
    | { hit: false; requestHash: string; dbKey?: string }
  > {
    const requestHash = this.hashIdempotencyPayload(payload);
    if (!key || !key.trim()) {
      return { hit: false, requestHash };
    }
    const dbKey = this.deriveScopedIdempotencyKey(actorId, resourceId, key);
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: { scope_key: { scope, key: dbKey } },
    });
    if (existing && existing.expiresAt > new Date()) {
      if (existing.requestHash !== requestHash) {
        throw new IdempotencyConflictError();
      }
      return {
        hit: true,
        responseStatus: existing.responseStatus,
        responseBody: existing.responseBody as unknown as T,
      };
    }
    return { hit: false, requestHash, dbKey };
  }

  private async storeIdempotency(
    scope: string,
    dbKey: string | undefined,
    requestHash: string,
    responseStatus: number,
    responseBody: unknown,
    resourceId?: string,
  ): Promise<void> {
    if (!dbKey) return;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await this.prisma.idempotencyRecord.upsert({
      where: { scope_key: { scope, key: dbKey } },
      update: {
        requestHash,
        responseStatus,
        responseBody: responseBody as any,
        resourceId: resourceId ?? null,
        expiresAt,
      },
      create: {
        id: generateUuidV7(),
        scope,
        key: dbKey,
        requestHash,
        responseStatus,
        responseBody: responseBody as any,
        resourceId: resourceId ?? null,
        expiresAt,
      },
    });
  }

  async createRequest(
    userId: string,
    roles: string[],
    input: CreateCollabRequestInput,
    idempotencyKey?: string,
  ): Promise<{ status: number; body: CollabRequestResponse }> {
    assertEligibleCollabRole(roles, 'create collaboration requests');
    assertNoFinancialFields(input);

    const scope = 'collab:create';
    const idem = await this.checkIdempotency<CollabRequestResponse>(
      scope,
      userId,
      'new',
      idempotencyKey,
      input,
    );
    if (idem.hit) {
      return { status: idem.responseStatus, body: idem.responseBody };
    }

    const location = validateAndNormalizeWorkLocation({
      workMode: input.workMode,
      countryCode: input.countryCode,
      city: input.city,
      timezone: input.timezone,
    });
    const vibeTags = normalizeVibeTags(input.vibeTags);
    const deadline = parseAndValidateFutureDeadline(input.responseDeadline);
    const skillIds = Array.from(new Set(input.skillIds || []));
    const mediaAssetIds = Array.from(new Set(input.mediaAssetIds || []));

    await Promise.all([
      this.taxonomyVerifier.verifyCategoryAndSkills(input.categoryId, skillIds),
      this.mediaVerifier.verifyOwnedActiveAssets(userId, mediaAssetIds),
    ]);

    const publishNow = Boolean(input.publishNow);
    const now = new Date();
    const created = await this.repo.create({
      id: generateUuidV7(),
      authorUserId: userId,
      categoryId: input.categoryId ?? null,
      title: input.title.trim(),
      summary: input.summary.trim(),
      collaborationGoal: input.collaborationGoal.trim(),
      deliverableSummary: input.deliverableSummary ? input.deliverableSummary.trim() : null,
      workMode: input.workMode,
      countryCode: location.countryCode,
      city: location.city,
      timezone: location.timezone,
      vibeTags,
      status: publishNow ? 'PUBLISHED' : 'DRAFT',
      responseDeadline: deadline,
      publishedAt: publishNow ? now : null,
      roles: input.roles.map((r, idx) => ({
        id: generateUuidV7(),
        roleTitle: r.roleTitle.trim(),
        description: r.description ? r.description.trim() : null,
        requiredCount: r.requiredCount ?? 1,
        displayOrder: idx,
      })),
      skillIds,
      mediaAssetIds,
    });

    const signedUrls = await this.mediaVerifier.signAssetIds(mediaAssetIds);
    const [body] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(created, {
        signedUrls,
        viewerState: {
          isAuthor: true,
          hasResponded: false,
          myInterestId: null,
          myInterestStatus: null,
          conversationId: null,
        },
      }),
    ]);

    await this.storeIdempotency(scope, idem.dbKey, idem.requestHash, 201, body!, body!.id);
    return { status: 201, body: body! };
  }

  async listDiscovery(
    viewerUserId: string,
    query: ListCollabRequestsQuery,
  ): Promise<CollabRequestListResponse> {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    const sort = query.sort || 'latest';
    let parsedCursor: ReturnType<typeof decodeDiscoveryCursor> = null;
    if (query.cursor) {
      parsedCursor = decodeDiscoveryCursor(query.cursor);
      if (!parsedCursor) {
        throw new BadRequestError('Invalid pagination cursor.');
      }
      if (parsedCursor.sort !== sort) {
        throw new BadRequestError('Pagination cursor does not match requested sort order.');
      }
    }

    const skillIds = Array.isArray(query.skillIds)
      ? query.skillIds
      : query.skillIds
        ? [query.skillIds]
        : undefined;

    const result = await this.repo.listDiscovery({
      viewerUserId,
      q: query.q,
      categoryId: query.categoryId,
      skillIds,
      vibe: query.vibe,
      workMode: query.workMode,
      countryCode: query.countryCode,
      city: query.city,
      includeRemote: query.includeRemote !== false,
      sort,
      cursor: parsedCursor,
      limit,
    });

    const allAssetIds = result.records.flatMap((r) => r.media.map((m) => m.mediaAssetId));
    const signedUrls = await this.mediaVerifier.signAssetIds(allAssetIds);

    return {
      items: await this.enrichRequestsAvatars(
        result.records.map((r) => mapCollabRequestResponse(r, { signedUrls })),
      ),
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    };
  }

  async listMine(
    authorUserId: string,
    query: ListMyCollabRequestsQuery,
  ): Promise<CollabRequestListResponse> {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    let cursor: { createdAt: Date; id: string } | null = null;
    if (query.cursor) {
      const decoded = decodeTimestampUuidCursor(query.cursor);
      if (!decoded) {
        throw new BadRequestError('Invalid pagination cursor.');
      }
      cursor = { createdAt: decoded.createdAt, id: decoded.id };
    }

    const { records, hasMore } = await this.repo.listByAuthor({
      authorUserId,
      status: query.status,
      cursor,
      limit,
    });

    const signedUrls = await this.mediaVerifier.signAssetIds(
      records.flatMap((r) => r.media.map((m) => m.mediaAssetId)),
    );

    const last = records[records.length - 1];
    const nextCursor =
      hasMore && last ? encodeTimestampUuidCursor(last.createdAt, last.id, 'collab-mine') : null;

    return {
      items: await this.enrichRequestsAvatars(
        records.map((r) =>
          mapCollabRequestResponse(r, {
            signedUrls,
            viewerState: {
              isAuthor: true,
              hasResponded: false,
              myInterestId: null,
              myInterestStatus: null,
              conversationId: null,
            },
          }),
        ),
      ),
      nextCursor,
      hasMore,
    };
  }

  async getById(requestId: string, viewerUserId: string): Promise<CollabRequestResponse> {
    const record = await this.repo.findById(requestId);
    if (!record || record.deletedAt) {
      throw new CollabRequestNotFoundError();
    }

    const isAuthor = record.authorUserId === viewerUserId;
    if (!isAuthor) {
      if (record.status === 'DRAFT' || record.isHiddenByMod || record.authorStatus !== 'ACTIVE') {
        throw new CollabRequestNotFoundError();
      }
      const blocked = await this.authService.isBlocked(viewerUserId, record.authorUserId);
      if (blocked) {
        throw new CollabRequestNotFoundError();
      }
    }

    const [signedUrls, viewerInterest] = await Promise.all([
      this.mediaVerifier.signAssetIds(record.media.map((m) => m.mediaAssetId)),
      isAuthor
        ? Promise.resolve(null)
        : this.repo.getViewerInterestSummary(record.id, viewerUserId),
    ]);

    let conversationId: string | null = null;
    if (!isAuthor && viewerInterest?.status === 'SELECTED') {
      conversationId = await this.repo.findAcceptedCollabConversationId(
        record.id,
        record.authorUserId,
        viewerUserId,
      );
    }

    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(record, {
        signedUrls,
        viewerState: {
          isAuthor,
          hasResponded: Boolean(viewerInterest),
          myInterestId: viewerInterest?.id ?? null,
          myInterestStatus: viewerInterest?.status ?? null,
          conversationId,
        },
      }),
    ]);
    return enriched!;
  }

  async updateRequest(
    requestId: string,
    authorUserId: string,
    input: UpdateCollabRequestInput,
  ): Promise<CollabRequestResponse> {
    const current = await this.repo.findById(requestId);
    if (!current || current.deletedAt) {
      throw new CollabRequestNotFoundError();
    }
    if (current.authorUserId !== authorUserId) {
      throw new ForbiddenError('Only the collaboration author can update this request.');
    }

    const nextWorkMode = input.workMode ?? current.workMode;
    const nextCountry = input.countryCode !== undefined ? input.countryCode : current.countryCode;
    const nextCity = input.city !== undefined ? input.city : current.city;
    const nextTimezone = input.timezone !== undefined ? input.timezone : current.timezone;

    const location = validateAndNormalizeWorkLocation({
      workMode: nextWorkMode,
      countryCode: nextCountry,
      city: nextCity,
      timezone: nextTimezone,
    });

    const patch: UpdateRequestPersistPatch = {
      workMode: nextWorkMode,
      countryCode: location.countryCode,
      city: location.city,
      timezone: location.timezone,
    };

    if (input.title !== undefined) patch.title = input.title.trim();
    if (input.summary !== undefined) patch.summary = input.summary.trim();
    if (input.collaborationGoal !== undefined) {
      patch.collaborationGoal = input.collaborationGoal.trim();
    }
    if (input.deliverableSummary !== undefined) {
      patch.deliverableSummary = input.deliverableSummary ? input.deliverableSummary.trim() : null;
    }
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
    if (input.vibeTags !== undefined) patch.vibeTags = normalizeVibeTags(input.vibeTags);
    if (input.responseDeadline !== undefined) {
      patch.responseDeadline = parseAndValidateFutureDeadline(input.responseDeadline);
    }
    if (input.skillIds !== undefined) {
      patch.skillIds = Array.from(new Set(input.skillIds));
    }
    if (input.mediaAssetIds !== undefined) {
      patch.mediaAssetIds = Array.from(new Set(input.mediaAssetIds));
    }
    if (input.roles !== undefined) {
      patch.roles = input.roles.map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        roleTitle: r.roleTitle.trim(),
        description: r.description ? r.description.trim() : null,
        requiredCount: r.requiredCount,
      }));
    }

    await Promise.all([
      this.taxonomyVerifier.verifyCategoryAndSkills(
        input.categoryId !== undefined ? input.categoryId : undefined,
        patch.skillIds,
      ),
      patch.mediaAssetIds
        ? this.mediaVerifier.verifyOwnedActiveAssets(authorUserId, patch.mediaAssetIds)
        : Promise.resolve(),
    ]);

    const updated = await this.repo.updateWithVersionCas({
      id: requestId,
      authorUserId,
      expectedVersion: input.version,
      patch,
    });
    const signedUrls = await this.mediaVerifier.signAssetIds(
      updated.media.map((m) => m.mediaAssetId),
    );
    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(updated, { signedUrls }),
    ]);
    return enriched!;
  }

  async publishRequest(requestId: string, authorUserId: string, version: number) {
    const activeCount = await this.prisma.creatorCollaborationRequest.count({
      where: {
        authorUserId,
        status: 'PUBLISHED',
        deletedAt: null,
      },
    });
    await this.entitlements.assertAndTrackFeature({
      userId: authorUserId,
      featureKey: 'creator.collab_active_posts_limit',
      currentActiveCount: activeCount,
      upgradePrompt: 'Active collaboration request limit reached. Upgrade your plan to post more.',
    });

    const updated = await this.repo.transitionStatusWithCas({
      id: requestId,
      authorUserId,
      expectedVersion: version,
      nextStatus: 'PUBLISHED',
    });
    const signedUrls = await this.mediaVerifier.signAssetIds(
      updated.media.map((m) => m.mediaAssetId),
    );
    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(updated, { signedUrls }),
    ]);
    return enriched!;
  }

  async pauseRequest(requestId: string, authorUserId: string, version: number) {
    const updated = await this.repo.transitionStatusWithCas({
      id: requestId,
      authorUserId,
      expectedVersion: version,
      nextStatus: 'PAUSED',
    });
    const signedUrls = await this.mediaVerifier.signAssetIds(
      updated.media.map((m) => m.mediaAssetId),
    );
    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(updated, { signedUrls }),
    ]);
    return enriched!;
  }

  async closeRequest(requestId: string, authorUserId: string, version: number) {
    const updated = await this.repo.transitionStatusWithCas({
      id: requestId,
      authorUserId,
      expectedVersion: version,
      nextStatus: 'CLOSED',
    });
    const signedUrls = await this.mediaVerifier.signAssetIds(
      updated.media.map((m) => m.mediaAssetId),
    );
    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(updated, { signedUrls }),
    ]);
    return enriched!;
  }

  async cancelRequest(requestId: string, authorUserId: string, input: CancelCollabRequestInput) {
    const updated = await this.repo.transitionStatusWithCas({
      id: requestId,
      authorUserId,
      expectedVersion: input.version,
      nextStatus: 'CANCELLED',
      reason: input.reason?.trim() || null,
    });
    const signedUrls = await this.mediaVerifier.signAssetIds(
      updated.media.map((m) => m.mediaAssetId),
    );
    const [enriched] = await this.enrichRequestsAvatars([
      mapCollabRequestResponse(updated, { signedUrls }),
    ]);
    return enriched!;
  }

  private async formatInterestAttachments(
    attachmentIds: readonly string[],
  ): Promise<CollabInterestAttachmentSummary[]> {
    if (attachmentIds.length === 0) return [];
    const signedMap = await this.mediaVerifier.signAssetIds(attachmentIds);
    return attachmentIds
      .map((id) => {
        const entry = signedMap.get(id);
        if (!entry) return null;
        return {
          mediaAssetId: id,
          mediaType: entry.mediaType,
          mimeType: entry.mimeType,
          originalName: entry.originalName,
          downloadUrl: entry.downloadUrl,
          thumbnailUrl: entry.thumbnailUrl,
          expiresInSeconds: entry.expiresInSeconds,
        };
      })
      .filter((x): x is CollabInterestAttachmentSummary => Boolean(x));
  }

  async submitInterest(
    requestId: string,
    responderUserId: string,
    roles: string[],
    input: CreateCollabInterestInput,
    idempotencyKey?: string,
  ): Promise<{ status: number; body: CollabInterestResponse }> {
    assertEligibleCollabRole(roles, 'respond to creator collaboration requests');

    const scope = 'collab:interest';
    const idem = await this.checkIdempotency<CollabInterestResponse>(
      scope,
      responderUserId,
      requestId,
      idempotencyKey,
      input,
    );
    if (idem.hit) {
      return { status: idem.responseStatus, body: idem.responseBody };
    }

    const reqMeta = await this.repo.findById(requestId);
    if (!reqMeta || reqMeta.deletedAt || reqMeta.isHiddenByMod) {
      throw new CollabRequestNotFoundError();
    }

    const blocked = await this.authService.isBlocked(responderUserId, reqMeta.authorUserId);
    if (blocked) {
      throw new ForbiddenError('Interaction denied due to an active user block.');
    }

    const attachmentIds = Array.from(new Set(input.attachmentIds || []));
    await this.mediaVerifier.verifyOwnedActiveAssets(responderUserId, attachmentIds);

    const created = await this.repo.createInterest({
      id: generateUuidV7(),
      requestId,
      roleRequirementId: input.roleRequirementId,
      responderUserId,
      pitch: input.pitch.trim(),
      portfolioLinks: input.portfolioLinks || [],
      attachmentIds,
    });

    const attachments = await this.formatInterestAttachments(created.attachmentIds);
    const [body] = await this.enrichInterestsAvatars([
      mapCollabInterestResponse(created, { attachments }),
    ]);
    await this.storeIdempotency(scope, idem.dbKey, idem.requestHash, 201, body!, body!.id);
    return { status: 201, body: body! };
  }

  async listInterestsForRequest(
    requestId: string,
    authorUserId: string,
    query: ListCollabInterestsQuery,
  ): Promise<CollabInterestListResponse> {
    const reqMeta = await this.repo.findById(requestId);
    if (!reqMeta || reqMeta.deletedAt) {
      throw new CollabRequestNotFoundError();
    }
    if (reqMeta.authorUserId !== authorUserId) {
      throw new ForbiddenError('Only the collaboration author may inspect incoming interests.');
    }

    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    let cursor: { createdAt: Date; id: string } | null = null;
    if (query.cursor) {
      const decoded = decodeTimestampUuidCursor(query.cursor);
      if (!decoded) throw new BadRequestError('Invalid pagination cursor.');
      cursor = { createdAt: decoded.createdAt, id: decoded.id };
    }

    const { records, hasMore } = await this.repo.listInterestsForRequest({
      requestId,
      status: query.status,
      roleRequirementId: query.roleRequirementId,
      cursor,
      limit,
    });

    const items = await Promise.all(
      records.map(async (r) => {
        const attachments = await this.formatInterestAttachments(r.attachmentIds);
        const conversationId =
          r.status === 'SELECTED'
            ? await this.repo.findAcceptedCollabConversationId(
                requestId,
                authorUserId,
                r.responderUserId,
              )
            : null;
        return mapCollabInterestResponse(r, { attachments, conversationId });
      }),
    );

    const last = records[records.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeTimestampUuidCursor(last.createdAt, last.id, 'collab-req-interests')
        : null;

    return { items: await this.enrichInterestsAvatars(items), nextCursor, hasMore };
  }

  async listMyInterests(
    responderUserId: string,
    query: ListCollabInterestsQuery,
  ): Promise<CollabInterestListResponse> {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    let cursor: { createdAt: Date; id: string } | null = null;
    if (query.cursor) {
      const decoded = decodeTimestampUuidCursor(query.cursor);
      if (!decoded) throw new BadRequestError('Invalid pagination cursor.');
      cursor = { createdAt: decoded.createdAt, id: decoded.id };
    }

    const { records, hasMore } = await this.repo.listInterestsByResponder({
      responderUserId,
      status: query.status,
      cursor,
      limit,
    });

    const items = await Promise.all(
      records.map(async (r) => {
        const attachments = await this.formatInterestAttachments(r.attachmentIds);
        const conversationId =
          r.status === 'SELECTED' && r.request
            ? await this.repo.findAcceptedCollabConversationId(
                r.requestId,
                r.request.authorUserId,
                responderUserId,
              )
            : null;
        return mapCollabInterestResponse(r, { attachments, conversationId });
      }),
    );

    const last = records[records.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeTimestampUuidCursor(last.createdAt, last.id, 'collab-my-interests')
        : null;

    return { items: await this.enrichInterestsAvatars(items), nextCursor, hasMore };
  }

  async shortlistInterest(
    requestId: string,
    interestId: string,
    authorUserId: string,
    input: CollabInterestDecisionInput,
  ): Promise<CollabInterestResponse> {
    const updated = await this.repo.decideInterest({
      requestId,
      interestId,
      actorUserId: authorUserId,
      actorRole: 'AUTHOR',
      nextStatus: 'SHORTLISTED',
      note: input.note?.trim() ?? null,
    });
    const attachments = await this.formatInterestAttachments(updated.attachmentIds);
    const [enriched] = await this.enrichInterestsAvatars([
      mapCollabInterestResponse(updated, { attachments }),
    ]);
    return enriched!;
  }

  async declineInterest(
    requestId: string,
    interestId: string,
    authorUserId: string,
    input: CollabInterestDecisionInput,
  ): Promise<CollabInterestResponse> {
    const updated = await this.repo.decideInterest({
      requestId,
      interestId,
      actorUserId: authorUserId,
      actorRole: 'AUTHOR',
      nextStatus: 'DECLINED',
      note: input.note?.trim() ?? null,
    });
    const attachments = await this.formatInterestAttachments(updated.attachmentIds);
    const [enriched] = await this.enrichInterestsAvatars([
      mapCollabInterestResponse(updated, { attachments }),
    ]);
    return enriched!;
  }

  async withdrawInterest(
    interestId: string,
    responderUserId: string,
  ): Promise<CollabInterestResponse> {
    const updated = await this.repo.decideInterest({
      interestId,
      actorUserId: responderUserId,
      actorRole: 'RESPONDER',
      nextStatus: 'WITHDRAWN',
    });
    const attachments = await this.formatInterestAttachments(updated.attachmentIds);
    const [enriched] = await this.enrichInterestsAvatars([
      mapCollabInterestResponse(updated, { attachments }),
    ]);
    return enriched!;
  }

  async selectInterest(
    requestId: string,
    interestId: string,
    authorUserId: string,
    input: CollabInterestDecisionInput,
  ): Promise<CollabSelectInterestResponse> {
    const result = await this.repo.selectInterestAtomic({
      requestId,
      interestId,
      authorUserId,
      note: input.note?.trim() ?? null,
    });

    const [signedUrls, attachments] = await Promise.all([
      this.mediaVerifier.signAssetIds(result.request.media.map((m) => m.mediaAssetId)),
      this.formatInterestAttachments(result.interest.attachmentIds),
    ]);

    const [[enrichedRequest], [enrichedInterest]] = await Promise.all([
      this.enrichRequestsAvatars([mapCollabRequestResponse(result.request, { signedUrls })]),
      this.enrichInterestsAvatars([
        mapCollabInterestResponse(result.interest, {
          attachments,
          conversationId: result.conversationId,
        }),
      ]),
    ]);

    return {
      request: enrichedRequest!,
      interest: enrichedInterest!,
      conversationId: result.conversationId,
    };
  }
}

export const collaborationRequestService = new CollaborationRequestService();
