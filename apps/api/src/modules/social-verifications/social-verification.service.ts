import { generateUuidV7, normalizeSocialHandle } from '@creatorconnect/utils';
import {
  encryptSecret,
  generateOAuthStateToken,
  generateVerificationChallengeCode,
} from '@creatorconnect/utils/crypto';
import type {
  AdminVerificationDecisionInput,
  AdminVerificationDecisionResponse,
  AdminVerificationQueueItem,
  AdminVerificationQueueQuery,
  AdminVerificationQueueResponse,
  BioChallengeResponse,
  CompleteSocialOAuthInput,
  CompleteSocialVerificationResult,
  CreateBioChallengeInput,
  InitiateSocialOAuthInput,
  InitiateSocialOAuthResponse,
  SocialPlatformType,
  SocialVerificationListResponse,
  SocialVerificationStatusType,
  VerifyBioChallengeInput,
} from '@creatorconnect/contracts';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../errors/app-error.js';
import { mediaService } from '../media/media.service.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { InstagramVerificationProvider } from './instagram-verifier.provider.js';
import { RedisOAuthStateStore } from './oauth-state.store.js';
import {
  mapSocialAccountDto,
  mapSocialVerificationDto,
  SocialVerificationRepository,
  socialVerificationRepository,
} from './social-verification.repository.js';
import type {
  OAuthStateStore,
  SocialPlatformVerifier,
  VerifiedSocialProfilePayload,
} from './social-verification.types.js';
import { YouTubeVerificationProvider } from './youtube-verifier.provider.js';

const OAUTH_STATE_TTL_SECONDS = 600;
const BIO_CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_REJECTION_COOLDOWN_HOURS = 24;
const PRESIGNED_READ_TTL_SECONDS = 900;

export interface SocialVerificationServiceDeps {
  repo?: SocialVerificationRepository;
  verifiers?: Partial<Record<SocialPlatformType, SocialPlatformVerifier>>;
  stateStore?: OAuthStateStore;
  encryptionKey?: string;
  getSignedReadUrlFn?: (key: string, ttlSeconds?: number) => Promise<string>;
}

export class SocialVerificationService {
  private readonly repo: SocialVerificationRepository;
  private readonly verifierMap: Map<SocialPlatformType, SocialPlatformVerifier>;
  private readonly stateStore: OAuthStateStore;
  private readonly encryptionKeyOverride?: string | undefined;
  private readonly getSignedReadUrlFn: (key: string, ttlSeconds?: number) => Promise<string>;

  constructor(deps: SocialVerificationServiceDeps = {}) {
    this.repo = deps.repo || socialVerificationRepository;
    this.stateStore = deps.stateStore || new RedisOAuthStateStore();
    this.encryptionKeyOverride = deps.encryptionKey;
    this.getSignedReadUrlFn =
      deps.getSignedReadUrlFn ||
      ((key: string, ttlSeconds = PRESIGNED_READ_TTL_SECONDS) =>
        mediaService.getSignedReadUrl(key, ttlSeconds, true));

    this.verifierMap = new Map<SocialPlatformType, SocialPlatformVerifier>([
      ['YOUTUBE', deps.verifiers?.YOUTUBE || new YouTubeVerificationProvider()],
      ['INSTAGRAM', deps.verifiers?.INSTAGRAM || new InstagramVerificationProvider()],
    ]);
  }

  private getVerifier(platform: SocialPlatformType): SocialPlatformVerifier {
    const verifier = this.verifierMap.get(platform);
    if (!verifier) {
      throw new BadRequestError(`Unsupported social platform: ${platform}`);
    }
    return verifier;
  }

  private resolveEncryptionKey(): string {
    const raw = (
      this.encryptionKeyOverride ??
      process.env.SOCIAL_TOKEN_ENCRYPTION_KEY ??
      ''
    ).trim();
    const key =
      raw && !raw.startsWith('CHANGE_ME') && !raw.startsWith('<') && raw !== 'UNCONFIGURED'
        ? raw
        : '';
    if (!key) {
      throw new AppError(
        503,
        'SOCIAL_ENCRYPTION_KEY_MISSING',
        'Social Token Encryption Key Missing',
        'SOCIAL_TOKEN_ENCRYPTION_KEY is not configured on the server.',
      );
    }
    return key;
  }

  private resolveOAuthRedirectUri(platform: SocialPlatformType, requestedUri?: string): string {
    if (requestedUri) {
      const parsed = new URL(requestedUri);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol !== 'https:' && !isLocal) {
        throw new BadRequestError('OAuth redirectUri must use HTTPS in non-local environments.');
      }
      return parsed.toString();
    }

