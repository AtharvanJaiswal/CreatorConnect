import { normalizeSocialHandle } from '@creatorconnect/utils';
import { AppError, BadRequestError } from '../../errors/app-error.js';
import { fetchJsonWithBackoff, type ResilientFetchOptions } from './http-retry.js';
import type {
  BioChallengeCheckParams,
  BioChallengeCheckResult,
  SocialPlatformVerifier,
  VerifiedSocialProfilePayload,
} from './social-verification.types.js';

export interface YouTubeVerifierConfig {
  clientId?: string | undefined;
  clientSecret?: string | undefined;
  apiKey?: string | undefined;
  fetchOptions?: ResilientFetchOptions | undefined;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
}

interface YouTubeChannelItem {
  id: string;
  snippet?: {
    title?: string;
    description?: string;
    customUrl?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  statistics?: {
    viewCount?: string;
    subscriberCount?: string;
    videoCount?: string;
  };
}

interface YouTubeChannelsListResponse {
  items?: YouTubeChannelItem[];
}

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

export class YouTubeVerificationProvider implements SocialPlatformVerifier {
  public readonly platform = 'YOUTUBE' as const;

  constructor(private readonly config: YouTubeVerifierConfig = {}) {}

  private get clientId(): string {
    return normalizeOptionalSecret(this.config.clientId ?? process.env.GOOGLE_CLIENT_ID);
  }

  private get clientSecret(): string {
    return normalizeOptionalSecret(this.config.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET);
  }

  private get apiKey(): string {
    return normalizeOptionalSecret(this.config.apiKey ?? process.env.YOUTUBE_API_KEY);
  }

  public isOAuthConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
  }

