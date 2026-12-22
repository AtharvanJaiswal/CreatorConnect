import type { DiscoveryRoleTab, DiscoverySortOption } from './discovery-utils';

export interface RoleFilterTabConfig {
  id: DiscoveryRoleTab;
  label: string;
}

export const DISCOVERY_ROLE_TABS: readonly RoleFilterTabConfig[] = [
  { id: 'ALL', label: 'All Profiles' },
  { id: 'CREATOR', label: 'Creators' },
  { id: 'BRAND', label: 'Brands' },
  { id: 'PROFESSIONAL', label: 'Production Pros' },
  { id: 'PODCASTER', label: 'Podcasters' },
];

export const DISCOVERY_SORT_OPTIONS: ReadonlyArray<{ id: DiscoverySortOption; label: string }> = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'rating', label: 'Highest Rated' },
  { id: 'rateAsc', label: 'Rate: Low to High' },
  { id: 'rateDesc', label: 'Rate: High to Low' },
];

export interface FollowerTierOption {
  id: string;
  label: string;
  min?: number;
  max?: number;
}

export const FOLLOWER_TIERS: readonly FollowerTierOption[] = [
  { id: 'any', label: 'Any Reach' },
  { id: 'nano', label: '1K – 10K', min: 1000, max: 10000 },
  { id: 'micro', label: '10K – 100K', min: 10000, max: 100000 },
  { id: 'mid', label: '100K – 500K', min: 100000, max: 500000 },
  { id: 'macro', label: '500K+', min: 500000 },
];

export interface BudgetRangeOption {
  id: string;
  label: string;
  min?: number;
  max?: number;
}

export const BUDGET_RANGE_OPTIONS: readonly BudgetRangeOption[] = [
  { id: 'any', label: 'Any Rate' },
  { id: 'under5k', label: 'Under ₹5K', max: 5000 },
  { id: '5k-25k', label: '₹5K – ₹25K', min: 5000, max: 25000 },
  { id: '25k-75k', label: '₹25K – ₹75K', min: 25000, max: 75000 },
  { id: '75k+', label: '₹75K+', min: 75000 },
];

export const NOTIFICATION_TABS = [
  { id: 'ALL', label: 'All' },
  { id: 'APPLICATIONS', label: 'Applications' },
  { id: 'SYSTEM', label: 'System' },
] as const;

export type NotificationFilterTab = (typeof NOTIFICATION_TABS)[number]['id'];

export const HOW_MATCHING_WORKS_RULES = [
  {
    step: '1. Category & Skill Overlap',
    detail:
      'Pairs profiles and briefs sharing primary taxonomy niches and deliverable skills (+3.0 match weight).',
  },
  {
    step: '2. Geographic Proximity',
    detail:
      'Prioritizes local city & NCR/MMR hub collaborators for in-person shoots (+2.0 match weight).',
  },
  {
    step: '3. Verification & Reviews',
    detail:
      'Verified accounts (+1.5 weight) with 4.5+ star published ratings (+0.5 weight) rank higher transparently.',
  },
] as const;

export const REPORT_CATEGORIES = [
  { id: 'SCAM', label: 'Off-platform payment soliciting' },
  { id: 'HARASSMENT', label: 'Harassment or abusive conduct' },
  { id: 'SPAM', label: 'Spam or deceptive advertising' },
  { id: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate media / copyright' },
  { id: 'ABUSE', label: 'Platform abuse or impersonation' },
  { id: 'OTHER', label: 'Other policy concern' },
] as const;
