import type {
  CreatorProfileResponse,
  DiscoveredCreatorResponse,
  ModuleDProfileCard,
  RelationshipState,
} from '@creatorconnect/contracts';
import {
  FOLLOW_ACTION_MAP,
  FollowStateMachine,
  type FollowActionDescriptor,
} from '@creatorconnect/utils';
import { sanitizeRemoteImageUrl } from './responsive-utils';

export { FOLLOW_ACTION_MAP, FollowStateMachine, type FollowActionDescriptor };

export function resolveCardRelationshipState(
  card: Pick<ModuleDProfileCard, 'relationshipState' | 'isFollowing'>,
): RelationshipState {
  if (card.relationshipState) {
    return card.relationshipState;
  }
  return card.isFollowing ? 'FOLLOWING' : 'NONE';
}

export function formatCompactFollowersCount(count: number): string {
  const safe = Math.max(0, Math.round(count));
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1)}K`;
  return String(safe);
}

export type DiscoveryRoleTab = 'ALL' | 'CREATOR' | 'BRAND' | 'PROFESSIONAL' | 'PODCASTER';
export type DiscoverySortOption = 'relevance' | 'rating' | 'rateAsc' | 'rateDesc' | 'newest';

export interface DiscoveryUrlFilters {
  q?: string | undefined;
  role?: DiscoveryRoleTab | undefined;
  category?: string | undefined;
  city?: string | undefined;
  verified?: boolean | undefined;
  availableNow?: boolean | undefined;
  hasPortfolio?: boolean | undefined;
  minFollowers?: number | undefined;
  maxFollowers?: number | undefined;
  minRate?: number | undefined;
  maxRate?: number | undefined;
  minRating?: number | undefined;
  includeNearby?: boolean | undefined;
  sort?: DiscoverySortOption | undefined;
}

export interface UserMatchContext {
  categoryNames?: string[] | undefined;
  city?: string | null | undefined;
}

export interface AnnotatedMatchCard extends ModuleDProfileCard {
  computedMatchScore: number;
  computedMatchReasons: string[];
}

const VALID_ROLES = new Set<DiscoveryRoleTab>([
  'ALL',
  'CREATOR',
  'BRAND',
  'PROFESSIONAL',
  'PODCASTER',
]);

const VALID_SORTS = new Set<DiscoverySortOption>([
  'relevance',
  'rating',
  'rateAsc',
  'rateDesc',
  'newest',
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidLike(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

/**
 * Formats integer INR amounts with Indian digit grouping (e.g. ₹8,000).
 */
export function formatInrExact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${new Intl.NumberFormat('en-IN').format(safe)}`;
}

/**
 * Formats compact INR totals for hero stat cards (e.g. ₹42.5K, ₹1.2L, ₹8,500).
 */
export function formatInrCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  if (safe >= 100000) {
    const lakhs = safe / 100000;
    const formatted = Number.isInteger(lakhs)
      ? String(lakhs)
      : lakhs.toFixed(1).replace(/\.0$/, '');
    return `₹${formatted}L`;
  }
  if (safe >= 1000) {
    const k = safe / 1000;
    const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
    return `₹${formatted}K`;
  }
  return formatInrExact(safe);
}

/**
 * Formats min-max INR budget range using Indian grouping (e.g. ₹8,000 – ₹15,000).
 */
export function formatInrRange(min?: number | null, max?: number | null): string {
  const hasMin = typeof min === 'number' && Number.isFinite(min) && min > 0;
  const hasMax = typeof max === 'number' && Number.isFinite(max) && max > 0;
  if (hasMin && hasMax && min !== max) {
    return `${formatInrExact(min!)} – ${formatInrExact(max!)}`;
  }
  if (hasMin) {
    return formatInrExact(min!);
  }
  if (hasMax) {
    return `Up to ${formatInrExact(max!)}`;
  }
  return 'Custom quote';
}

