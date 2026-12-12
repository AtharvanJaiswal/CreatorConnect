import { normalizeSocialHandle } from '@creatorconnect/utils';
import { AppError, BadRequestError } from '../../errors/app-error.js';
import {
  fetchJsonWithBackoff,
  fetchTextBestEffort,
  type ResilientFetchOptions,
} from './http-retry.js';
import type {
  BioChallengeCheckParams,
  BioChallengeCheckResult,
  SocialPlatformVerifier,
  VerifiedSocialProfilePayload,
} from './social-verification.types.js';

export interface InstagramVerifierConfig {
  appId?: string | undefined;
  appSecret?: string | undefined;
  fetchOptions?: ResilientFetchOptions | undefined;
}

interface InstagramShortTokenResponse {
  access_token?: string;
  user_id?: string | number;
  permissions?: string | string[];
}

interface InstagramLongTokenResponse {
  access_token?: string;
  token_type?: string;
  expires_in?: number;
}

interface InstagramProfileResponse {
  id?: string;
  user_id?: string;
  username?: string;
  name?: string;
  account_type?: string;
  profile_picture_url?: string;
  followers_count?: number;
  media_count?: number;
}

const SIXTY_DAYS_SECONDS = 60 * 24 * 60 * 60;

function normalizeOptionalSecret(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('CHANGE_ME') ||
    trimmed.startsWith('<') ||
    trimmed === 'UNCONFIGURED'
  ) {
    return '';
  }
  return trimmed;
}

export class InstagramVerificationProvider implements SocialPlatformVerifier {
  public readonly platform = 'INSTAGRAM' as const;

  constructor(private readonly config: InstagramVerifierConfig = {}) {}

  private get appId(): string {
    return normalizeOptionalSecret(this.config.appId ?? process.env.META_APP_ID);
  }

  private get appSecret(): string {
    return normalizeOptionalSecret(this.config.appSecret ?? process.env.META_APP_SECRET);
  }

  public isOAuthConfigured(): boolean {
    return Boolean(this.appId && this.appSecret);
  }

  public buildOAuthUrl(params: { state: string; redirectUri: string }): string {
    if (!this.appId) {
      throw new AppError(
        503,
        'INSTAGRAM_OAUTH_NOT_CONFIGURED',
        'Instagram OAuth Not Configured',
        'Meta/Instagram OAuth client credentials are not configured on the server. Use Code-in-Bio verification instead.',
      );
    }

    const url = new URL('https://www.instagram.com/oauth/authorize');
    url.searchParams.set('client_id', this.appId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'instagram_business_basic');
    url.searchParams.set('state', params.state);
    return url.toString();
  }

  public async exchangeAndFetchProfile(params: {
    code: string;
    redirectUri: string;
  }): Promise<VerifiedSocialProfilePayload> {
    if (!this.appId || !this.appSecret) {
      throw new AppError(
        503,
        'INSTAGRAM_OAUTH_NOT_CONFIGURED',
        'Instagram OAuth Not Configured',
        'Meta/Instagram OAuth client credentials are not configured on the server.',
      );
    }

    const form = new URLSearchParams({
      client_id: this.appId,
      client_secret: this.appSecret,
      grant_type: 'authorization_code',
      redirect_uri: params.redirectUri,
      code: params.code,
    });

    const shortRes = await fetchJsonWithBackoff<InstagramShortTokenResponse>(
      'https://api.instagram.com/oauth/access_token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      },
      this.config.fetchOptions,
    );

    const shortToken = shortRes.data.access_token;
    if (!shortToken) {
      throw new BadRequestError('Instagram OAuth exchange did not return a short-lived token.');
    }

    let finalToken = shortToken;
    let expiresInSec = SIXTY_DAYS_SECONDS;

    try {
      const longUrl = new URL('https://graph.instagram.com/access_token');
      longUrl.searchParams.set('grant_type', 'ig_exchange_token');
      longUrl.searchParams.set('client_secret', this.appSecret);
      longUrl.searchParams.set('access_token', shortToken);

      const longRes = await fetchJsonWithBackoff<InstagramLongTokenResponse>(
        longUrl.toString(),
        { method: 'GET' },
        this.config.fetchOptions,
      );
      if (longRes.data.access_token) {
        finalToken = longRes.data.access_token;
      }
      if (typeof longRes.data.expires_in === 'number' && longRes.data.expires_in > 0) {
        expiresInSec = longRes.data.expires_in;
      }
    } catch {
      // Retain short-lived token if long-lived upgrade is unsupported in test/sandbox
      expiresInSec = 3600;
    }

    const profileUrl = new URL('https://graph.instagram.com/me');
    profileUrl.searchParams.set(
      'fields',
      'user_id,username,name,account_type,profile_picture_url,followers_count,media_count',
    );
    profileUrl.searchParams.set('access_token', finalToken);

    const profileRes = await fetchJsonWithBackoff<InstagramProfileResponse>(
      profileUrl.toString(),
      { method: 'GET' },
      this.config.fetchOptions,
    );

    const igUserId =
      profileRes.data.user_id ||
      profileRes.data.id ||
      (shortRes.data.user_id !== undefined ? String(shortRes.data.user_id) : '');
    const username = profileRes.data.username;

    if (!igUserId || !username) {
      throw new BadRequestError(
        'Instagram Graph API did not return user_id and username for the authorized account.',
      );
    }

    const normalized = normalizeSocialHandle('INSTAGRAM', username);
    const permissions = Array.isArray(shortRes.data.permissions)
      ? shortRes.data.permissions
      : typeof shortRes.data.permissions === 'string'
        ? shortRes.data.permissions.split(/[,\s]+/).filter(Boolean)
        : ['instagram_business_basic'];

    return {
      platform: 'INSTAGRAM',
      platformUserId: String(igUserId),
      handle: normalized.handle,
      normalizedHandle: normalized.normalizedHandle,
      displayName: profileRes.data.name ?? null,
      profileUrl: normalized.profileUrl,
      avatarUrl: profileRes.data.profile_picture_url ?? null,
      accountType: profileRes.data.account_type ?? null,
      followersCount:
        typeof profileRes.data.followers_count === 'number'
          ? profileRes.data.followers_count
          : null,
      mediaCount:
        typeof profileRes.data.media_count === 'number' ? profileRes.data.media_count : null,
      viewCount: null,
      accessToken: finalToken,
      refreshToken: null,
      tokenExpiresAt: new Date(Date.now() + expiresInSec * 1000),
      tokenScopes: permissions,
      rawProfile: {
        igUserId: String(igUserId),
        username: normalized.handle,
        accountType: profileRes.data.account_type ?? null,
      },
    };
  }

