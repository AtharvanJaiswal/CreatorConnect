import type {
  BioChallengeResponse,
  BrandProfileResponse,
  CategoryResponse,
  CompleteSocialOAuthInput,
  CompleteSocialVerificationResult,
  CreatorProfileResponse,
  InitiateSocialOAuthResponse,
  MediaAssetResponse,
  PodcasterProfileResponse,
  ProfessionalProfileResponse,
  SkillResponse,
  SocialPlatformType,
  SocialVerificationListResponse,
  UpdateBrandProfileInput,
  UpdateCreatorProfileInput,
  UpdatePodcasterProfileInput,
  UpdateProfessionalProfileInput,
  UpdateProfileRequest,
  UpdateUserSkillsInput,
  UserResponse,
  UserSkillResponse,
  VerifyBioChallengeInput,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';
import { putToPresignedUrl, type InitiateUploadResult } from './media-upload';
import type { AggregatedProfilesResponse } from './profile-completion';

export interface VerificationStatusResponse {
  state: 'NOT_STARTED' | 'UNDER_REVIEW' | 'APPROVED' | 'CHANGES_REQUIRED' | 'REJECTED';
  isVerified?: boolean;
  submittedAccount?: string | null;
  challengeCode?: string | null;
  decisionReason?: string | null;
  attemptsRemaining?: number;
  platform?: string | null;
  submittedAt?: string | null;
}

export interface BrandVerificationResponse {
  success: boolean;
  state: string;
  submittedAccount: string;
  brandDocumentNames: string[];
}

export const profileService = {
  getMeUser(token?: string | null): Promise<UserResponse> {
    return apiClient.get<UserResponse>('/api/v1/users/me', token ? { token } : undefined);
  },

  updateMeUser(payload: UpdateProfileRequest, token?: string | null): Promise<UserResponse> {
    return apiClient.patch<UserResponse>(
      '/api/v1/users/me',
      payload,
      token ? { token } : undefined,
    );
  },

  getMeProfiles(token?: string | null): Promise<AggregatedProfilesResponse> {
    return apiClient.get<AggregatedProfilesResponse>(
      '/api/v1/profiles/me',
      token ? { token } : undefined,
    );
  },

  updateCreatorProfile(
    payload: UpdateCreatorProfileInput,
    token?: string | null,
  ): Promise<CreatorProfileResponse> {
    return apiClient.put<CreatorProfileResponse>(
      '/api/v1/profiles/creator',
      payload,
      token ? { token } : undefined,
    );
  },

  updateProfessionalProfile(
    payload: UpdateProfessionalProfileInput,
    token?: string | null,
  ): Promise<ProfessionalProfileResponse> {
    return apiClient.put<ProfessionalProfileResponse>(
      '/api/v1/profiles/professional',
      payload,
      token ? { token } : undefined,
    );
  },

  updatePodcasterProfile(
    payload: UpdatePodcasterProfileInput,
    token?: string | null,
  ): Promise<PodcasterProfileResponse> {
    return apiClient.put<PodcasterProfileResponse>(
      '/api/v1/profiles/podcaster',
      payload,
      token ? { token } : undefined,
    );
  },

  updateBrandProfile(
    payload: UpdateBrandProfileInput,
    token?: string | null,
  ): Promise<BrandProfileResponse> {
    return apiClient.put<BrandProfileResponse>(
      '/api/v1/profiles/brand',
      payload,
      token ? { token } : undefined,
    );
  },

  updateUserSkills(
    payload: UpdateUserSkillsInput,
    token?: string | null,
  ): Promise<UserSkillResponse[]> {
    return apiClient.put<UserSkillResponse[]>(
      '/api/v1/profiles/skills',
      payload,
      token ? { token } : undefined,
    );
  },

  getActiveCategories(): Promise<CategoryResponse[]> {
    return apiClient.get<CategoryResponse[]>('/api/v1/discovery/categories');
  },

  getActiveSkills(): Promise<SkillResponse[]> {
    return apiClient.get<SkillResponse[]>('/api/v1/discovery/skills');
  },

  listSocialVerifications(token?: string | null): Promise<SocialVerificationListResponse> {
    return apiClient.get<SocialVerificationListResponse>(
      '/api/v1/social-verifications',
      token ? { token } : undefined,
    );
  },

  initiateSocialOAuth(
    platform: SocialPlatformType,
    redirectUri?: string,
    token?: string | null,
  ): Promise<InitiateSocialOAuthResponse> {
    return apiClient.post<InitiateSocialOAuthResponse>(
      '/api/v1/social-verifications/oauth/initiate',
      {
        platform,
        ...(redirectUri ? { redirectUri } : {}),
      },
      token ? { token } : undefined,
    );
  },

  completeSocialOAuth(
    payload: CompleteSocialOAuthInput,
    token?: string | null,
  ): Promise<CompleteSocialVerificationResult> {
    return apiClient.post<CompleteSocialVerificationResult>(
      '/api/v1/social-verifications/oauth/callback',
      payload,
      token ? { token } : undefined,
    );
  },

  createBioChallenge(
    platform: SocialPlatformType,
    handle: string,
    token?: string | null,
  ): Promise<BioChallengeResponse> {
    return apiClient.post<BioChallengeResponse>(
      '/api/v1/social-verifications/challenge',
      { platform, handle },
      token ? { token } : undefined,
    );
  },

  verifyBioChallenge(
    payload: VerifyBioChallengeInput,
    token?: string | null,
  ): Promise<CompleteSocialVerificationResult> {
    return apiClient.post<CompleteSocialVerificationResult>(
      '/api/v1/social-verifications/verify-bio',
      payload,
      token ? { token } : undefined,
    );
  },

  disconnectSocialAccount(
    accountId: string,
    token?: string | null,
  ): Promise<{ disconnected: boolean; isCreatorVerified: boolean }> {
    return apiClient.delete<{ disconnected: boolean; isCreatorVerified: boolean }>(
      `/api/v1/social-verifications/${accountId}`,
      token ? { token } : undefined,
    );
  },

  getVerificationStatus(token?: string | null): Promise<VerificationStatusResponse> {
    return apiClient.get<VerificationStatusResponse>(
      '/api/v1/profiles/verification/status',
      token ? { token } : undefined,
    );
  },

  submitCreatorVerificationLegacy(
    payload: { platform: string; handle: string; code: string },
    token?: string | null,
  ): Promise<VerificationStatusResponse> {
    return apiClient.post<VerificationStatusResponse>(
      '/api/v1/profiles/verification/creator',
      payload,
      token ? { token } : undefined,
    );
  },

  submitBrandVerification(
    payload: { businessName: string; regNumber: string; person: string; documents: string[] },
    token?: string | null,
  ): Promise<BrandVerificationResponse> {
    return apiClient.post<BrandVerificationResponse>(
      '/api/v1/profiles/verification/brand',
      payload,
      token ? { token } : undefined,
    );
  },

  async uploadVerificationDocument(
    file: File,
    token?: string | null,
    onProgress?: (percent: number) => void,
  ): Promise<MediaAssetResponse> {
    const mediaType = file.type.toLowerCase() === 'application/pdf' ? 'DOCUMENT' : 'IMAGE';
    const initiated = await apiClient.post<InitiateUploadResult>(
      '/api/v1/media/uploads/initiate',
      {
        originalName: file.name,
        mimeType: file.type,
        byteSize: file.size,
        mediaType,
        purpose: 'GENERAL',
      },
      token ? { token } : undefined,
    );

    await putToPresignedUrl({
      uploadUrl: initiated.uploadUrl,
      file,
      requiredHeaders: initiated.requiredHeaders || {},
      ...(onProgress ? { onProgress } : {}),
    });

    return apiClient.post<MediaAssetResponse>(
      `/api/v1/media/uploads/${initiated.uploadId}/complete`,
      {},
      token ? { token } : undefined,
    );
  },
};
