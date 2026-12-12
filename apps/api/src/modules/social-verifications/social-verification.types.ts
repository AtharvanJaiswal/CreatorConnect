import type { SocialPlatformType, SocialVerificationStatusType } from '@creatorconnect/contracts';

export interface OAuthStatePayload {
  userId: string;
  platform: SocialPlatformType;
  redirectUri: string;
  issuedAt: string;
}

export interface VerifiedSocialProfilePayload {
  platform: SocialPlatformType;
  platformUserId: string;
  handle: string;
  normalizedHandle: string;
  displayName: string | null;
  profileUrl: string;
  avatarUrl: string | null;
  accountType: string | null;
  followersCount: number | null;
  mediaCount: number | null;
  viewCount: string | null;
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: Date | null;
  tokenScopes: string[];
  rawProfile: Record<string, unknown>;
}

export interface BioChallengeCheckParams {
  handle: string;
  normalizedHandle: string;
  profileUrl: string;
  challengeCode: string;
  submittedBioText?: string | undefined;
  proofMediaId?: string | undefined;
  proofUrl?: string | undefined;
}

export interface BioChallengeCheckResult {
  verifiedAutomatically: boolean;
  matchedChallenge: boolean;
  requiresManualReview: boolean;
  platformUserId: string | null;
  handle: string;
  normalizedHandle: string;
  displayName: string | null;
  profileUrl: string;
  avatarUrl: string | null;
  followersCount: number | null;
  mediaCount: number | null;
  viewCount: string | null;
  bioSnippetSnapshot: string | null;
  failureReason: string | null;
  rawSnapshot: Record<string, unknown>;
}

export interface SocialPlatformVerifier {
  readonly platform: SocialPlatformType;
  isOAuthConfigured(): boolean;
  buildOAuthUrl(params: { state: string; redirectUri: string }): string;
  exchangeAndFetchProfile(params: {
    code: string;
    redirectUri: string;
  }): Promise<VerifiedSocialProfilePayload>;
  verifyBioChallenge(params: BioChallengeCheckParams): Promise<BioChallengeCheckResult>;
}

export interface OAuthStateStore {
  save(state: string, payload: OAuthStatePayload, ttlSeconds?: number): Promise<void>;
  consume(state: string): Promise<OAuthStatePayload | null>;
}

export const ALLOWED_SOCIAL_STATUS_TRANSITIONS: Record<
  SocialVerificationStatusType,
  SocialVerificationStatusType[]
> = {
  UNVERIFIED: ['CODE_ISSUED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'],
  CODE_ISSUED: ['CODE_ISSUED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED', 'EXPIRED'],
  PENDING_REVIEW: ['VERIFIED', 'REJECTED', 'EXPIRED'],
  VERIFIED: ['VERIFIED', 'UNVERIFIED', 'REJECTED'],
  REJECTED: ['CODE_ISSUED', 'PENDING_REVIEW', 'VERIFIED'],
  EXPIRED: ['CODE_ISSUED', 'PENDING_REVIEW', 'VERIFIED'],
};