  public async verifyBioChallenge(
    params: BioChallengeCheckParams,
  ): Promise<BioChallengeCheckResult> {
    const codeUpper = params.challengeCode.trim().toUpperCase();
    const publicProfileRes = await fetchTextBestEffort(params.profileUrl, this.config.fetchOptions);

    let extractedBio: string | null = null;
    if (publicProfileRes.ok && publicProfileRes.text) {
      const ogDescMatch = publicProfileRes.text.match(
        /<meta[^>]+(?:property=["']og:description["']|name=["']description["'])[^>]+content=["']([^"']+)["']/i,
      );
      if (ogDescMatch?.[1]) {
        extractedBio = ogDescMatch[1];
      }
    }

    const liveMatched = Boolean(extractedBio && extractedBio.toUpperCase().includes(codeUpper));
    const submittedMatched = Boolean(
      params.submittedBioText && params.submittedBioText.toUpperCase().includes(codeUpper),
    );

    if (liveMatched) {
      return {
        verifiedAutomatically: true,
        matchedChallenge: true,
        requiresManualReview: false,
        platformUserId: null,
        handle: params.handle,
        normalizedHandle: params.normalizedHandle,
        displayName: null,
        profileUrl: params.profileUrl,
        avatarUrl: null,
        followersCount: parseFollowersFromInstagramMeta(extractedBio),
        mediaCount: null,
        viewCount: null,
        bioSnippetSnapshot: extractedBio?.slice(0, 1000) ?? null,
        failureReason: null,
        rawSnapshot: {
          source: 'instagram_public_meta',
          httpStatus: publicProfileRes.status,
          liveMatched: true,
        },
      };
    }

    // Meta frequently blocks unauthenticated profile scrapes with 403/429/login walls;
    // gracefully route to Admin Verification Queue (ADM-17 / ADM-18) with captured proof/snippet.
    return {
      verifiedAutomatically: false,
      matchedChallenge: submittedMatched,
      requiresManualReview: true,
      platformUserId: null,
      handle: params.handle,
      normalizedHandle: params.normalizedHandle,
      displayName: null,
      profileUrl: params.profileUrl,
      avatarUrl: null,
      followersCount: parseFollowersFromInstagramMeta(extractedBio),
      mediaCount: null,
      viewCount: null,
      bioSnippetSnapshot: (extractedBio || params.submittedBioText || '').slice(0, 1000) || null,
      failureReason: null,
      rawSnapshot: {
        source: publicProfileRes.ok
          ? 'instagram_public_no_match_manual_fallback'
          : 'meta_blocked_manual_queue',
        httpStatus: publicProfileRes.status,
        submittedMatched,
        hasProofMedia: Boolean(params.proofMediaId || params.proofUrl),
      },
    };
  }
}

function parseFollowersFromInstagramMeta(metaDesc: string | null): number | null {
  if (!metaDesc) return null;
  const match = metaDesc.match(/([\d.,]+)\s*([KMB])?\s+Followers/i);
  if (!match?.[1]) return null;
  const base = Number.parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(base)) return null;
  const suffix = (match[2] ?? '').toUpperCase();
  const multiplier =
    suffix === 'K' ? 1_000 : suffix === 'M' ? 1_000_000 : suffix === 'B' ? 1_000_000_000 : 1;
  return Math.round(base * multiplier);
}
