import type {
  BrandProfileResponse,
  CreatorProfileResponse,
  PodcasterProfileResponse,
  ProfessionalProfileResponse,
  SocialVerificationListResponse,
  UserResponse,
  UserSkillResponse,
} from '@creatorconnect/contracts';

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
  };
}
