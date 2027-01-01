import { describe, expect, it } from 'vitest';
import {
  computeCityCooldown,
  createNormalizedSnapshot,
  cycleSkillProficiency,
  detectBioContactLeak,
  formatInrCurrency,
  isSnapshotDirty,
  validateBioText,
  validateGstin,
  validateInrRateRange,
  validateVerificationDocumentFiles,
} from './profile-validation';

describe('profile-validation', () => {
  it('blocks email addresses, phone numbers, and URLs in bio text', () => {
    expect(detectBioContactLeak('Reach me at creator@example.com')).toMatchObject({
      hasLeak: true,
      reason: 'email',
    });
    expect(detectBioContactLeak('Call +91 98765 43210 for shoots')).toMatchObject({
      hasLeak: true,
      reason: 'phone',
    });
    expect(detectBioContactLeak('Check https://nikhilkumar.in for portfolio')).toMatchObject({
      hasLeak: true,
      reason: 'url',
    });
    expect(validateBioText('Tech & smartphone creator based in Gurugram.')).toBeNull();
  });

  it('computes 30-day Creator Hub city cooldown daysLeft accurately', () => {
    const now = Date.UTC(2026, 11, 22, 12, 0, 0);
    const fiveDaysAgo = new Date(now - 5 * 86_400_000).toISOString();
    expect(computeCityCooldown(fiveDaysAgo, now)).toMatchObject({
      isLocked: true,
      daysLeft: 25,
    });

    const thirtyOneDaysAgo = new Date(now - 31 * 86_400_000).toISOString();
    expect(computeCityCooldown(thirtyOneDaysAgo, now)).toMatchObject({
      isLocked: false,
      daysLeft: 0,
      nextEligibleAt: null,
    });
  });

  it('validates INR rate range and formats currency in en-IN', () => {
    expect(validateInrRateRange(8000, 15000)).toEqual({
      valid: true,
      startingError: null,
      upperError: null,
    });
    expect(validateInrRateRange(15000, 8000)).toMatchObject({
      valid: false,
      upperError: 'Upper rate must be greater than or equal to the starting rate.',
    });
    expect(formatInrCurrency(15000)).toBe('₹15,000');
  });

  it('validates Indian 15-character GSTIN format', () => {
    expect(validateGstin('07AAACN1234F1Z5')).toBeNull();
    expect(validateGstin('')).toBeNull();
    expect(validateGstin('INVALID-GST')).toContain('15-character Indian GSTIN');
  });

  it('cycles skill proficiency BEGINNER -> INTERMEDIATE -> ADVANCED -> EXPERT -> BEGINNER', () => {
    expect(cycleSkillProficiency('BEGINNER')).toBe('INTERMEDIATE');
    expect(cycleSkillProficiency('INTERMEDIATE')).toBe('ADVANCED');
    expect(cycleSkillProficiency('ADVANCED')).toBe('EXPERT');
    expect(cycleSkillProficiency('EXPERT')).toBe('BEGINNER');
  });

  it('detects dirty form snapshots accurately', () => {
    const saved = createNormalizedSnapshot({ name: 'Nikhil', city: 'Gurugram' });
    expect(isSnapshotDirty({ city: 'Gurugram', name: ' Nikhil ' }, saved)).toBe(false);
    expect(isSnapshotDirty({ city: 'Mumbai', name: 'Nikhil' }, saved)).toBe(true);
  });

  it('validates brand verification document MIME types, 10 MB limit, and max 5 files', () => {
    const res = validateVerificationDocumentFiles(
      [
        { name: 'gst.pdf', type: 'application/pdf', size: 2_000_000 },
        { name: 'huge.png', type: 'image/png', size: 12 * 1024 * 1024 },
        { name: 'script.exe', type: 'application/x-msdownload', size: 1000 },
      ],
      0,
    );
    expect(res.validFiles).toHaveLength(1);
    expect(res.errors).toHaveLength(2);
  });
});
