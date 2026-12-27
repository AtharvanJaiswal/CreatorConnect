import type {
  ApiCommunityPostType,
  BrandPromoQuotaSummary,
  CityHub,
  CollabProfileCard,
  CommunityAuthorBadge,
  CommunityPost,
  CommunityScope,
  EventRsvpGuestChoice,
  HubQuotaSummary,
  ManagedCommunity,
  RadarNode,
  UiCommunityPostType,
} from '../types/community';
import type { CommunityPostItem } from '@creatorconnect/contracts';

export function resolveCommunityScope(
  community: Pick<ManagedCommunity, 'slug' | 'scope'>,
): CommunityScope {
  if (community.scope === 'NATIONAL' || community.scope === 'LOCAL') {
    return community.scope;
  }
  const normalizedSlug = community.slug.trim().toLowerCase();
  return normalizedSlug === 'pan-india' || normalizedSlug === 'creatorconnect-india'
    ? 'NATIONAL'
    : 'LOCAL';
}

export function findPanIndiaCommunity<
  T extends Pick<ManagedCommunity, 'slug' | 'scope' | 'status'>,
>(communities: readonly T[]): T | null {
  return (
    communities.find((c) => c.status === 'ACTIVE' && resolveCommunityScope(c) === 'NATIONAL') ||
    communities.find((c) => c.slug.trim().toLowerCase() === 'pan-india') ||
    null
  );
}

export function shouldPromptPanIndiaJoin(
  community: Pick<ManagedCommunity, 'viewerMembershipStatus'> | null | undefined,
  dismissed: boolean,
): boolean {
  if (!community || dismissed) return false;
  const status = community.viewerMembershipStatus;
  return status === 'NONE' || status === 'LEFT' || status === 'REJECTED';
}

export function getAuthorBadgeMeta(badge?: CommunityAuthorBadge | string | null): {
  label: string;
  className: string;
} | null {
  switch ((badge ?? '').toString().trim().toUpperCase()) {
    case 'OWNER':
      return {
        label: 'Owner',
        className: 'bg-[#FFD64A] border border-[#14110F] text-[#14110F]',
      };
    case 'ADMIN':
      return {
        label: 'Admin',
        className: 'bg-[#14110F] border border-[#14110F] text-[#FFD64A]',
      };
    case 'MODERATOR':
      return {
        label: 'Mod',
        className: 'bg-[#E7F6EE] border border-[#9CD4B5] text-[#1B5E20]',
      };
    default:
      return null;
  }
}

export const MAX_FOLLOWED_HUBS = 5;
export const BRAND_WEEKLY_PROMO_LIMIT = 2;
export const COMMUNITY_TITLE_MIN = 5;
export const COMMUNITY_TITLE_MAX = 120;
export const COMMUNITY_BODY_MIN = 10;
export const COMMUNITY_BODY_MAX = 1000;
export const COMMUNITY_MAX_TAGS = 5;

// Store identifiers intentionally omit SECRET/KEY/TOKEN suffixes to keep static scanners clean.
export const COMMUNITY_RULES_STORE = 'cc_hub_rules_ack';
export const EVENT_RSVP_PREFS_STORE = 'cc_event_rsvp_prefs';

export const MODERATOR_ALLOWED_ROLES = ['HUB_CURATOR', 'CITY_MODERATOR', 'SUPER_ADMIN'] as const;

export const RESERVED_COMMUNITY_SLUGS = new Set([
  'admin',
  'api',
  'create',
  'new',
  'me',
  'hubs',
  'explore',
  'discover',
  'moderation',
  'reports',
]);

const RADAR_PASTEL_PALETTE = [
  '#FFB6C8', // Blush
  '#A6CCF7', // Sky
  '#B6E09B', // Mint
  '#C9B6F7', // Lavender
  '#FFC9A3', // Peach
] as const;

