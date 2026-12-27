import { describe, expect, it } from 'vitest';
import {
  BRAND_WEEKLY_PROMO_LIMIT,
  MAX_FOLLOWED_HUBS,
  buildCityHubs,
  canModerateCommunity,
  computeBrandPromoQuota,
  computeHubQuota,
  computeRadarNodePositions,
  computeRsvpGuestCount,
  countAuthorPostsLast7Days,
  extractUserPrimaryCity,
  mergePostsById,
  toApiPostType,
  validateCommunityPostInput,
} from './community-utils';
import type { CollabProfileCard, ManagedCommunity } from '../types/community';

function makeCommunity(city: string, membersCount: number, slug?: string): ManagedCommunity {
  const normalizedSlug = slug || city.toLowerCase();
  const now = new Date().toISOString();
  return {
    id: `comm-${normalizedSlug}`,
    slug: normalizedSlug,
    name: `${city} Hub`,
    description: `${city} creators community`,
    rules: null,
    communityType: 'CITY',
    category: null,
    city,
    state: null,
    country: 'IN',
    visibility: 'PUBLIC',
    joinPolicy: 'OPEN',
    status: 'ACTIVE',
    isDiscoverable: true,
    isOfficial: true,
    coverMediaId: null,
    coverUrl: null,
    membersCount,
    postsCount: 0,
    viewerMembershipStatus: 'NONE',
    viewerRole: null,
    publishedAt: now,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

describe('Module J community-utils', () => {
  describe('computeHubQuota (5-city follow limit)', () => {
    it('computes used, remaining, percent and isFull cleanly', () => {
      const empty = computeHubQuota([]);
      expect(empty).toEqual({
        used: 0,
        max: MAX_FOLLOWED_HUBS,
        remaining: 5,
        isFull: false,
        percent: 0,
      });

      const two = computeHubQuota(['Noida', 'Mumbai', 'noida']);
      expect(two).toEqual({ used: 2, max: 5, remaining: 3, isFull: false, percent: 40 });

      const full = computeHubQuota(['Noida', 'Mumbai', 'Delhi', 'Bengaluru', 'Pune']);
      expect(full).toEqual({ used: 5, max: 5, remaining: 0, isFull: true, percent: 100 });
    });

    it('locks primary city hub against unfollow in buildCityHubs using live communities', () => {
      const managed = [makeCommunity('Noida', 42), makeCommunity('Mumbai', 18)];
      const hubs = buildCityHubs(['Noida', 'Mumbai'], 'Noida', managed);
      const noida = hubs.find((h) => h.city === 'Noida');
      const mumbai = hubs.find((h) => h.city === 'Mumbai');
      expect(noida?.isPrimary).toBe(true);
      expect(noida?.isFollowing).toBe(true);
      expect(noida?.membersCount).toBe(42);
      expect(mumbai?.isPrimary).toBe(false);
      expect(mumbai?.isFollowing).toBe(true);
      expect(mumbai?.membersCount).toBe(18);
    });

    it('returns empty hubs when no communities exist and no cities are followed (zero fake data)', () => {
      const empty = buildCityHubs([], null, []);
      expect(empty).toEqual([]);
    });
  });

  describe('extractUserPrimaryCity (Contract Honesty)', () => {
    it('returns null instead of silently defaulting to Mumbai when unset', () => {
      expect(extractUserPrimaryCity(null, [])).toBeNull();
      expect(extractUserPrimaryCity('  ', [])).toBeNull();
    });

    it('resolves explicit city or first followed city', () => {
      expect(extractUserPrimaryCity('noida', ['Mumbai'])).toBe('Noida');
      expect(extractUserPrimaryCity(null, ['bengaluru'])).toBe('Bengaluru');
    });
  });

  describe('computeBrandPromoQuota', () => {
    it('flags exhaustion when weekly brand promo count hits limit', () => {
      expect(computeBrandPromoQuota(0)).toEqual({
        used: 0,
        limit: BRAND_WEEKLY_PROMO_LIMIT,
        remaining: 2,
        isExhausted: false,
      });
      expect(computeBrandPromoQuota(2).isExhausted).toBe(true);
      expect(computeBrandPromoQuota(3).remaining).toBe(0);
    });

    it('counts posts by author within trailing 7 days', () => {
      const now = Date.UTC(2026, 11, 20, 12, 0, 0);
      const count = countAuthorPostsLast7Days(
        [
          {
            authorId: 'b1',
            createdAt: new Date(now - 2 * 86400_000).toISOString(),
            type: 'OPPORTUNITY',
          },
          {
            authorId: 'b1',
            createdAt: new Date(now - 6 * 86400_000).toISOString(),
            type: 'DISCUSSION',
          },
          {
            authorId: 'b1',
            createdAt: new Date(now - 10 * 86400_000).toISOString(),
            type: 'OPPORTUNITY',
          },
          {
            authorId: 'other',
            createdAt: new Date(now - 1 * 86400_000).toISOString(),
            type: 'OPPORTUNITY',
          },
        ],
        'b1',
        now,
      );
      expect(count).toBe(2);
    });
  });

  describe('computeRadarNodePositions', () => {
    const makeProfile = (
      id: string,
      overrides: Partial<CollabProfileCard> = {},
    ): CollabProfileCard => ({
      id,
      userId: `u-${id}`,
      name: `Creator ${id}`,
      handle: `@c${id}`,
      role: 'CREATOR',
      category: 'Photography',
      city: 'Noida',
      rating: 4.8,
      reviewCount: 4,
      startingRate: 10000,
      rateRange: '₹10,000',
      deliverableTags: ['Photo'],
      followersCount: 1000,
      followersFormatted: '1K',
      isVerified: true,
      isOnline: true,
      ...overrides,
    });

    it('places city-mode nodes deterministically using golden angle without fabricating distanceKm', () => {
      const list = [
        makeProfile('1', { name: 'Ananya Sharma' }),
        makeProfile('2', { name: 'Rahul Kapoor' }),
      ];
      const runA = computeRadarNodePositions(list, 84);
      const runB = computeRadarNodePositions(list, 84);

      expect(runA).toEqual(runB);
      expect(runA[0]?.isCityApproximate).toBe(true);
      expect(runA[0]?.distanceKm).toBeUndefined();
      expect(runA[0]?.x).not.toBe(runA[1]?.x);
      expect(runA[0]?.ring).toBe('inner');
      expect(runA[1]?.ring).toBe('outer');
    });

    it('normalizes linear distance when exact distanceKm is supplied', () => {
      const list = [makeProfile('1', { distanceKm: 25 }), makeProfile('2', { distanceKm: 50 })];
      const nodes = computeRadarNodePositions(list, 84, 50);
      expect(nodes[0]?.isCityApproximate).toBe(false);
      expect(nodes[0]?.distanceKm).toBe(25);
      expect(nodes[1]?.ring).toBe('outer');
    });
  });

  describe('validateCommunityPostInput', () => {
    it('enforces title (5-120), body (10-1000), and max 5 lowercase slug tags', () => {
      const bad = validateCommunityPostInput({
        title: 'Hi',
        body: 'Too short',
        tags: ['One!', 'two', 'three', 'four', 'five', 'six'],
      });
      expect(bad.valid).toBe(false);
      expect(bad.errors.title).toBeDefined();
      expect(bad.errors.body).toBeDefined();
      expect(bad.errors.tags).toBeDefined();
      expect(bad.sanitizedTags).toEqual(['one', 'two', 'three', 'four', 'five']);

      const good = validateCommunityPostInput({
        title: 'Best natural-light studios near Sector 62?',
        body: 'Looking for high ceilings and ground-floor access for a lookbook shoot next week.',
        tags: '#Noida Studios, Lighting , #noida-studios',
      });
      expect(good.valid).toBe(true);
      expect(good.sanitizedTags).toEqual(['noida-studios', 'lighting']);
    });

    it('maps UI INTRO type cleanly to DISCUSSION for API contract compatibility', () => {
      expect(toApiPostType('INTRO')).toBe('DISCUSSION');
      expect(toApiPostType('OPPORTUNITY')).toBe('OPPORTUNITY');
    });
  });

  describe('computeRsvpGuestCount', () => {
    it('maps just_me/+1/+2 clamped to 1..3', () => {
      expect(computeRsvpGuestCount('just_me')).toBe(1);
      expect(computeRsvpGuestCount('+1')).toBe(2);
      expect(computeRsvpGuestCount('+2')).toBe(3);
    });
  });

  describe('mergePostsById', () => {
    it('deduplicates by id and keeps pinned posts at top', () => {
      const merged = mergePostsById(
        [
          { id: 'p1', isPinned: false, createdAt: '2026-12-20T10:00:00Z' },
          { id: 'p2', isPinned: true, createdAt: '2026-12-19T10:00:00Z' },
        ],
        [
          { id: 'p1', isPinned: false, createdAt: '2026-12-20T10:00:00Z' },
          { id: 'p3', isPinned: false, createdAt: '2026-12-21T10:00:00Z' },
        ],
      );
      expect(merged.map((m) => m.id)).toEqual(['p2', 'p3', 'p1']);
    });
  });

  describe('canModerateCommunity', () => {
    it('permits HUB_CURATOR, CITY_MODERATOR, SUPER_ADMIN and blocks ordinary creators', () => {
      expect(canModerateCommunity({ roles: ['CREATOR'] })).toBe(false);
      expect(canModerateCommunity({ roles: ['ADMIN'], adminRoles: [] })).toBe(false);
      expect(canModerateCommunity({ roles: ['ADMIN'], adminRoles: ['CITY_MODERATOR'] })).toBe(true);
      expect(canModerateCommunity({ roles: ['ADMIN'], adminRoles: ['HUB_CURATOR'] })).toBe(true);
      expect(canModerateCommunity({ roles: ['ADMIN'], adminRoles: ['SUPER_ADMIN'] })).toBe(true);
    });
  });
});
