import { describe, expect, it } from 'vitest';
import {
  calculateCalendarAge,
  canAccessPersonalPortfolio,
  canApplyToAssignment,
  canPostAssignment,
  computeDeliveryReviewWindowDaysLeft,
  DAY_MS,
  formatReviewThresholdDisplay,
  getRevisionBudgetState,
  getRoleHomeSectionVariant,
  isAdultAtLeast18,
  shouldShowAverageRating,
} from './catalogue-rules';

describe('catalogue-rules', () => {
  describe('18+ age verification formula (B09, DLG-04)', () => {
    it('blocks day-before-18th-birthday and allows exact 18th birthday', () => {
      const refDate = new Date(2026, 11, 22); // Dec 22, 2026
      // Born Dec 23, 2008 -> 17 today (birthday is tomorrow)
      expect(calculateCalendarAge('2008-12-23', refDate)).toBe(17);
      expect(isAdultAtLeast18('2008-12-23', refDate)).toMatchObject({
        validFormat: true,
        isAdult: false,
        age: 17,
      });

      // Born Dec 22, 2008 -> turns 18 today
      expect(calculateCalendarAge('2008-12-22', refDate)).toBe(18);
      expect(isAdultAtLeast18('2008-12-22', refDate)).toMatchObject({
        validFormat: true,
        isAdult: true,
        age: 18,
      });
    });

    it('handles leap-year Feb 29 dates and rejects impossible calendar dates', () => {
      const nonLeapRef = new Date(2026, 2, 1); // Mar 1, 2026
      expect(calculateCalendarAge('2004-02-29', nonLeapRef)).toBe(22);
      expect(isAdultAtLeast18('2004-02-29', nonLeapRef).isAdult).toBe(true);

      // Impossible leap-day / month-day combinations must be rejected
      expect(isAdultAtLeast18('2005-02-29', nonLeapRef).validFormat).toBe(false);
      expect(isAdultAtLeast18('2006-02-30', nonLeapRef).validFormat).toBe(false);
      expect(isAdultAtLeast18('2099-01-01', nonLeapRef).validFormat).toBe(false);
    });
  });

  describe('E09 3-review average gate', () => {
    it('hides numeric average below 3 reviews and reveals at >= 3', () => {
      expect(shouldShowAverageRating(0)).toBe(false);
      expect(shouldShowAverageRating(2)).toBe(false);
      expect(formatReviewThresholdDisplay(5, 2)).toBe('New — fewer than 3 reviews');

      expect(shouldShowAverageRating(3)).toBe(true);
      expect(formatReviewThresholdDisplay(4.8, 3)).toBe('4.8 ★');
    });
  });

  describe('G12 7-day review window & revision budget (cap = 2)', () => {
    it('computes days left cleanly down to 0', () => {
      const delivered = '2026-12-20T10:00:00.000Z';
      const deliveredMs = new Date(delivered).getTime();

      expect(computeDeliveryReviewWindowDaysLeft(delivered, deliveredMs)).toBe(7);
      expect(computeDeliveryReviewWindowDaysLeft(delivered, deliveredMs + 3 * DAY_MS)).toBe(4);
      expect(computeDeliveryReviewWindowDaysLeft(delivered, deliveredMs + 8 * DAY_MS)).toBe(0);
    });

    it('enforces MAX_REVISIONS = 2', () => {
      expect(getRevisionBudgetState(0)).toEqual({
        used: 0,
        max: 2,
        remaining: 2,
        exhausted: false,
      });
      expect(getRevisionBudgetState(1)).toEqual({
        used: 1,
        max: 2,
        remaining: 1,
        exhausted: false,
      });
      expect(getRevisionBudgetState(2)).toEqual({ used: 2, max: 2, remaining: 0, exhausted: true });
    });
  });

  describe('Role capability & Brand portfolio guard', () => {
    it('blocks BRAND-only from personal portfolio & applying, allows posting', () => {
      expect(canAccessPersonalPortfolio(['BRAND'])).toBe(false);
      expect(canApplyToAssignment(['BRAND'])).toBe(false);
      expect(canPostAssignment(['BRAND'])).toBe(true);

      expect(canAccessPersonalPortfolio(['PROFESSIONAL'])).toBe(true);
      expect(canApplyToAssignment(['CREATOR'])).toBe(true);
      expect(canPostAssignment(['PODCASTER'])).toBe(true);
      expect(getRoleHomeSectionVariant(['PROFESSIONAL'])).toBe('PROFESSIONAL');
      expect(getRoleHomeSectionVariant(['PODCASTER'])).toBe('PODCASTER');
    });
  });
});
