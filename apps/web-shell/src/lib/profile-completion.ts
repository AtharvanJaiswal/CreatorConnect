import type {
  BrandProfileResponse,
  CreatorProfileResponse,
  PodcasterProfileResponse,
  ProfessionalProfileResponse,
  ProfileCompletionBreakdown,
  SocialVerificationListResponse,
  UserResponse,
  UserSkillResponse,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';

export interface AggregatedProfilesResponse {
  creator: CreatorProfileResponse | null;
  professional: ProfessionalProfileResponse | null;
  brand: BrandProfileResponse | null;
  podcaster: PodcasterProfileResponse | null;
  skills: UserSkillResponse[];
}

export interface ProfileCompletionInput {
  user: UserResponse | null;
  profiles: AggregatedProfilesResponse | null;
  socialVerifications: SocialVerificationListResponse | null;
  isLevel2Verified?: boolean;
  languagesCount?: number;
}

export interface ProfileCompletionSections {
  basic: 0 | 1;
  taxonomy: 0 | 1;
  role: 0 | 1;
  social: 0 | 1;
  verified: 0 | 1;
}

export interface ProfileCompletionResult {
  percentage: number;
  completedCount: number;
  totalSections: 5;
  sections: ProfileCompletionSections;
  source?: 'server' | 'client' | undefined;
  validationTips?: string[] | undefined;
}

/**
 * Deterministic Profile Completion Formula:
 * P = 20 * s_basic + 20 * s_taxonomy + 20 * s_role + 20 * s_social + 20 * s_verified
 */
export function computeProfileCompletion(input: ProfileCompletionInput): ProfileCompletionResult {
  const { user, profiles, socialVerifications, isLevel2Verified, languagesCount } = input;

  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  const bio =
    profiles?.creator?.bio ||
    profiles?.professional?.bio ||
    profiles?.brand?.bio ||
    profiles?.podcaster?.description ||
    '';
  const city = profiles?.creator?.locationCity || profiles?.professional?.locationCity || '';

  const hasLanguage = languagesCount === undefined ? true : languagesCount >= 1;
  const sBasic: 0 | 1 =
    displayName.length > 0 &&
    bio.trim().length > 0 &&
    (city.trim().length > 0 || Boolean(profiles?.brand?.companyName)) &&
    hasLanguage
      ? 1
      : 0;

  const categoriesCount = profiles?.creator?.categories?.length ?? 0;
  const skillsCount = profiles?.skills?.length ?? 0;
  const sTaxonomy: 0 | 1 =
    (categoriesCount >= 1 && categoriesCount <= 3) || (!profiles?.creator && skillsCount >= 1)
      ? 1
      : 0;

  const hasCreatorDetails = Boolean(
    profiles?.creator?.tagline?.trim() || typeof profiles?.creator?.startingRate === 'number',
  );
  const hasProDetails = Boolean(profiles?.professional?.headline?.trim());
  const hasPodcasterDetails = Boolean(profiles?.podcaster?.podcastName?.trim());
  const hasBrandDetails = Boolean(profiles?.brand?.companyName?.trim());
  const sRole: 0 | 1 =
    hasCreatorDetails || hasProDetails || hasPodcasterDetails || hasBrandDetails ? 1 : 0;

  const verifiedSocialCount = socialVerifications?.accounts?.length ?? 0;
  const manualSocialCount = profiles?.creator?.socialLinks?.length ?? 0;
  const sSocial: 0 | 1 = verifiedSocialCount > 0 || manualSocialCount > 0 ? 1 : 0;

  const verifiedFromServer = Boolean(
    isLevel2Verified ||
    socialVerifications?.isCreatorVerified ||
    profiles?.creator?.isVerified ||
    profiles?.brand?.isVerified,
  );
  const sVerified: 0 | 1 = verifiedFromServer ? 1 : 0;

  const percentage = 20 * sBasic + 20 * sTaxonomy + 20 * sRole + 20 * sSocial + 20 * sVerified;
  const completedCount = sBasic + sTaxonomy + sRole + sSocial + sVerified;

  return {
    percentage,
    completedCount,
    totalSections: 5,
    sections: {
      basic: sBasic,
      taxonomy: sTaxonomy,
      role: sRole,
      social: sSocial,
      verified: sVerified,
    },
    source: 'client',
  };
}

export function fetchServerCreatorCompletion(
  token?: string | null,
): Promise<ProfileCompletionBreakdown | null> {
  if (!token) return Promise.resolve(null);
  return apiClient
    .get<ProfileCompletionBreakdown>('/api/v1/profiles/creator/completion', { token })
    .catch(() => null);
}

/**
 * Fetches authoritative completion from GET /api/v1/profiles/creator/completion when available,
 * gracefully falling back to deterministic client calculation.
 */
export async function resolveProfileCompletion(params: {
  token?: string | null | undefined;
  fallbackInput: ProfileCompletionInput;
  preferServer?: boolean | undefined;
}): Promise<ProfileCompletionResult> {
  const clientFallback = computeProfileCompletion(params.fallbackInput);
  if (params.preferServer === false || !params.token) {
    return clientFallback;
  }

  const server = await fetchServerCreatorCompletion(params.token);
  if (!server || typeof server.completionScore !== 'number') {
    return clientFallback;
  }

  const doneSet = new Set(server.completedSections || []);
  const sections: ProfileCompletionSections = {
    basic: doneSet.has('bio') && doneSet.has('location') ? 1 : clientFallback.sections.basic,
    taxonomy:
      doneSet.has('categories') && doneSet.has('skills') ? 1 : clientFallback.sections.taxonomy,
    role: doneSet.has('tagline') && doneSet.has('rates') ? 1 : clientFallback.sections.role,
    social: doneSet.has('socialLinks') ? 1 : clientFallback.sections.social,
    verified: clientFallback.sections.verified,
  };
  const completedCount =
    sections.basic + sections.taxonomy + sections.role + sections.social + sections.verified;

  return {
    percentage: Math.max(0, Math.min(100, Math.round(server.completionScore))),
    completedCount,
    totalSections: 5,
    sections,
    source: 'server',
    validationTips: server.validationTips,
  };
}
