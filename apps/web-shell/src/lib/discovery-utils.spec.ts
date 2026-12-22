import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import {
  applyClientDiscoveryRefinements,
  createDebouncedAbortRunner,
  deduplicateCardsById,
  deserializeDiscoveryFilters,
  formatInrCompact,
  formatInrExact,
  formatInrRange,
  rankRecommendationsByRules,
  scoreAndAnnotateRecommendation,
  serializeDiscoveryFilters,
} from './discovery-utils';

const makeCard = (overrides: Partial<ModuleDProfileCard> = {}): ModuleDProfileCard => ({
  id: 'u-1',
  userId: 'u-1',
  name: 'Priya Sharma',
  handle: '@priya',
  role: 'CREATOR',
  category: 'Fashion',
  city: 'Mumbai',
  rating: 4.9,
  reviewCount: 18,
  startingRate: 8000,
  rateRange: '₹8,000',
  deliverableTags: ['Fashion', 'Reels'],
  followersCount: 120000,
  followersFormatted: '120K',
  isVerified: true,
  isOnline: true,
  ...overrides,
});

describe('discovery-utils', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('serializes and deserializes URL search filters round-trip', () => {
    const query = serializeDiscoveryFilters({
      q: 'Fashion Creator',
      role: 'CREATOR',
      category: 'Fashion',
      city: 'Mumbai',
      verified: true,
      minRate: 5000,
      maxRate: 25000,
      minRating: 4.5,
      sort: 'rating',
    });

    const parsed = deserializeDiscoveryFilters(new URLSearchParams(query));
    expect(parsed).toEqual({
      q: 'Fashion Creator',
      role: 'CREATOR',
      category: 'Fashion',
      city: 'Mumbai',
      verified: true,
      minRate: 5000,
      maxRate: 25000,
      minRating: 4.5,
      sort: 'rating',
    });
  });

  it('deduplicates paginated cursor items by stable ID preserving insertion order', () => {
    const existing = [makeCard({ id: 'a' }), makeCard({ id: 'b' })];
    const incoming = [makeCard({ id: 'b' }), makeCard({ id: 'c' }), makeCard({ id: 'a' })];
    const merged = deduplicateCardsById(existing, incoming);
    expect(merged.map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });

  it('scores and ranks rule-based recommendations strictly from real attributes', () => {
    const strong = makeCard({
      id: 'strong',
      category: 'Fashion',
      city: 'Mumbai',
      isVerified: true,
      rating: 4.9,
      reviewCount: 12,
    });
    const weak = makeCard({
      id: 'weak',
      category: 'Gaming',
      deliverableTags: ['Streaming'],
      city: 'Pune',
      isVerified: false,
      rating: 0,
      reviewCount: 0,
    });

    const strongAnnotated = scoreAndAnnotateRecommendation(strong, {
      categoryNames: ['Fashion'],
      city: 'Mumbai',
    });
    expect(strongAnnotated.computedMatchScore).toBe(7); // 3 + 2 + 1.5 + 0.5
    expect(strongAnnotated.computedMatchReasons).toContain('Matches your niche: Fashion');
    expect(strongAnnotated.computedMatchReasons).toContain('Same city: Mumbai');
    expect(strongAnnotated.computedMatchReasons).toContain('Verified');

    const weakAnnotated = scoreAndAnnotateRecommendation(weak, {
      categoryNames: ['Fashion'],
      city: 'Mumbai',
    });
    expect(weakAnnotated.computedMatchScore).toBe(0);
    expect(weakAnnotated.computedMatchReasons).toEqual([]);

    const ranked = rankRecommendationsByRules([weak, strong], {
      categoryNames: ['Fashion'],
      city: 'Mumbai',
    });
    expect(ranked.map((r) => r.id)).toEqual(['strong', 'weak']);
  });

  it('formats Indian Rupees accurately in exact, compact, and range forms', () => {
    expect(formatInrExact(8000)).toBe('₹8,000');
    expect(formatInrCompact(42500)).toBe('₹42.5K');
    expect(formatInrCompact(150000)).toBe('₹1.5L');
    expect(formatInrRange(8000, 15000)).toBe('₹8,000 – ₹15,000');
  });

  it('debounces requests by 250ms and aborts superseded in-flight AbortSignals', () => {
    const runner = createDebouncedAbortRunner(250);
    const signals: AbortSignal[] = [];

    runner.schedule((sig) => signals.push(sig));
    vi.advanceTimersByTime(150);
    expect(signals).toHaveLength(0);

    runner.schedule((sig) => signals.push(sig));
    vi.advanceTimersByTime(250);
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);

    const activeSignal = signals[0]!;
    runner.schedule((sig) => signals.push(sig));
    expect(activeSignal.aborted).toBe(true);
    vi.advanceTimersByTime(250);
    expect(signals).toHaveLength(2);
    expect(signals[1]!.aborted).toBe(false);
    runner.cancel();
  });

  it('applies client discovery refinements without inventing ratings or counts', () => {
    const list = [
      makeCard({ id: '1', startingRate: 12000, isVerified: false }),
      makeCard({ id: '2', startingRate: 5000, isVerified: true }),
    ];
    const refined = applyClientDiscoveryRefinements(list, {
      verified: true,
      sort: 'rateAsc',
    });
    expect(refined.map((i) => i.id)).toEqual(['2']);
  });
});