  public buildOAuthUrl(params: { state: string; redirectUri: string }): string {
    if (!this.clientId) {
      throw new AppError(
        503,
        'YOUTUBE_OAUTH_NOT_CONFIGURED',
        'YouTube OAuth Not Configured',
        'Google/YouTube OAuth client credentials are not configured on the server. Use Code-in-Bio verification instead.',
      );
    }

    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', this.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly');
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('include_granted_scopes', 'true');
    url.searchParams.set('state', params.state);
    return url.toString();
  }

  public async exchangeAndFetchProfile(params: {
    code: string;
    redirectUri: string;
  }): Promise<VerifiedSocialProfilePayload> {
    if (!this.clientId || !this.clientSecret) {
      throw new AppError(
        503,
        'YOUTUBE_OAUTH_NOT_CONFIGURED',
        'YouTube OAuth Not Configured',
        'Google/YouTube OAuth client credentials are not configured on the server.',
      );
    }

    const tokenForm = new URLSearchParams({
      code: params.code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
    });

    const tokenResult = await fetchJsonWithBackoff<GoogleTokenResponse>(
      'https://oauth2.googleapis.com/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenForm.toString(),
      },
      this.config.fetchOptions,
    );

    const accessToken = tokenResult.data.access_token;
    if (!accessToken) {
      throw new BadRequestError('Google OAuth token exchange did not return an access token.');
    }

    const channelResult = await fetchJsonWithBackoff<YouTubeChannelsListResponse>(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      },
      this.config.fetchOptions,
    );

    const channel = channelResult.data.items?.[0];
    if (!channel?.id) {
      throw new BadRequestError(
        'No YouTube channel was found on the authenticated Google account.',
      );
    }

    const rawHandle = channel.snippet?.customUrl?.trim() || channel.id;
    const normalized = normalizeSocialHandle('YOUTUBE', rawHandle);
    const followersCount = parseNullableInt(channel.statistics?.subscriberCount);
    const mediaCount = parseNullableInt(channel.statistics?.videoCount);
    const viewCount = channel.statistics?.viewCount ?? null;
    const avatarUrl =
      channel.snippet?.thumbnails?.high?.url ||
      channel.snippet?.thumbnails?.medium?.url ||
      channel.snippet?.thumbnails?.default?.url ||
      null;

    const expiresInSec =
      typeof tokenResult.data.expires_in === 'number' && tokenResult.data.expires_in > 0
        ? tokenResult.data.expires_in
        : 3600;

    return {
      platform: 'YOUTUBE',
      platformUserId: channel.id,
      handle: normalized.handle,
      normalizedHandle: normalized.normalizedHandle,
      displayName: channel.snippet?.title ?? null,
      profileUrl: normalized.profileUrl,
      avatarUrl,
      accountType: 'YOUTUBE_CHANNEL',
      followersCount,
      mediaCount,
      viewCount,
      accessToken,
      refreshToken: tokenResult.data.refresh_token ?? null,
      tokenExpiresAt: new Date(Date.now() + expiresInSec * 1000),
      tokenScopes: (tokenResult.data.scope ?? 'https://www.googleapis.com/auth/youtube.readonly')
        .split(/\s+/)
        .filter(Boolean),
      rawProfile: {
        channelId: channel.id,
        customUrl: channel.snippet?.customUrl ?? null,
        title: channel.snippet?.title ?? null,
      },
    };
  }

  public async verifyBioChallenge(
    params: BioChallengeCheckParams,
  ): Promise<BioChallengeCheckResult> {
    const codeUpper = params.challengeCode.trim().toUpperCase();
    const submittedContainsCode = Boolean(
      params.submittedBioText && params.submittedBioText.toUpperCase().includes(codeUpper),
    );
    const hasProofAttachment = Boolean(params.proofMediaId || params.proofUrl);

    if (this.apiKey) {
      const lookupUrl = new URL('https://www.googleapis.com/youtube/v3/channels');
      lookupUrl.searchParams.set('part', 'snippet,statistics');
      if (/^UC[A-Za-z0-9_-]{22}$/.test(params.handle)) {
        lookupUrl.searchParams.set('id', params.handle);
      } else {
        lookupUrl.searchParams.set('forHandle', `@${params.normalizedHandle}`);
      }
      lookupUrl.searchParams.set('key', this.apiKey);

      try {
        const res = await fetchJsonWithBackoff<YouTubeChannelsListResponse>(
          lookupUrl.toString(),
          { method: 'GET' },
          this.config.fetchOptions,
        );
        const channel = res.data.items?.[0];
        if (channel) {
          const description = channel.snippet?.description ?? '';
          const matched = description.toUpperCase().includes(codeUpper);
          const resolvedHandle = channel.snippet?.customUrl
            ? normalizeSocialHandle('YOUTUBE', channel.snippet.customUrl)
            : {
                handle: params.handle,
                normalizedHandle: params.normalizedHandle,
                profileUrl: params.profileUrl,
              };
          const avatarUrl =
            channel.snippet?.thumbnails?.high?.url ||
            channel.snippet?.thumbnails?.medium?.url ||
            channel.snippet?.thumbnails?.default?.url ||
            null;

          return {
            verifiedAutomatically: matched,
            matchedChallenge: matched,
            requiresManualReview: !matched && hasProofAttachment,
            platformUserId: channel.id,
            handle: resolvedHandle.handle,
            normalizedHandle: resolvedHandle.normalizedHandle,
            displayName: channel.snippet?.title ?? null,
            profileUrl: resolvedHandle.profileUrl,
            avatarUrl,
            followersCount: parseNullableInt(channel.statistics?.subscriberCount),
            mediaCount: parseNullableInt(channel.statistics?.videoCount),
            viewCount: channel.statistics?.viewCount ?? null,
            bioSnippetSnapshot: description.slice(0, 1000) || null,
            failureReason: matched
              ? null
              : `Verification code ${params.challengeCode} was not found in the channel description.`,
            rawSnapshot: {
              source: 'youtube_data_api_v3',
              channelId: channel.id,
            },
          };
        }

        if (!hasProofAttachment) {
          return {
            verifiedAutomatically: false,
            matchedChallenge: false,
            requiresManualReview: false,
            platformUserId: null,
            handle: params.handle,
            normalizedHandle: params.normalizedHandle,
            displayName: null,
            profileUrl: params.profileUrl,
            avatarUrl: null,
            followersCount: null,
            mediaCount: null,
            viewCount: null,
            bioSnippetSnapshot: null,
            failureReason: `No public YouTube channel found for @${params.handle}. Confirm your channel handle or submit screenshot proof.`,
            rawSnapshot: { source: 'youtube_data_api_v3', found: false },
          };
        }
      } catch {
        // Fallback smoothly to manual review queue if YouTube Data API temporarily errors
      }
    }

    return {
      verifiedAutomatically: false,
      matchedChallenge: submittedContainsCode,
      requiresManualReview: true,
      platformUserId: null,
      handle: params.handle,
      normalizedHandle: params.normalizedHandle,
      displayName: null,
      profileUrl: params.profileUrl,
      avatarUrl: null,
      followersCount: null,
      mediaCount: null,
      viewCount: null,
      bioSnippetSnapshot: params.submittedBioText?.slice(0, 1000) ?? null,
      failureReason: null,
      rawSnapshot: {
        source: this.apiKey ? 'manual_review_fallback' : 'youtube_api_key_unconfigured',
        submittedContainsCode,
        hasProofAttachment,
      },
    };
  }
}

function parseNullableInt(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}