    const base = (
      process.env.SOCIAL_OAUTH_REDIRECT_BASE_URL ||
      'http://localhost:3000/api/v1/social-verifications/oauth/callback'
    ).trim();
    const url = new URL(base);
    url.searchParams.set('platform', platform);
    return url.toString();
  }

  private async getMinFollowerThreshold(platform: SocialPlatformType): Promise<number> {
    const settingKey =
      platform === 'YOUTUBE'
        ? 'verification.minFollowers.youtube'
        : 'verification.minFollowers.instagram';
    const envKey =
      platform === 'YOUTUBE'
        ? 'MIN_VERIFICATION_FOLLOWERS_YOUTUBE'
        : 'MIN_VERIFICATION_FOLLOWERS_INSTAGRAM';

    const dbSetting = await this.repo.findPlatformSettingValue(settingKey);
    const raw = dbSetting ?? process.env[envKey] ?? '0';
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  private async assertNotInCooldown(userId: string, platform: SocialPlatformType): Promise<void> {
    const existing = await this.repo.findAccountByUserAndPlatform(userId, platform);
    if (existing?.cooldownUntil && existing.cooldownUntil.getTime() > Date.now()) {
      throw new AppError(
        429,
        'SOCIAL_VERIFICATION_COOLDOWN',
        'Verification Cooldown Active',
        `Verification attempts for ${platform} are paused until ${existing.cooldownUntil.toISOString()}.`,
      );
    }
  }

  private async assertNoVerifiedDuplicate(params: {
    platform: SocialPlatformType;
    userId: string;
    platformUserId?: string | null;
    normalizedHandle?: string | null;
  }): Promise<void> {
    const conflict = await this.repo.findConflictingVerifiedAccount({
      platform: params.platform,
      excludeUserId: params.userId,
      platformUserId: params.platformUserId ?? null,
      normalizedHandle: params.normalizedHandle ?? null,
    });
    if (conflict) {
      throw new ConflictError(
        `This ${params.platform} account (@${conflict.handle}) is already verified by another CreatorPeep creator.`,
      );
    }
  }

  // ==============================================================================
  // Creator Read / Disconnect Operations
  // ==============================================================================

  public async listUserVerifications(userId: string): Promise<SocialVerificationListResponse> {
    const result = await this.repo.listUserAccountsAndVerifications(userId);
    return {
      accounts: result.accounts.map(mapSocialAccountDto),
      verifications: result.verifications.map(mapSocialVerificationDto),
      isCreatorVerified: result.isCreatorVerified,
    };
  }

  public async disconnectAccount(
    userId: string,
    accountId: string,
  ): Promise<{ isCreatorVerified: boolean }> {
    const account = await this.repo.findAccountById(accountId);
    if (!account) {
      throw new NotFoundError('Social account not found.');
    }
    if (account.userId !== userId) {
      throw new ForbiddenError('You can only disconnect your own social accounts.');
    }

    const isCreatorVerified = await this.repo.prisma.$transaction(async (tx: any) => {
      await tx.socialAccount.delete({ where: { id: accountId } });
      return this.repo.syncCreatorVerifiedFlag(tx, userId);
    });

    return { isCreatorVerified };
  }

  // ==============================================================================
  // Mode A: Official OAuth 2.0 Verification
  // ==============================================================================

  public async initiateOAuth(
    userId: string,
    input: InitiateSocialOAuthInput,
  ): Promise<InitiateSocialOAuthResponse> {
    await this.assertNotInCooldown(userId, input.platform);
    const verifier = this.getVerifier(input.platform);
    const redirectUri = this.resolveOAuthRedirectUri(input.platform, input.redirectUri);
    const state = generateOAuthStateToken(24);

    // Validate URL generation before storing state so misconfigured creds fail fast
    const authorizationUrl = verifier.buildOAuthUrl({ state, redirectUri });

    await this.stateStore.save(
      state,
      {
        userId,
        platform: input.platform,
        redirectUri,
        issuedAt: new Date().toISOString(),
      },
      OAUTH_STATE_TTL_SECONDS,
    );

    return {
      platform: input.platform,
      authorizationUrl,
      state,
      expiresInSeconds: OAUTH_STATE_TTL_SECONDS,
    };
  }

  public async completeOAuth(
    userId: string,
    input: CompleteSocialOAuthInput,
  ): Promise<CompleteSocialVerificationResult> {
    const storedState = await this.stateStore.consume(input.state);
    if (!storedState) {
      throw new BadRequestError('Invalid, expired, or already used OAuth state parameter.');
    }
    if (storedState.userId !== userId || storedState.platform !== input.platform) {
      throw new ForbiddenError('OAuth state does not match the authenticated user or platform.');
    }

    const verifier = this.getVerifier(input.platform);
    const redirectUri = input.redirectUri || storedState.redirectUri;
    const profile = await verifier.exchangeAndFetchProfile({
      code: input.code,
      redirectUri,
    });

    return this.persistOAuthProfile(userId, profile);
  }

  private async persistOAuthProfile(
    userId: string,
    profile: VerifiedSocialProfilePayload,
  ): Promise<CompleteSocialVerificationResult> {
    await this.assertNoVerifiedDuplicate({
      platform: profile.platform,
      userId,
      platformUserId: profile.platformUserId,
      normalizedHandle: profile.normalizedHandle,
    });

    const minFollowers = await this.getMinFollowerThreshold(profile.platform);
    const meetsThreshold =
      profile.followersCount === null || profile.followersCount >= minFollowers;

    const encryptionKey = this.resolveEncryptionKey();
    const encryptedAccessToken = encryptSecret(profile.accessToken, encryptionKey);
    const encryptedRefreshToken = profile.refreshToken
      ? encryptSecret(profile.refreshToken, encryptionKey)
      : null;

    const now = new Date();
    const nextStatus: SocialVerificationStatusType = meetsThreshold ? 'VERIFIED' : 'REJECTED';
    const rejectionReason = meetsThreshold
      ? null
      : `${profile.platform} account requires at least ${minFollowers} followers to be verified (found ${profile.followersCount ?? 0}).`;

    const persisted = await this.repo.prisma.$transaction(async (tx: any) => {
      const existing = await tx.socialAccount.findUnique({
        where: { userId_platform: { userId, platform: profile.platform } },
      });

      const accountId = existing?.id || generateUuidV7();
      const viewCountBigInt = profile.viewCount ? BigInt(profile.viewCount) : null;

      const account = await tx.socialAccount.upsert({
        where: { userId_platform: { userId, platform: profile.platform } },
        update: {
          platformUserId: profile.platformUserId,
          handle: profile.handle,
          normalizedHandle: profile.normalizedHandle,
          displayName: profile.displayName,
          profileUrl: profile.profileUrl,
          avatarUrl: profile.avatarUrl,
          accountType: profile.accountType,
          followersCount: profile.followersCount,
          mediaCount: profile.mediaCount,
          viewCount: viewCountBigInt,
          verificationMethod: 'OAUTH',
          verificationStatus: nextStatus,
          encryptedAccessToken,
          encryptedRefreshToken,
          tokenExpiresAt: profile.tokenExpiresAt,
          tokenScopes: profile.tokenScopes,
          verifiedAt: meetsThreshold ? now : null,
          lastSyncedAt: now,
          cooldownUntil: null,
          rejectionReason,
          metadata: profile.rawProfile,
        },
        create: {
          id: accountId,
          userId,
          platform: profile.platform,
          platformUserId: profile.platformUserId,
          handle: profile.handle,
          normalizedHandle: profile.normalizedHandle,
          displayName: profile.displayName,
          profileUrl: profile.profileUrl,
          avatarUrl: profile.avatarUrl,
          accountType: profile.accountType,
          followersCount: profile.followersCount,
          mediaCount: profile.mediaCount,
          viewCount: viewCountBigInt,
          verificationMethod: 'OAUTH',
          verificationStatus: nextStatus,
          encryptedAccessToken,
          encryptedRefreshToken,
          tokenExpiresAt: profile.tokenExpiresAt,
          tokenScopes: profile.tokenScopes,
          verifiedAt: meetsThreshold ? now : null,
          lastSyncedAt: now,
          rejectionReason,
          metadata: profile.rawProfile,
        },
      });

      const verification = await tx.socialVerification.create({
        data: {
          id: generateUuidV7(),
          socialAccountId: account.id,
          userId,
          platform: profile.platform,
          method: 'OAUTH',
          status: nextStatus,
          submittedHandle: profile.handle,
          normalizedHandle: profile.normalizedHandle,
          claimedPlatformUserId: profile.platformUserId,
          followersSnapshot: profile.followersCount,
          attemptsCount: 1,
          reviewedAt: now,
          decisionReason: meetsThreshold
            ? `Verified automatically via official ${profile.platform} OAuth 2.0.`
            : rejectionReason,
          metadata: profile.rawProfile,
        },
      });

      await this.repo.syncCreatorSocialLinksEntry(tx, userId, profile.platform, {
        handle: `@${profile.handle}`,
        profileUrl: profile.profileUrl,
        followersCount: profile.followersCount,
        verified: meetsThreshold,
        method: 'OAuth 2.0',
        lastVerifiedAt: meetsThreshold ? now.toISOString() : null,
      });

      const isCreatorVerified = await this.repo.syncCreatorVerifiedFlag(tx, userId);

      await this.repo.createAuditEntry(tx, {
        actorId: userId,
        action: meetsThreshold ? 'SOCIAL_OAUTH_VERIFIED' : 'SOCIAL_OAUTH_THRESHOLD_REJECTED',
        entityId: verification.id,
        metadata: {
          platform: profile.platform,
          handle: profile.handle,
          platformUserId: profile.platformUserId,
          followersCount: profile.followersCount,
          status: nextStatus,
        },
      });

      return { account, verification, isCreatorVerified };
    });

    return {
      account: mapSocialAccountDto(persisted.account),
      verification: mapSocialVerificationDto(persisted.verification),
      isCreatorVerified: persisted.isCreatorVerified,
      message: meetsThreshold
        ? `${profile.platform} account @${profile.handle} verified via OAuth 2.0.`
        : rejectionReason || 'Follower threshold not met.',
    };
  }

  // ==============================================================================
  // Mode B: Code-in-Bio Challenge Issue & Verification
  // ==============================================================================

  public async createBioChallenge(
    userId: string,
    input: CreateBioChallengeInput,
  ): Promise<BioChallengeResponse> {
    await this.assertNotInCooldown(userId, input.platform);

    let normalized: { handle: string; normalizedHandle: string; profileUrl: string };
    try {
      normalized = normalizeSocialHandle(input.platform, input.handle);
    } catch (err) {
      throw new BadRequestError(err instanceof Error ? err.message : 'Invalid handle format.');
    }

    await this.assertNoVerifiedDuplicate({
      platform: input.platform,
      userId,
      normalizedHandle: normalized.normalizedHandle,
    });

    const challengeCode = generateVerificationChallengeCode('CC', 6);
    const expiresAt = new Date(Date.now() + BIO_CHALLENGE_TTL_MS);

    const created = await this.repo.prisma.$transaction(async (tx: any) => {
      const account = await tx.socialAccount.upsert({
        where: { userId_platform: { userId, platform: input.platform } },
        update: {
          handle: normalized.handle,
          normalizedHandle: normalized.normalizedHandle,
          profileUrl: normalized.profileUrl,
          verificationMethod: 'CODE_IN_BIO',
          verificationStatus: 'CODE_ISSUED',
          rejectionReason: null,
        },
        create: {
          id: generateUuidV7(),
          userId,
          platform: input.platform,
          handle: normalized.handle,
          normalizedHandle: normalized.normalizedHandle,
          profileUrl: normalized.profileUrl,
          verificationMethod: 'CODE_IN_BIO',
          verificationStatus: 'CODE_ISSUED',
        },
      });

      const verification = await tx.socialVerification.create({
        data: {
          id: generateUuidV7(),
          socialAccountId: account.id,
          userId,
          platform: input.platform,
          method: 'CODE_IN_BIO',
          status: 'CODE_ISSUED',
          submittedHandle: normalized.handle,
          normalizedHandle: normalized.normalizedHandle,
          challengeCode,
          challengeExpiresAt: expiresAt,
        },
      });

      return verification;
    });

    const targetPlace =
      input.platform === 'YOUTUBE'
        ? 'your YouTube channel description (About tab)'
        : 'your Instagram bio';

    return {
      verificationId: created.id,
      platform: input.platform,
      handle: normalized.handle,
      normalizedHandle: normalized.normalizedHandle,
      profileUrl: normalized.profileUrl,
      challengeCode,
      expiresAt: expiresAt.toISOString(),
      status: 'CODE_ISSUED',
      instructions: `Add ${challengeCode} to ${targetPlace} for @${normalized.handle} within 24 hours, then tap Verify.`,
    };
  }

  public async verifyBioChallenge(
    userId: string,
    input: VerifyBioChallengeInput,
  ): Promise<CompleteSocialVerificationResult> {
    await this.assertNotInCooldown(userId, input.platform);

    let normalized: { handle: string; normalizedHandle: string; profileUrl: string };
    try {
      normalized = normalizeSocialHandle(input.platform, input.handle);
    } catch (err) {
      throw new BadRequestError(err instanceof Error ? err.message : 'Invalid handle format.');
    }

    if (input.proofMediaId) {
      const asset = await this.repo.findMediaAssetForUser(input.proofMediaId, userId);
      if (!asset) {
        throw new BadRequestError('Uploaded screenshot proof media asset was not found.');
      }
    }

    let verification = await this.repo.findLatestChallengeForUser(
      userId,
      input.platform,
      normalized.normalizedHandle,
    );

    if (!verification && !input.challengeCode) {
      throw new BadRequestError(
        `No active bio verification challenge found for @${normalized.handle}. Request a challenge code first.`,
      );
    }

    if (
      verification?.challengeExpiresAt &&
      verification.challengeExpiresAt.getTime() < Date.now()
    ) {
      await this.repo.prisma.socialVerification.update({
        where: { id: verification.id },
        data: { status: 'EXPIRED', decisionReason: 'Challenge code expired after 24 hours.' },
      });
      throw new BadRequestError(
        'Your verification challenge code has expired after 24 hours. Please generate a new code.',
      );
    }

    const challengeCode = (
      input.challengeCode?.trim() ||
      verification?.challengeCode ||
      ''
    ).toUpperCase();

    if (!challengeCode) {
      throw new BadRequestError('A valid challenge code (#CC-XXXXXX) is required.');
    }

    if (
      verification?.challengeCode &&
      input.challengeCode &&
      verification.challengeCode.toUpperCase() !== input.challengeCode.trim().toUpperCase()
    ) {
      throw new BadRequestError('Submitted challenge code does not match the active issued code.');
    }

    const verifier = this.getVerifier(input.platform);
    const check = await verifier.verifyBioChallenge({
      handle: normalized.handle,
      normalizedHandle: normalized.normalizedHandle,
      profileUrl: normalized.profileUrl,
      challengeCode,
      submittedBioText: input.bioText,
      proofMediaId: input.proofMediaId,
      proofUrl: input.proofUrl,
    });

    await this.assertNoVerifiedDuplicate({
      platform: input.platform,
      userId,
      platformUserId: check.platformUserId,
      normalizedHandle: check.normalizedHandle,
    });

    const minFollowers = await this.getMinFollowerThreshold(input.platform);
    const belowMinFollowers = check.followersCount !== null && check.followersCount < minFollowers;

    let nextStatus: SocialVerificationStatusType;
    let decisionReason: string | null = null;
    let responseMessage: string;

    if (belowMinFollowers) {
      nextStatus = 'REJECTED';
      decisionReason = `${input.platform} account requires at least ${minFollowers} followers (found ${check.followersCount}).`;
      responseMessage = decisionReason;
    } else if (check.verifiedAutomatically) {
      nextStatus = 'VERIFIED';
      decisionReason = `Verified automatically via ${input.platform} bio challenge match.`;
      responseMessage = `${input.platform} account @${check.handle} is now verified.`;
    } else if (check.requiresManualReview) {
      nextStatus = 'PENDING_REVIEW';
      decisionReason =
        'Submitted to the CreatorPeep moderation queue (ADM-17 / ADM-18) for verification review.';
      responseMessage = `Your ${input.platform} verification for @${check.handle} is queued for admin review.`;
    } else {
      throw new BadRequestError(
        check.failureReason ||
          `Could not verify code ${challengeCode} in @${normalized.handle}'s public bio yet.`,
      );
    }

    const now = new Date();
    const persisted = await this.repo.prisma.$transaction(async (tx: any) => {
      const viewCountBigInt = check.viewCount ? BigInt(check.viewCount) : null;
      const account = await tx.socialAccount.upsert({
        where: { userId_platform: { userId, platform: input.platform } },
        update: {
          platformUserId: check.platformUserId ?? undefined,
          handle: check.handle,
          normalizedHandle: check.normalizedHandle,
          displayName: check.displayName,
          profileUrl: check.profileUrl,
          avatarUrl: check.avatarUrl,
          followersCount: check.followersCount,
          mediaCount: check.mediaCount,
          viewCount: viewCountBigInt,
          verificationMethod: 'CODE_IN_BIO',
          verificationStatus: nextStatus,
          verifiedAt: nextStatus === 'VERIFIED' ? now : null,
          lastSyncedAt: now,
          rejectionReason: nextStatus === 'REJECTED' ? decisionReason : null,
          metadata: check.rawSnapshot,
        },
        create: {
          id: generateUuidV7(),
          userId,
          platform: input.platform,
          platformUserId: check.platformUserId,
          handle: check.handle,
          normalizedHandle: check.normalizedHandle,
          displayName: check.displayName,
          profileUrl: check.profileUrl,
          avatarUrl: check.avatarUrl,
          followersCount: check.followersCount,
          mediaCount: check.mediaCount,
          viewCount: viewCountBigInt,
          verificationMethod: 'CODE_IN_BIO',
          verificationStatus: nextStatus,
          verifiedAt: nextStatus === 'VERIFIED' ? now : null,
          lastSyncedAt: now,
          rejectionReason: nextStatus === 'REJECTED' ? decisionReason : null,
          metadata: check.rawSnapshot,
        },
      });

      const savedVerification = verification
        ? await tx.socialVerification.update({
            where: { id: verification.id },
            data: {
              socialAccountId: account.id,
              status: nextStatus,
              submittedHandle: check.handle,
              normalizedHandle: check.normalizedHandle,
              claimedPlatformUserId: check.platformUserId,
              followersSnapshot: check.followersCount,
              bioSnippetSnapshot: check.bioSnippetSnapshot,
              proofMediaId: input.proofMediaId ?? verification.proofMediaId,
              proofUrl: input.proofUrl ?? verification.proofUrl,
              attemptsCount: { increment: 1 },
              decisionReason,
              reviewedAt: nextStatus === 'VERIFIED' || nextStatus === 'REJECTED' ? now : null,
              metadata: {
                ...(check.rawSnapshot || {}),
                challengeMatched: check.matchedChallenge,
              },
            },
          })
        : await tx.socialVerification.create({
            data: {
              id: generateUuidV7(),
              socialAccountId: account.id,
              userId,
              platform: input.platform,
              method: 'CODE_IN_BIO',
              status: nextStatus,
              submittedHandle: check.handle,
              normalizedHandle: check.normalizedHandle,
              challengeCode,
              challengeExpiresAt: new Date(Date.now() + BIO_CHALLENGE_TTL_MS),
              claimedPlatformUserId: check.platformUserId,
              followersSnapshot: check.followersCount,
              bioSnippetSnapshot: check.bioSnippetSnapshot,
              proofMediaId: input.proofMediaId ?? null,
              proofUrl: input.proofUrl ?? null,
              attemptsCount: 1,
              decisionReason,
              reviewedAt: nextStatus === 'VERIFIED' || nextStatus === 'REJECTED' ? now : null,
              metadata: {
                ...(check.rawSnapshot || {}),
                challengeMatched: check.matchedChallenge,
              },
            },
          });

      await this.repo.syncCreatorSocialLinksEntry(tx, userId, input.platform, {
        handle: `@${check.handle}`,
        profileUrl: check.profileUrl,
        followersCount: check.followersCount,
        verified: nextStatus === 'VERIFIED',
        method: 'Code in Bio',
        lastVerifiedAt: nextStatus === 'VERIFIED' ? now.toISOString() : null,
      });

      const isCreatorVerified = await this.repo.syncCreatorVerifiedFlag(tx, userId);

      await this.repo.createAuditEntry(tx, {
        actorId: userId,
        action:
          nextStatus === 'VERIFIED'
            ? 'SOCIAL_BIO_AUTO_VERIFIED'
            : nextStatus === 'PENDING_REVIEW'
              ? 'SOCIAL_BIO_SUBMITTED_FOR_REVIEW'
              : 'SOCIAL_BIO_REJECTED',
        entityId: savedVerification.id,
        metadata: {
          platform: input.platform,
          handle: check.handle,
          matchedChallenge: check.matchedChallenge,
          followersCount: check.followersCount,
        },
      });

      return { account, verification: savedVerification, isCreatorVerified };
    });

    return {
      account: mapSocialAccountDto(persisted.account),
      verification: mapSocialVerificationDto(persisted.verification),
      isCreatorVerified: persisted.isCreatorVerified,
      message: responseMessage,
    };
  }

  // ==============================================================================
  // Flutter Backward-Compatible Endpoints (/api/v1/profiles/verification/*)
  // ==============================================================================

  public async submitLegacyCreatorVerification(
    userId: string,
    input: { platform: string; handle: string; code: string },
  ) {
    const rawPlatform = input.platform.trim().toUpperCase();
    const normalized = normalizeSocialHandle(
      rawPlatform === 'YOUTUBE' ? 'YOUTUBE' : 'INSTAGRAM',
      input.handle,
    );

    if (rawPlatform !== 'YOUTUBE' && rawPlatform !== 'INSTAGRAM') {
      // Unsupported legacy platform fallback preserves compatible response
      return {
        success: true,
        state: 'UNDER_REVIEW',
        submittedAccount: `${input.platform} @${normalized.handle}`,
        oneTimeCode: input.code,
      };
    }

    const platform = rawPlatform as SocialPlatformType;
    const result = await this.verifyBioChallenge(userId, {
      platform,
      handle: normalized.handle,
      challengeCode: input.code.trim().startsWith('#')
        ? input.code.trim()
        : `#${input.code.trim()}`,
    }).catch(async (err) => {
      // If bio check failed automatic YouTube API lookup because user tapped Submit Before updating,
      // store cleanly as PENDING_REVIEW so Flutter shows UNDER_REVIEW rather than breaking UI
      if (err instanceof BadRequestError) {
        const account = await this.repo.prisma.socialAccount.upsert({
          where: { userId_platform: { userId, platform } },
          update: {
            handle: normalized.handle,
            normalizedHandle: normalized.normalizedHandle,
            profileUrl: normalized.profileUrl,
            verificationMethod: 'CODE_IN_BIO',
            verificationStatus: 'PENDING_REVIEW',
          },
          create: {
            id: generateUuidV7(),
            userId,
            platform,
            handle: normalized.handle,
            normalizedHandle: normalized.normalizedHandle,
            profileUrl: normalized.profileUrl,
            verificationMethod: 'CODE_IN_BIO',
            verificationStatus: 'PENDING_REVIEW',
          },
        });
        const v = await this.repo.prisma.socialVerification.create({
          data: {
            id: generateUuidV7(),
            socialAccountId: account.id,
            userId,
            platform,
            method: 'CODE_IN_BIO',
            status: 'PENDING_REVIEW',
            submittedHandle: normalized.handle,
            normalizedHandle: normalized.normalizedHandle,
            challengeCode: input.code,
            challengeExpiresAt: new Date(Date.now() + BIO_CHALLENGE_TTL_MS),
            attemptsCount: 1,
          },
        });
        return {
          account: mapSocialAccountDto(account),
          verification: mapSocialVerificationDto(v),
          isCreatorVerified: false,
          message: 'Queued for review.',
        };
      }
      throw err;
    });

    return {
      success: true,
      state: result.verification.status === 'VERIFIED' ? 'APPROVED' : 'UNDER_REVIEW',
      submittedAccount: `${input.platform} @${result.account.handle}`,
      oneTimeCode: result.verification.challengeCode || input.code,
      isVerified: result.isCreatorVerified,
    };
  }

  public async getLegacyVerificationStatus(userId: string) {
    const data = await this.repo.listUserAccountsAndVerifications(userId);
    const latest = data.verifications[0] ?? null;

    if (data.isCreatorVerified || data.accounts.some((a) => a.verificationStatus === 'VERIFIED')) {
      const verifiedAcc =
        data.accounts.find((a) => a.verificationStatus === 'VERIFIED') || data.accounts[0];
      return {
        state: 'APPROVED',
        isVerified: true,
        submittedAccount: verifiedAcc ? `${verifiedAcc.platform} @${verifiedAcc.handle}` : null,
        oneTimeCode: latest?.challengeCode ?? null,
        submittedDate: verifiedAcc?.verifiedAt?.toISOString() ?? null,
        attemptsRemaining: 3,
      };
    }

    if (latest) {
      const state =
        latest.status === 'PENDING_REVIEW' || latest.status === 'CODE_ISSUED'
          ? 'UNDER_REVIEW'
          : latest.status === 'REJECTED'
            ? 'CHANGES_NEEDED'
            : 'NOT_STARTED';
      return {
        state,
        isVerified: false,
        submittedAccount: `${latest.platform} @${latest.submittedHandle}`,
        oneTimeCode: latest.challengeCode ?? null,
        submittedDate: latest.createdAt.toISOString(),
        attemptsRemaining: Math.max(0, 3 - (latest.attemptsCount ?? 0)),
      };
    }

    return {
      state: 'NOT_STARTED',
      isVerified: false,
      attemptsRemaining: 3,
    };
  }

  // ==============================================================================
  // Admin Verification Queue (ADM-17 & ADM-18)
  // ==============================================================================

  private async mapAdminQueueItem(row: any): Promise<AdminVerificationQueueItem> {
    const meta =
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {};
    let challengeMatched = Boolean(meta.challengeMatched);
    if (!challengeMatched && row.challengeCode && row.bioSnippetSnapshot) {
      challengeMatched = String(row.bioSnippetSnapshot)
        .toUpperCase()
        .includes(String(row.challengeCode).toUpperCase());
    }

    let proofMediaPresignedUrl: string | null = null;
    if (row.proofMedia?.storageKey && row.proofMedia.status === 'ACTIVE') {
      try {
        proofMediaPresignedUrl = await this.getSignedReadUrlFn(
          row.proofMedia.storageKey,
          PRESIGNED_READ_TTL_SECONDS,
        );
      } catch {
        proofMediaPresignedUrl = null;
      }
    }

    const fullName =
      [row.user?.firstName, row.user?.lastName].filter(Boolean).join(' ').trim() || null;
    const createdMs = new Date(row.createdAt).getTime();
    const endMs = row.reviewedAt ? new Date(row.reviewedAt).getTime() : Date.now();
    const slaHoursElapsed = Math.max(
      0,
      Number(((endMs - createdMs) / (1000 * 60 * 60)).toFixed(1)),
    );

    return {
      id: row.id,
      userId: row.userId,
      userEmail: row.user?.email || '',
      userFullName: fullName,
      userHandle: null,
      socialAccountId: row.socialAccountId ?? null,
      platform: row.platform,
      method: row.method,
      status: row.status,
      submittedHandle: row.submittedHandle,
      profileUrl: row.socialAccount?.profileUrl ?? null,
      challengeCode: row.challengeCode ?? null,
      challengeMatched,
      followersSnapshot: row.followersSnapshot ?? row.socialAccount?.followersCount ?? null,
      bioSnippetSnapshot: row.bioSnippetSnapshot ?? null,
      proofUrl: row.proofUrl ?? null,
      proofMediaPresignedUrl,
      attemptsCount: row.attemptsCount ?? 0,
      decisionReason: row.decisionReason ?? null,
      reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
      reviewedByEmail: row.reviewedBy?.email ?? null,
      slaHoursElapsed,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  public async listAdminVerifications(
    query: AdminVerificationQueueQuery,
  ): Promise<AdminVerificationQueueResponse> {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(Math.max(1, query.limit || 20), 100);
    const skip = (page - 1) * limit;

    const raw = await this.repo.listAdminVerifications({
      platform: query.platform && query.platform !== 'ALL' ? query.platform : undefined,
      method: query.method && query.method !== 'ALL' ? query.method : undefined,
      status: query.status && query.status !== 'ALL' ? query.status : undefined,
      search: query.search,
      skip,
      take: limit,
    });

    const items = await Promise.all(raw.items.map((row) => this.mapAdminQueueItem(row)));

    return {
      items,
      total: raw.total,
      page,
      limit,
      counts: raw.counts,
    };
  }

  public async decideAdminVerification(
    verificationId: string,
    adminUserId: string,
    input: AdminVerificationDecisionInput,
    ipAddress?: string,
  ): Promise<AdminVerificationDecisionResponse> {
    const existing = await this.repo.findVerificationByIdWithRelations(verificationId);
    if (!existing) {
      throw new NotFoundError('Social verification submission not found.');
    }

    const isApprove = input.decision === 'APPROVE';
    const trimmedReason = (input.reason ?? '').trim();
    if (!isApprove && trimmedReason.length < 5) {
      throw new BadRequestError(
        'A rejection reason of at least 5 characters is required when rejecting a verification.',
      );
    }

    if (isApprove) {
      await this.assertNoVerifiedDuplicate({
        platform: existing.platform,
        userId: existing.userId,
        platformUserId: existing.claimedPlatformUserId,
        normalizedHandle: existing.normalizedHandle,
      });
    }

    const now = new Date();
    const cooldownHours = input.cooldownHours ?? DEFAULT_REJECTION_COOLDOWN_HOURS;
    const cooldownUntil =
      !isApprove && cooldownHours > 0
        ? new Date(now.getTime() + cooldownHours * 60 * 60 * 1000)
        : null;
    const nextStatus: SocialVerificationStatusType = isApprove ? 'VERIFIED' : 'REJECTED';
    const finalReason =
      trimmedReason || (isApprove ? 'Approved after manual verification review.' : 'Rejected.');

    const updated = await this.repo.prisma.$transaction(async (tx: any) => {
      const normalized = normalizeSocialHandle(existing.platform, existing.submittedHandle);
      let socialAccountId = existing.socialAccountId;

      if (socialAccountId) {
        await tx.socialAccount.update({
          where: { id: socialAccountId },
          data: {
            verificationStatus: nextStatus,
            verifiedAt: isApprove ? now : null,
            cooldownUntil: isApprove ? null : cooldownUntil,
            rejectionReason: isApprove ? null : finalReason,
            lastSyncedAt: now,
          },
        });
      } else {
        const upsertedAcc = await tx.socialAccount.upsert({
          where: { userId_platform: { userId: existing.userId, platform: existing.platform } },
          update: {
            handle: normalized.handle,
            normalizedHandle: normalized.normalizedHandle,
            profileUrl: normalized.profileUrl,
            verificationMethod: existing.method,
            verificationStatus: nextStatus,
            verifiedAt: isApprove ? now : null,
            cooldownUntil: isApprove ? null : cooldownUntil,
            rejectionReason: isApprove ? null : finalReason,
            lastSyncedAt: now,
          },
          create: {
            id: generateUuidV7(),
            userId: existing.userId,
            platform: existing.platform,
            handle: normalized.handle,
            normalizedHandle: normalized.normalizedHandle,
            profileUrl: normalized.profileUrl,
            verificationMethod: existing.method,
            verificationStatus: nextStatus,
            verifiedAt: isApprove ? now : null,
            cooldownUntil: isApprove ? null : cooldownUntil,
            rejectionReason: isApprove ? null : finalReason,
            lastSyncedAt: now,
          },
        });
        socialAccountId = upsertedAcc.id;
      }

      const updatedVerification = await tx.socialVerification.update({
        where: { id: verificationId },
        data: {
          socialAccountId,
          status: nextStatus,
          reviewedById: adminUserId,
          reviewedAt: now,
          decisionReason: finalReason,
        },
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          socialAccount: {
            select: {
              id: true,
              handle: true,
              profileUrl: true,
              followersCount: true,
              verificationStatus: true,
            },
          },
          reviewedBy: { select: { id: true, email: true } },
          proofMedia: { select: { id: true, storageKey: true, status: true } },
        },
      });

      await this.repo.syncCreatorSocialLinksEntry(tx, existing.userId, existing.platform, {
        handle: `@${normalized.handle}`,
        profileUrl: normalized.profileUrl,
        followersCount:
          existing.followersSnapshot ?? existing.socialAccount?.followersCount ?? null,
        verified: isApprove,
        method: existing.method === 'OAUTH' ? 'OAuth 2.0' : 'Code in Bio',
        lastVerifiedAt: isApprove ? now.toISOString() : null,
      });

      const isCreatorVerified = await this.repo.syncCreatorVerifiedFlag(tx, existing.userId);

      await tx.notification.create({
        data: {
          id: generateUuidV7(),
          userId: existing.userId,
          type: 'SYSTEM_ANNOUNCEMENT',
          title: isApprove
            ? `${existing.platform} Account Verified`
            : `${existing.platform} Verification Needs Attention`,
          body: isApprove
            ? `Your ${existing.platform} account (@${existing.submittedHandle}) is now verified on CreatorPeep.`
            : `Your ${existing.platform} verification (@${existing.submittedHandle}) was rejected: ${finalReason}`,
          data: {
            verificationId,
            platform: existing.platform,
            status: nextStatus,
          },
        },
      });

      await this.repo.createAuditEntry(tx, {
        actorId: adminUserId,
        action: isApprove ? 'ADMIN_VERIFICATION_APPROVED' : 'ADMIN_VERIFICATION_REJECTED',
        entityId: verificationId,
        ipAddress,
        metadata: {
          targetUserId: existing.userId,
          platform: existing.platform,
          handle: existing.submittedHandle,
          previousStatus: existing.status,
          newStatus: nextStatus,
          reason: finalReason,
          cooldownHours: isApprove ? 0 : cooldownHours,
        },
      });

      return { updatedVerification, isCreatorVerified };
    });

    const mapped = await this.mapAdminQueueItem(updated.updatedVerification);

    if (isApprove && updated.isCreatorVerified) {
      void notificationsService.enqueueSafe({
        recipientId: existing.userId,
        actorId: adminUserId,
        type: 'ACCOUNT_VERIFIED',
        title: 'Account Verified',
        body: 'Your CreatorPeep account is now verified',
        entityType: 'User',
        entityId: existing.userId,
        deepLink: '/profile',
        bucketTimestamp: verificationId,
        data: { verificationId, platform: existing.platform },
      });
    }

    return {
      verification: mapped,
      isCreatorVerified: updated.isCreatorVerified,
      auditLogged: true,
    };
  }
}

export const socialVerificationService = new SocialVerificationService();