/**
 * Formats a timestamp into concise relative text (e.g. "5 min ago", "2 days ago").
 */
export function formatRelativeTime(isoDate: string, nowMs: number = Date.now()): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ${diffHr === 1 ? 'hour' : 'hours'} ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays} ${diffDays === 1 ? 'day' : 'days'} ago`;
  return new Date(ts).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

/**
 * Computes deadline countdown label for brief cards.
 */
export function formatDeadlineCountdown(isoDeadline: string, nowMs: number = Date.now()): string {
  const ts = new Date(isoDeadline).getTime();
  if (!Number.isFinite(ts)) return 'Open';
  const days = Math.ceil((ts - nowMs) / (1000 * 60 * 60 * 24));
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
}

/**
 * Serializes active discovery filters into bookmarkable URLSearchParams.
 */
export function serializeDiscoveryFilters(filters: DiscoveryUrlFilters): string {
  const params = new URLSearchParams();
  if (filters.q && filters.q.trim()) params.set('q', filters.q.trim());
  if (filters.role && filters.role !== 'ALL') params.set('role', filters.role);
  if (filters.category && filters.category.trim()) params.set('category', filters.category.trim());
  if (filters.city && filters.city.trim()) params.set('city', filters.city.trim());
  if (filters.verified) params.set('verified', 'true');
  if (filters.availableNow) params.set('availableNow', 'true');
  if (filters.hasPortfolio) params.set('hasPortfolio', 'true');
  if (filters.includeNearby) params.set('includeNearby', 'true');
  if (typeof filters.minFollowers === 'number' && filters.minFollowers > 0) {
    params.set('minFollowers', String(filters.minFollowers));
  }
  if (typeof filters.maxFollowers === 'number' && filters.maxFollowers > 0) {
    params.set('maxFollowers', String(filters.maxFollowers));
  }
  if (typeof filters.minRate === 'number' && filters.minRate > 0) {
    params.set('minRate', String(filters.minRate));
  }
  if (typeof filters.maxRate === 'number' && filters.maxRate > 0) {
    params.set('maxRate', String(filters.maxRate));
  }
  if (typeof filters.minRating === 'number' && filters.minRating > 0) {
    params.set('minRating', String(filters.minRating));
  }
  if (filters.sort && filters.sort !== 'relevance') params.set('sort', filters.sort);
  return params.toString();
}

/**
 * Deserializes URL search params into normalized DiscoveryUrlFilters.
 */
export function deserializeDiscoveryFilters(
  searchParams: Pick<URLSearchParams, 'get'>,
): DiscoveryUrlFilters {
  const parsePosInt = (key: string): number | undefined => {
    const raw = searchParams.get(key);
    if (!raw) return undefined;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : undefined;
  };
  const parseRating = (key: string): number | undefined => {
    const raw = searchParams.get(key);
    if (!raw) return undefined;
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 && num <= 5 ? num : undefined;
  };

  const rawRole = searchParams.get('role')?.toUpperCase() as DiscoveryRoleTab | undefined;
  const role = rawRole && VALID_ROLES.has(rawRole) ? rawRole : 'ALL';
  const rawSort = searchParams.get('sort') as DiscoverySortOption | undefined;
  const sort = rawSort && VALID_SORTS.has(rawSort) ? rawSort : 'relevance';

  const result: DiscoveryUrlFilters = { role, sort };
  const q = searchParams.get('q')?.trim();
  if (q) result.q = q;
  const category = searchParams.get('category')?.trim();
  if (category) result.category = category;
  const city = searchParams.get('city')?.trim();
  if (city) result.city = city;
  if (searchParams.get('verified') === 'true') result.verified = true;
  if (searchParams.get('availableNow') === 'true') result.availableNow = true;
  if (searchParams.get('hasPortfolio') === 'true') result.hasPortfolio = true;
  if (searchParams.get('includeNearby') === 'true') result.includeNearby = true;

  const minFollowers = parsePosInt('minFollowers');
  if (minFollowers !== undefined) result.minFollowers = minFollowers;
  const maxFollowers = parsePosInt('maxFollowers');
  if (maxFollowers !== undefined) result.maxFollowers = maxFollowers;
  const minRate = parsePosInt('minRate');
  if (minRate !== undefined) result.minRate = minRate;
  const maxRate = parsePosInt('maxRate');
  if (maxRate !== undefined) result.maxRate = maxRate;
  const minRating = parseRating('minRating');
  if (minRating !== undefined) result.minRating = minRating;

  return result;
}

/**
 * Deduplicates cursor-paginated profile cards cleanly by stable ID.
 */
export function deduplicateCardsById<T extends { id: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of existing) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

/**
 * Normalizes a FTS/trigram DiscoveredCreatorResponse into a ModuleDProfileCard.
 */
export function mapDiscoveredCreatorToCard(item: DiscoveredCreatorResponse): ModuleDProfileCard {
  const primaryCategory = item.categories[0]?.name || 'Creator';
  const tags = [
    ...item.categories.map((c) => c.name),
    ...item.skills.slice(0, 3).map((s) => s.name),
  ].slice(0, 4);
  const startingRate = item.startingRate ?? 0;

  const safeAvatarUrl = sanitizeRemoteImageUrl(item.avatarUrl);

  return {
    id: item.userId || item.id,
    userId: item.userId || item.id,
    name: item.displayName,
    handle: `@${item.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'creator'}`,
    role: 'CREATOR',
    ...(safeAvatarUrl ? { avatarUrl: safeAvatarUrl } : {}),
    category: primaryCategory,
    city: item.locationCity || (item.isRemote ? 'Remote' : ''),
    ...(item.locationCountry ? { state: item.locationCountry } : {}),
    rating: item.averageRating ?? 0,
    reviewCount: item.eligibleReviewCount,
    startingRate,
    rateRange: startingRate > 0 ? formatInrExact(startingRate) : 'Custom quote',
    deliverableTags: tags,
    followersCount: 0,
    followersFormatted: '0',
    isFollowing: item.relationshipState === 'FOLLOWING',
    relationshipState: item.relationshipState ?? 'NONE',
    isVerified: item.isVerified,
    isOnline: item.isAvailable,
    ...(item.matchExplanations[0]?.summary
      ? { matchReason: item.matchExplanations[0].summary }
      : {}),
    ...(item.bio ? { bioSnippet: item.bio } : {}),
  };
}

/**
 * Transparent rule-based recommendation score & explicit human-readable reasons.
 * Formula: 3.0 * I(category overlap) + 2.0 * I(same city) + 1.5 * I(verified) + 0.5 * rating_>=4.5
 */
export function scoreAndAnnotateRecommendation(
  card: ModuleDProfileCard,
  context: UserMatchContext,
): AnnotatedMatchCard {
  const userCategories = (context.categoryNames || []).map((c) => c.trim().toLowerCase());
  const cardTags = [card.category, ...(card.deliverableTags || [])]
    .filter(Boolean)
    .map((t) => t.trim().toLowerCase());

  const matchedCategory =
    userCategories.length > 0
      ? cardTags.find((tag) => userCategories.some((uc) => tag.includes(uc) || uc.includes(tag)))
      : undefined;

  const hasCategoryOverlap = Boolean(matchedCategory);
  const normalizedUserCity = context.city?.trim().toLowerCase() || '';
  const normalizedCardCity = card.city?.trim().toLowerCase() || '';
  const isSameCity =
    Boolean(normalizedUserCity) &&
    Boolean(normalizedCardCity) &&
    (normalizedCardCity === normalizedUserCity ||
      normalizedCardCity.includes(normalizedUserCity) ||
      normalizedUserCity.includes(normalizedCardCity));

  const isVerified = Boolean(card.isVerified);
  const hasHighRating = card.reviewCount > 0 && card.rating >= 4.5 ? 1 : 0;

  const computedMatchScore =
    3.0 * (hasCategoryOverlap ? 1 : 0) +
    2.0 * (isSameCity ? 1 : 0) +
    1.5 * (isVerified ? 1 : 0) +
    0.5 * hasHighRating;

  const reasons: string[] = [];
  if (hasCategoryOverlap) {
    reasons.push(`Matches your niche: ${card.category}`);
  }
  if (isSameCity) {
    reasons.push(`Same city: ${card.city}`);
  }
  if (isVerified) {
    reasons.push('Verified');
  }
  if (hasHighRating) {
    reasons.push(`Top rated (${card.rating.toFixed(1)} ★)`);
  }
  if (reasons.length === 0 && card.matchReason) {
    reasons.push(card.matchReason);
  }

  return {
    ...card,
    computedMatchScore,
    computedMatchReasons: reasons,
  };
}

/**
 * Ranks recommendation cards deterministically descending by rule-based score.
 */
export function rankRecommendationsByRules(
  cards: readonly ModuleDProfileCard[],
  context: UserMatchContext,
): AnnotatedMatchCard[] {
  return cards
    .map((card) => scoreAndAnnotateRecommendation(card, context))
    .sort((a, b) => b.computedMatchScore - a.computedMatchScore);
}

/**
 * Builds UserMatchContext from the authenticated user's creator profile if present.
 */
export function extractMatchContext(creator: CreatorProfileResponse | null): UserMatchContext {
  return {
    categoryNames: creator?.categories?.map((c) => c.name) || [],
    city: creator?.locationCity || null,
  };
}

/**
 * Applies transparent client-side refinement/sorting when optional criteria
 * (minFollowers, availableNow, hasPortfolio, minRating, sort) extend base /api/v1/discover output.
 */
export function applyClientDiscoveryRefinements(
  items: readonly ModuleDProfileCard[],
  filters: DiscoveryUrlFilters,
): ModuleDProfileCard[] {
  let filtered = [...items];

  if (filters.verified) {
    filtered = filtered.filter((item) => item.isVerified);
  }
  if (filters.availableNow) {
    filtered = filtered.filter((item) => item.isOnline);
  }
  if (filters.hasPortfolio) {
    filtered = filtered.filter((item) => (item.portfolioThumbnails?.length || 0) > 0);
  }
  if (typeof filters.minRating === 'number' && filters.minRating > 0) {
    filtered = filtered.filter((item) => item.reviewCount > 0 && item.rating >= filters.minRating!);
  }
  if (typeof filters.minFollowers === 'number' && filters.minFollowers > 0) {
    filtered = filtered.filter((item) => item.followersCount >= filters.minFollowers!);
  }
  if (typeof filters.maxFollowers === 'number' && filters.maxFollowers > 0) {
    filtered = filtered.filter((item) => item.followersCount <= filters.maxFollowers!);
  }

  switch (filters.sort) {
    case 'rating':
      filtered.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case 'rateAsc':
      filtered.sort(
        (a, b) =>
          (a.startingRate || Number.MAX_SAFE_INTEGER) - (b.startingRate || Number.MAX_SAFE_INTEGER),
      );
      break;
    case 'rateDesc':
      filtered.sort((a, b) => b.startingRate - a.startingRate);
      break;
    default:
      break;
  }

  return filtered;
}

/**
 * Debounce controller with AbortController lifecycle for autocomplete searches.
 */
export function createDebouncedAbortRunner(delayMs: number = 250) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (controller) {
      controller.abort();
      controller = null;
    }
  };

  const schedule = (fn: (signal: AbortSignal) => void) => {
    cancel();
    controller = new AbortController();
    const signal = controller.signal;
    timer = setTimeout(() => {
      timer = null;
      if (!signal.aborted) {
        fn(signal);
      }
    }, delayMs);
  };

  return { schedule, cancel };
}
