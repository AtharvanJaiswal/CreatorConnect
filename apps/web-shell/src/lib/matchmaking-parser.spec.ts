import { describe, expect, it } from 'vitest';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import {
  maxBudgetPaiseToRupeesFilter,
  parseMatchmakingPrompt,
  scoreCreatorMatch,
} from './matchmaking-parser';

function makeCreator(overrides: Partial<ModuleDProfileCard> = {}): ModuleDProfileCard {
  return {
    id: 'usr-1',
    userId: 'usr-1',
    name: 'Aarav Tech',
    handle: '@aaravtech',
    role: 'CREATOR',
    category: 'Tech',
    city: 'Delhi',
    rating: 4.8,
    reviewCount: 6,
    startingRate: 12000,
    rateRange: '₹12,000',
    deliverableTags: ['Tech', 'Smartphones', 'YouTube'],
    followersCount: 25000,
    followersFormatted: '25K',
    isVerified: true,
    isOnline: true,
    ...overrides,
  };
}

describe('matchmaking-parser', () => {
  it('extracts niche, city, maxBudgetPaise in integer paise, and verifiedOnly from NL prompt', () => {
    const parsed = parseMatchmakingPrompt('verified tech creators in Delhi under ₹15k');

    expect(parsed.niche).toBe('Tech');
    expect(parsed.city).toBe('Delhi');
    expect(parsed.maxBudgetPaise).toBe(1500000);
    expect(maxBudgetPaiseToRupeesFilter(parsed.maxBudgetPaise)).toBe(15000);
    expect(parsed.verifiedOnly).toBe(true);
  });

  it('parses lakh, decimal k, and comma-separated INR budgets cleanly without floating-point drift', () => {
    const decimalK = parseMatchmakingPrompt('beauty creators in Mumbai under ₹1.5k');
    expect(decimalK.city).toBe('Mumbai');
    expect(decimalK.niche).toBe('Beauty');
    expect(decimalK.maxBudgetPaise).toBe(150000);

    const exactComma = parseMatchmakingPrompt('fashion creators in Bengaluru below ₹25,000');
    expect(exactComma.city).toBe('Bengaluru');
    expect(exactComma.niche).toBe('Fashion');
    expect(exactComma.maxBudgetPaise).toBe(2500000);

    const lakhPrompt = parseMatchmakingPrompt('fitness creators under 1 lakh');
    expect(lakhPrompt.niche).toBe('Fitness');
    expect(lakhPrompt.maxBudgetPaise).toBe(10000000);
  });

  it('scores creators deterministically between 0 and 100 with explicit match reasons', () => {
    const parsed = parseMatchmakingPrompt('verified tech creators in Delhi under ₹15k');

    const idealCreator = makeCreator();
    const idealScore = scoreCreatorMatch(idealCreator, parsed);
    expect(idealScore.score).toBe(100);
    expect(idealScore.reasons).toEqual(['niche match', 'city match', 'within budget', 'verified']);

    const mismatchedCreator = makeCreator({
      id: 'usr-2',
      name: 'Chef Rohan',
      category: 'Food',
      city: 'Kochi',
      startingRate: 50000,
      deliverableTags: ['Food'],
      isVerified: false,
      rating: 4.0,
    });
    const lowScore = scoreCreatorMatch(mismatchedCreator, parsed);
    expect(lowScore.score).toBe(10);
    expect(lowScore.reasons).toEqual([]);
  });
});
