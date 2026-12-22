import type { RoleType } from '@creatorconnect/contracts';

export interface RoleDetailConfig {
  role: Exclude<RoleType, 'ADMIN'>;
  title: string;
  href: string;
  badgeText: string;
  description: string;
  separableOnly?: boolean;
}

export const ROLE_DETAIL_CONFIGS: readonly RoleDetailConfig[] = [
  {
    role: 'CREATOR',
    title: 'Creator / Influencer',
    href: '/profile/creator-details',
    badgeText: 'Collaborator',
    description: 'Collaborate on paid brand briefs, reels, and sponsored videos.',
  },
  {
    role: 'PROFESSIONAL',
    title: 'Creative Professional',
    href: '/profile/professional-details',
    badgeText: 'Production Pro',
    description: 'Offer editing, photography, scripting, or production services.',
  },
  {
    role: 'PODCASTER',
    title: 'Podcaster',
    href: '/profile/podcast-details',
    badgeText: 'Audio Host',
    description: 'List your podcast show for sponsorships and guest swaps.',
  },
  {
    role: 'BRAND',
    title: 'Brand / Company',
    href: '/profile/company-details',
    badgeText: 'Separate Account',
    description: 'Requires a dedicated company login to keep GST & campaign billing separate.',
    separableOnly: true,
  },
];

export type SupportedSocialPlatformId = 'INSTAGRAM' | 'YOUTUBE' | 'LINKEDIN' | 'X';

export interface SocialPlatformConfig {
  id: SupportedSocialPlatformId;
  shortCode: string;
  name: string;
  badgeBgClass: string;
  badgeTextClass: string;
  emptyDescription: string;
  supportsVerificationOAuth: boolean;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformConfig[] = [
  {
    id: 'INSTAGRAM',
    shortCode: 'IG',
    name: 'Instagram',
    badgeBgClass: 'bg-[#FCE8F1]',
    badgeTextClass: 'text-[#B8336A]',
    emptyDescription: 'Link your Instagram creator handle to verify followers and reels reach.',
    supportsVerificationOAuth: true,
  },
  {
    id: 'YOUTUBE',
    shortCode: 'YT',
    name: 'YouTube',
    badgeBgClass: 'bg-[#FDECEC]',
    badgeTextClass: 'text-[#C9342C]',
    emptyDescription: 'Link your YouTube channel to display subscriber count and review videos.',
    supportsVerificationOAuth: true,
  },
  {
    id: 'LINKEDIN',
    shortCode: 'IN',
    name: 'LinkedIn',
    badgeBgClass: 'bg-[#E8F1FD]',
    badgeTextClass: 'text-[#1D5FA8]',
    emptyDescription: 'Add your public LinkedIn profile URL for brand and agency credibility.',
    supportsVerificationOAuth: false,
  },
  {
    id: 'X',
    shortCode: 'X',
    name: 'X (Twitter)',
    badgeBgClass: 'bg-[#F2ECE1]',
    badgeTextClass: 'text-[#14110F]',
    emptyDescription: 'Connect X to showcase your tech commentary and community threads.',
    supportsVerificationOAuth: false,
  },
];

export const CREATOR_HUB_CITIES: readonly string[] = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Gurugram',
  'Noida',
  'Hyderabad',
  'Pune',
  'Chennai',
  'Kolkata',
  'Jaipur',
  'Ahmedabad',
  'Kochi',
  'Chandigarh',
  'Indore',
  'Goa',
];

export const SUPPORTED_LANGUAGES: readonly string[] = [
  'English',
  'Hindi',
  'Punjabi',
  'Tamil',
  'Telugu',
  'Marathi',
  'Bengali',
  'Kannada',
  'Malayalam',
  'Gujarati',
];