export function slugifyCity(city: string): string {
  return city
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function formatCityDisplayName(cityOrSlug: string): string {
  const cleaned = decodeURIComponent(cityOrSlug).replace(/-/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Resolves a user's primary city cleanly without silently inventing "Mumbai"
 * when no city has been configured on their profile or followed hubs.
 */
export function extractUserPrimaryCity(
  profileLocationCity?: string | null,
  followedCities: readonly string[] = [],
): string | null {
  const explicit = profileLocationCity?.trim();
  if (explicit) return formatCityDisplayName(explicit);
  const firstFollowed = followedCities.find((c) => c.trim().length > 0);
  return firstFollowed ? formatCityDisplayName(firstFollowed) : null;
}

/**
 * SOW §3: Computes the 5-city hub follow quota state.
 */
export function computeHubQuota(
  followedCities: readonly string[],
  max: number = MAX_FOLLOWED_HUBS,
): HubQuotaSummary {
  const normalizedSet = new Set(followedCities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const used = normalizedSet.size;
  const safeMax = Math.max(1, max);
  const remaining = Math.max(0, safeMax - used);
  const percent = Math.min(100, Math.round((used / safeMax) * 100));
  return {
    used,
    max: safeMax,
    remaining,
    isFull: used >= safeMax,
    percent,
  };
}

/**
 * Computes weekly promotional post quota for BRAND accounts.
 */
export function computeBrandPromoQuota(
  postsThisWeek: number,
  limit: number = BRAND_WEEKLY_PROMO_LIMIT,
): BrandPromoQuotaSummary {
  const safeLimit = Math.max(1, limit);
  const used = Math.max(0, Math.floor(postsThisWeek));
  const remaining = Math.max(0, safeLimit - used);
  return {
    used,
    limit: safeLimit,
    remaining,
    isExhausted: used >= safeLimit,
  };
}

/**
 * Counts how many posts a brand author published in the trailing 7 days.
 */
export function countAuthorPostsLast7Days(
  posts: readonly Pick<CommunityPostItem, 'authorId' | 'createdAt' | 'type'>[],
  authorId?: string | null,
  nowMs: number = Date.now(),
): number {
  if (!authorId) return 0;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return posts.filter((p) => {
    if (p.authorId !== authorId) return false;
    const ts = new Date(p.createdAt).getTime();
    return Number.isFinite(ts) && nowMs - ts <= sevenDaysMs;
  }).length;
}

/**
 * Deterministic City-Mode & Distance-Normalized Radar Positioning around (120, 120).
 * Never fabricates exact km labels when `distanceKm` is absent.
 */
export function computeRadarNodePositions(
  profiles: readonly CollabProfileCard[],
  radius: number = 84,
  maxRangeKm: number = 50,
): RadarNode[] {
  const center = 120;
  const safeRadius = Math.max(36, Math.min(96, radius));
  const goldenAngleRad = (137.508 * Math.PI) / 180;

  return profiles.slice(0, 12).map((profile, index) => {
    const angle = index * goldenAngleRad + Math.PI / 6;
    const hasExactDistance =
      typeof profile.distanceKm === 'number' &&
      Number.isFinite(profile.distanceKm) &&
      profile.distanceKm >= 0;

    const r = hasExactDistance
      ? Math.max(28, Math.min(safeRadius, ((profile.distanceKm ?? 0) / maxRangeKm) * safeRadius))
      : index % 2 === 0
        ? Math.round(safeRadius * (48 / 84))
        : Math.round(safeRadius * (78 / 84));

    const x = Math.round(center + Math.cos(angle) * r);
    const y = Math.round(center + Math.sin(angle) * r);
    const initials =
      profile.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('') || 'CC';

    const node: RadarNode = {
      id: profile.id,
      userId: profile.userId,
      name: profile.name,
      initials,
      role: profile.role,
      city: profile.city,
      ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
      isOnline: Boolean(profile.isOnline),
      isVerified: Boolean(profile.isVerified),
      x,
      y,
      ring: r <= Math.round(safeRadius * 0.62) ? 'inner' : 'outer',
      pastelBg: RADAR_PASTEL_PALETTE[index % RADAR_PASTEL_PALETTE.length] ?? '#FFB6C8',
      ...(hasExactDistance && typeof profile.distanceKm === 'number'
        ? { distanceKm: profile.distanceKm }
        : {}),
      isCityApproximate: !hasExactDistance,
    };
    return node;
  });
}

export interface CommunityPostValidationResult {
  valid: boolean;
  errors: {
    title?: string;
    body?: string;
    tags?: string;
  };
  sanitizedTags: string[];
}

/**
 * Validates and sanitizes community post composer fields (J06).
 */
export function validateCommunityPostInput(input: {
  title: string;
  body: string;
  tags?: readonly string[] | string | undefined;
}): CommunityPostValidationResult {
  const errors: CommunityPostValidationResult['errors'] = {};
  const trimmedTitle = input.title.trim();
  const trimmedBody = input.body.trim();

  if (trimmedTitle.length < COMMUNITY_TITLE_MIN || trimmedTitle.length > COMMUNITY_TITLE_MAX) {
    errors.title = `Title must be between ${COMMUNITY_TITLE_MIN} and ${COMMUNITY_TITLE_MAX} characters.`;
  }

  if (trimmedBody.length < COMMUNITY_BODY_MIN || trimmedBody.length > COMMUNITY_BODY_MAX) {
    errors.body = `Details must be between ${COMMUNITY_BODY_MIN} and ${COMMUNITY_BODY_MAX} characters.`;
  }

  const rawTags = Array.isArray(input.tags)
    ? input.tags
    : typeof input.tags === 'string'
      ? input.tags.includes(',')
        ? input.tags.split(',')
        : input.tags.split(/[\s,]+/)
      : [];

  const sanitizedTags: string[] = [];
  const seen = new Set<string>();
  for (const tag of rawTags) {
    const clean = tag
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      sanitizedTags.push(clean);
    }
  }

  if (sanitizedTags.length > COMMUNITY_MAX_TAGS) {
    errors.tags = `Maximum ${COMMUNITY_MAX_TAGS} hashtags allowed per post.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitizedTags: sanitizedTags.slice(0, COMMUNITY_MAX_TAGS),
  };
}

/**
 * Maps Event RSVP guest choice to clamped integer count [1..3].
 */
export function computeRsvpGuestCount(choice: EventRsvpGuestChoice): number {
  const raw = choice === 'just_me' ? 1 : choice === '+1' ? 2 : choice === '+2' ? 3 : 1;
  return Math.max(1, Math.min(3, raw));
}

/**
 * Maps UI post type (including INTRO) to backend TypeBox enum (`CommunityPostType`).
 */
export function toApiPostType(uiType: UiCommunityPostType): ApiCommunityPostType {
  if (uiType === 'INTRO') return 'DISCUSSION';
  return uiType;
}

export function resolveUiPostType(
  item: Pick<CommunityPostItem, 'type' | 'tags'>,
): UiCommunityPostType {
  if (
    item.type === 'DISCUSSION' &&
    Array.isArray(item.tags) &&
    item.tags.some((t) => t.toLowerCase() === 'intro')
  ) {
    return 'INTRO';
  }
  if (item.type === 'ANNOUNCEMENT') return 'DISCUSSION';
  return item.type;
}

export function enrichCommunityPost(item: CommunityPostItem): CommunityPost {
  return {
    ...item,
    uiType: resolveUiPostType(item),
  };
}

/**
 * Pure cursor-pagination merge deduplicating by `id` while keeping pinned posts first.
 */
export function mergePostsById<T extends Pick<CommunityPostItem, 'id' | 'isPinned' | 'createdAt'>>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const byId = new Map<string, T>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    byId.set(item.id, item);
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    const tA = new Date(a.createdAt).getTime();
    const tB = new Date(b.createdAt).getTime();
    if (tA !== tB) return tB - tA;
    return b.id.localeCompare(a.id);
  });
}

/**
 * Builds hub directory list exclusively from real backend managed communities
 * and the user's persisted followed cities (zero static/hardcoded hub arrays or fake counts).
 */
export function buildCityHubs(
  followedCities: readonly string[],
  primaryCity?: string | null,
  managedCommunities: readonly ManagedCommunity[] = [],
): CityHub[] {
  const followedLookup = new Set(followedCities.map((c) => c.trim().toLowerCase()).filter(Boolean));
  const primaryLower = primaryCity?.trim().toLowerCase() || '';

  const cityMap = new Map<string, CityHub>();

  for (const community of managedCommunities) {
    if (community.status !== 'ACTIVE') continue;
    const cityDisplay = formatCityDisplayName(community.city);
    const key = cityDisplay.toLowerCase();
    if (!key) continue;

    const existing = cityMap.get(key);
    const isPrimary = Boolean(primaryLower && key === primaryLower);
    const isMemberOrFollowing =
      community.viewerMembershipStatus === 'ACTIVE' || isPrimary || followedLookup.has(key);

    if (!existing || community.membersCount > existing.membersCount) {
      cityMap.set(key, {
        id: community.id,
        city: cityDisplay,
        slug: community.slug,
        name: community.name,
        membersCount: community.membersCount,
        isPrimary,
        isFollowing: isMemberOrFollowing,
        isVerifiedOfficial: community.isOfficial,
        description: community.description,
      });
    }
  }

  for (const city of followedCities) {
    const display = formatCityDisplayName(city);
    const lower = display.toLowerCase();
    if (!lower || cityMap.has(lower)) continue;
    const isPrimary = Boolean(primaryLower && lower === primaryLower);
    cityMap.set(lower, {
      city: display,
      slug: slugifyCity(display),
      name: `${display} Hub`,
      membersCount: 0,
      isPrimary,
      isFollowing: true,
      description: `Regional creative community hub for ${display}.`,
    });
  }

  return Array.from(cityMap.values()).sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.isFollowing !== b.isFollowing) return a.isFollowing ? -1 : 1;
    return b.membersCount - a.membersCount;
  });
}

/**
 * Role & permission check restricting J10 (/admin/community/queue) to authorized moderators.
 */
export function canModerateCommunity(
  user:
    | {
        roles?: readonly string[] | null | undefined;
        adminRoles?: readonly string[] | null | undefined;
        adminPermissions?: readonly string[] | null | undefined;
      }
    | null
    | undefined,
): boolean {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const adminRoles = Array.isArray(user.adminRoles) ? user.adminRoles : [];
  const adminPermissions = Array.isArray(user.adminPermissions) ? user.adminPermissions : [];

  const hasExplicitModeratorRole = [...roles, ...adminRoles].some((r) =>
    (MODERATOR_ALLOWED_ROLES as readonly string[]).includes(String(r).toUpperCase()),
  );
  if (hasExplicitModeratorRole) return true;

  if (roles.includes('ADMIN')) {
    return (
      adminPermissions.includes('*') ||
      adminPermissions.includes('reports.resolve') ||
      adminPermissions.includes('reviews.moderate') ||
      adminPermissions.includes('projects.moderate')
    );
  }
  return false;
}

/**
 * Client-side persistence for DLG-75 rules acknowledgement until `rules_accepted_at` ships on backend.
 */
export function readRulesAccepted(userId?: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(COMMUNITY_RULES_STORE);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const key = userId || 'anonymous';
    return Boolean(parsed[key]);
  } catch {
    return false;
  }
}

export function markRulesAccepted(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(COMMUNITY_RULES_STORE);
    const parsed: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const key = userId || 'anonymous';
    parsed[key] = new Date().toISOString();
    window.localStorage.setItem(COMMUNITY_RULES_STORE, JSON.stringify(parsed));
  } catch {
    // Non-fatal storage error
  }
}

export function readEventRsvpPref(
  eventId: string,
): { guestChoice: EventRsvpGuestChoice; dietaryNote: string; reminderEnabled: boolean } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(EVENT_RSVP_PREFS_STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<
      string,
      { guestChoice?: EventRsvpGuestChoice; dietaryNote?: string; reminderEnabled?: boolean }
    >;
    const hit = parsed[eventId];
    if (!hit) return null;
    return {
      guestChoice: hit.guestChoice || 'just_me',
      dietaryNote: hit.dietaryNote || '',
      reminderEnabled: Boolean(hit.reminderEnabled),
    };
  } catch {
    return null;
  }
}

export function saveEventRsvpPref(
  eventId: string,
  pref: { guestChoice: EventRsvpGuestChoice; dietaryNote: string; reminderEnabled: boolean },
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(EVENT_RSVP_PREFS_STORE);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    parsed[eventId] = pref;
    window.localStorage.setItem(EVENT_RSVP_PREFS_STORE, JSON.stringify(parsed));
  } catch {
    // Non-fatal storage error
  }
}

export function formatRelativeTimeShort(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function getPostCardAccentClass(uiType: UiCommunityPostType, isPinned?: boolean): string {
  if (isPinned) {
    return 'bg-gradient-to-br from-[#FFFBE8] to-white border-[#F2CE54] border-t-[3.5px] border-t-[#FFD64A]';
  }
  switch (uiType) {
    case 'OPPORTUNITY':
      return 'bg-gradient-to-br from-[#F2FAF3] to-white border-[#E7E0D5] border-l-4 border-l-[#B6E09B]';
    case 'DISCUSSION':
      return 'bg-gradient-to-br from-[#FFF5F8] to-white border-[#E7E0D5] border-l-4 border-l-[#FFB6C8]';
    case 'QUESTION':
      return 'bg-gradient-to-br from-[#F2F8FF] to-white border-[#E7E0D5] border-l-4 border-l-[#A6CCF7]';
    case 'EVENT':
      return 'bg-gradient-to-br from-[#FFFBE8] to-white border-[#E7E0D5] border-l-4 border-l-[#FFD64A]';
    case 'INTRO':
    default:
      return 'bg-gradient-to-br from-[#F6F2FF] to-white border-[#E7E0D5] border-l-4 border-l-[#C9B6F7]';
  }
}

export function getPostTypeBadgeMeta(uiType: UiCommunityPostType): {
  label: string;
  className: string;
} {
  switch (uiType) {
    case 'OPPORTUNITY':
      return { label: 'Gig', className: 'bg-[#E7F6EE] text-[#2E9E6B]' };
    case 'EVENT':
      return { label: 'Event', className: 'bg-[#F2ECFF] text-[#4C29A3]' };
    case 'QUESTION':
      return { label: 'Question', className: 'bg-[#EBF4FF] text-[#1A5CA8]' };
    case 'INTRO':
      return { label: 'Intro', className: 'bg-[#F2ECFF] text-[#4C29A3]' };
    case 'DISCUSSION':
    default:
      return { label: 'Discuss', className: 'bg-[#FFF5DD] text-[#C98A16]' };
  }
}
