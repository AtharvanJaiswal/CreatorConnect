import { describe, expect, it } from 'vitest';
import {
  checkProposedFeeBounds,
  computeApplicantMatchScore,
  computeMilestoneProgress,
  deduplicateAssignmentsById,
  deserializeAssignmentFilters,
  INITIAL_WIZARD_DRAFT,
  serializeAssignmentFilters,
  validateBriefWizardStep,
} from './assignments-utils';

describe('assignments-utils', () => {
  it('computes milestone progress cleanly for empty and partially approved lists', () => {
    expect(computeMilestoneProgress([])).toBe(0);
    expect(
      computeMilestoneProgress([
        { status: 'APPROVED' },
        { status: 'SUBMITTED' },
        { status: 'PENDING' },
      ]),
    ).toBe(33);
    expect(computeMilestoneProgress([{ status: 'APPROVED' }, { status: 'APPROVED' }])).toBe(100);
  });

  it('validates proposed INR fee bounds and warns softly outside brief range', () => {
    expect(checkProposedFeeBounds('0', 10000, 15000).valid).toBe(false);
    expect(checkProposedFeeBounds('12000', 10000, 15000)).toEqual({
      valid: true,
      error: null,
      warning: null,
    });
    expect(checkProposedFeeBounds('8000', 10000, 15000).warning).toContain(
      'Below stated brief minimum',
    );
    expect(checkProposedFeeBounds('20000', 10000, 15000).warning).toContain(
      'Above stated brief maximum',
    );
  });

  it('computes deterministic applicant match score from real attributes', () => {
    expect(
      computeApplicantMatchScore({
        categoryMatch: true,
        matchedSkillsCount: 2,
        requiredSkillsCount: 2,
        sameCityOrRemote: true,
        isVerified: true,
      }),
    ).toBe(100);

    expect(
      computeApplicantMatchScore({
        categoryMatch: false,
        matchedSkillsCount: 1,
        requiredSkillsCount: 2,
        sameCityOrRemote: true,
        isVerified: false,
      }),
    ).toBe(33);
  });

  it('serializes, deserializes, and deduplicates assignment filter queries', () => {
    const qs = serializeAssignmentFilters({
      q: 'reels',
      category: 'Fashion',
      budgetMin: 10000,
      budgetMax: 25000,
      location: 'Mumbai',
    });
    const parsed = deserializeAssignmentFilters(new URLSearchParams(qs));
    expect(parsed).toEqual({
      q: 'reels',
      category: 'Fashion',
      budgetMin: 10000,
      budgetMax: 25000,
      location: 'Mumbai',
    });

    const merged = deduplicateAssignmentsById(
      [{ id: '1' }, { id: '2' }],
      [{ id: '2' }, { id: '3' }],
    );
    expect(merged.map((i) => i.id)).toEqual(['1', '2', '3']);
  });

  it('enforces per-step validation rules on the 5-step Paid Brief Wizard', () => {
    const now = new Date('2026-12-01T00:00:00.000Z').getTime();

    expect(validateBriefWizardStep(1, INITIAL_WIZARD_DRAFT, now).valid).toBe(false);

    const validStep1 = {
      ...INITIAL_WIZARD_DRAFT,
      categoryName: 'Fashion',
      skills: ['Reels Editing'],
    };
    expect(validateBriefWizardStep(1, validStep1, now).valid).toBe(true);

    const invalidOnSite = {
      ...validStep1,
      title: 'Summer Reels 2026',
      description: 'Need 3 vertical fashion reels with crisp lighting and sound design.',
      workMode: 'ON_SITE' as const,
      city: '',
    };
    expect(validateBriefWizardStep(2, invalidOnSite, now).valid).toBe(false);

    const validStep2 = { ...invalidOnSite, city: 'Mumbai' };
    expect(validateBriefWizardStep(2, validStep2, now).valid).toBe(true);

    const badBudget = {
      ...validStep2,
      budgetMin: '20000',
      budgetMax: '10000',
      deadlineDate: '2026-11-20',
    };
    expect(validateBriefWizardStep(3, badBudget, now).valid).toBe(false);

    const validStep3 = {
      ...validStep2,
      budgetMin: '10000',
      budgetMax: '15000',
      deadlineDate: '2026-12-20',
    };
    expect(validateBriefWizardStep(3, validStep3, now).valid).toBe(true);
    expect(validateBriefWizardStep(5, validStep3, now).valid).toBe(true);
  });
});
