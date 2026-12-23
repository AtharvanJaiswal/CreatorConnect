import { describe, expect, it } from 'vitest';
import {
  canApplyRole,
  canUseInviteMode,
  computeNetPayoutPaise,
  computeQuotaState,
  countApplicationsByTab,
  countApplicationsInCurrentMonth,
  deriveTimelineSteps,
  filterApplicationsByTab,
  formatPaiseToInr,
  getBudgetFitStatus,
  getInviteExpiryState,
  isLevel1ProfileComplete,
  paiseToRupees,
  rupeesToPaise,
  validateInviteInput,
  validateProposalInput,
} from './applications-invites-utils';
import type { ApplicationResponse } from '../types/applications-invites';

function makeApp(overrides: Partial<ApplicationResponse> = {}): ApplicationResponse {
  return {
    id: 'app-1',
    assignmentId: 'assign-1',
    applicantId: 'user-1',
    coverLetter: 'A'.repeat(80),
    proposedRate: 15000,
    currency: 'INR',
    durationDays: 7,
    status: 'SUBMITTED',
    version: 1,
    history: [
      {
        id: 'hist-1',
        applicationId: 'app-1',
        fromStatus: 'SUBMITTED',
        toStatus: 'SUBMITTED',
        actorId: 'user-1',
        reason: 'INITIAL_PROPOSAL',
        createdAt: '2026-12-10T10:00:00.000Z',
      },
    ],
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('Module H applications-invites-utils', () => {
  it('converts INR to integer paise cleanly without floating-point drift and computes 0% fee net payout', () => {
    expect(rupeesToPaise(15000)).toBe(1_500_000);
    expect(rupeesToPaise('19.99')).toBe(1999);
    expect(rupeesToPaise('0')).toBe(0);
    expect(paiseToRupees(1_500_000)).toBe(15000);
    expect(formatPaiseToInr(1_500_000)).toBe('₹15,000');
    expect(formatPaiseToInr(150050)).toBe('₹1,500.50');

    const payout = computeNetPayoutPaise(1_500_000);
    expect(payout).toEqual({
      proposedRatePaise: 1_500_000,
      platformFeePaise: 0,
      netPayoutPaise: 1_500_000,
    });
  });

  it('classifies budget fit thresholds accurately against 1.15x bound', () => {
    expect(getBudgetFitStatus(1_500_000, 1_500_000)).toBe('WITHIN_BUDGET');
    expect(getBudgetFitStatus(1_200_000, 1_500_000)).toBe('WITHIN_BUDGET');
    expect(getBudgetFitStatus(1_725_000, 1_500_000)).toBe('SLIGHTLY_ABOVE');
    expect(getBudgetFitStatus(1_725_001, 1_500_000)).toBe('OVER_BUDGET');
  });

  it('computes monthly free-tier quota guard and days until reset', () => {
    const nowMs = Date.parse('2026-12-20T00:00:00.000Z');
    const resetAt = '2027-01-01T00:00:00.000Z';

    const okQuota = computeQuotaState(3, 5, resetAt, nowMs);
    expect(okQuota.remaining).toBe(2);
    expect(okQuota.isExhausted).toBe(false);
    expect(okQuota.daysUntilReset).toBe(12);

    const exhaustedQuota = computeQuotaState(5, 5, resetAt, nowMs);
    expect(exhaustedQuota.remaining).toBe(0);
    expect(exhaustedQuota.isExhausted).toBe(true);

    const apps = [
      makeApp({ createdAt: '2026-12-05T10:00:00.000Z' }),
      makeApp({ id: 'app-2', createdAt: '2026-12-18T10:00:00.000Z' }),
      makeApp({ id: 'app-3', createdAt: '2026-11-30T23:59:59.000Z' }),
    ];
    expect(countApplicationsInCurrentMonth(apps, new Date(nowMs))).toBe(2);
  });

  it('computes 7-day auto-expiry countdown urgency accurately', () => {
    const now = new Date('2026-12-20T00:00:00.000Z');

    const normal = getInviteExpiryState('2026-12-25T00:00:00.000Z', now);
    expect(normal.isExpired).toBe(false);
    expect(normal.daysLeft).toBe(5);
    expect(normal.urgency).toBe('normal');

    const urgent = getInviteExpiryState('2026-12-21T12:00:00.000Z', now);
    expect(urgent.isExpired).toBe(false);
    expect(urgent.daysLeft).toBe(2);
    expect(urgent.urgency).toBe('urgent');

    const expired = getInviteExpiryState('2026-12-19T23:59:00.000Z', now);
    expect(expired.isExpired).toBe(true);
    expect(expired.daysLeft).toBe(0);
    expect(expired.urgency).toBe('expired');
  });

  it('validates SOW proposal & invitation bounds cleanly', () => {
    expect(
      validateProposalInput({
        coverLetter: 'too short',
        proposedRatePaise: 1_500_000,
        portfolioSampleIds: [],
      }).valid,
    ).toBe(false);

    expect(
      validateProposalInput({
        coverLetter: 'A'.repeat(1001),
        proposedRatePaise: 1_500_000,
        portfolioSampleIds: [],
      }).valid,
    ).toBe(false);

    expect(
      validateProposalInput({
        coverLetter: 'A'.repeat(80),
        proposedRatePaise: 0,
        portfolioSampleIds: [],
      }).valid,
    ).toBe(false);

    expect(
      validateProposalInput({
        coverLetter: 'A'.repeat(80),
        proposedRatePaise: 1_000_000_001,
        portfolioSampleIds: [],
      }).valid,
    ).toBe(false);

    expect(
      validateProposalInput({
        coverLetter: 'A'.repeat(80),
        proposedRatePaise: 1_500_000,
        portfolioSampleIds: ['1', '2', '3', '4'],
      }).valid,
    ).toBe(false);

    expect(
      validateProposalInput({
        coverLetter: 'A'.repeat(120),
        proposedRatePaise: 1_500_000,
        portfolioSampleIds: ['1', '2', '3'],
      }).valid,
    ).toBe(true);

    expect(validateInviteInput({ message: '   ', expiresInDays: 7 }).valid).toBe(false);
    expect(validateInviteInput({ message: 'Brief', expiresInDays: 0 }).valid).toBe(false);
    expect(validateInviteInput({ message: 'Brief', expiresInDays: 31 }).valid).toBe(false);
    expect(validateInviteInput({ message: 'Private brief', expiresInDays: 7 }).valid).toBe(true);
  });

  it('derives 4-step timeline and filters/counts application tabs', () => {
    const shortlisted = makeApp({
      status: 'SHORTLISTED',
      history: [
        {
          id: 'h1',
          applicationId: 'app-1',
          fromStatus: 'SUBMITTED',
          toStatus: 'SUBMITTED',
          actorId: 'u1',
          reason: null,
          createdAt: '2026-12-10T10:00:00.000Z',
        },
        {
          id: 'h2',
          applicationId: 'app-1',
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_REVIEW',
          actorId: 'b1',
          reason: null,
          createdAt: '2026-12-11T10:00:00.000Z',
        },
        {
          id: 'h3',
          applicationId: 'app-1',
          fromStatus: 'UNDER_REVIEW',
          toStatus: 'SHORTLISTED',
          actorId: 'b1',
          reason: null,
          createdAt: '2026-12-12T10:00:00.000Z',
        },
      ],
    });

    const steps = deriveTimelineSteps(shortlisted);
    expect(steps.map((s) => s.status)).toEqual(['done', 'done', 'active', 'pending']);

    const accepted = makeApp({ status: 'ACCEPTED' });
    expect(deriveTimelineSteps(accepted).map((s) => s.status)).toEqual([
      'done',
      'done',
      'done',
      'done',
    ]);

    const apps = [
      makeApp({ id: '1', status: 'SUBMITTED' }),
      makeApp({ id: '2', status: 'UNDER_REVIEW' }),
      makeApp({ id: '3', status: 'SHORTLISTED' }),
      makeApp({ id: '4', status: 'ACCEPTED' }),
      makeApp({ id: '5', status: 'REJECTED' }),
      makeApp({ id: '6', status: 'WITHDRAWN' }),
    ];
    expect(countApplicationsByTab(apps)).toEqual({
      ACTIVE: 2,
      SHORTLISTED: 1,
      ACCEPTED: 1,
      CLOSED: 2,
    });
    expect(filterApplicationsByTab(apps, 'CLOSED').map((a) => a.id)).toEqual(['5', '6']);
  });

  it('enforces role guards for applications, invite modes, and L1 completeness', () => {
    expect(canApplyRole(['CREATOR'])).toBe(true);
    expect(canApplyRole(['PROFESSIONAL'])).toBe(true);
    expect(canApplyRole(['BRAND'])).toBe(false);

    expect(canUseInviteMode(['BRAND'], 'PAID_HIRE')).toBe(true);
    expect(canUseInviteMode(['BRAND'], 'PEER_COLLAB')).toBe(false);
    expect(canUseInviteMode(['PROFESSIONAL'], 'PAID_HIRE')).toBe(false);
    expect(canUseInviteMode(['CREATOR'], 'PEER_COLLAB')).toBe(true);

    expect(
      isLevel1ProfileComplete(
        { id: 'u1', firstName: 'Priya', roles: ['CREATOR'] } as never,
        { creator: { bio: 'Fashion creator' } } as never,
      ),
    ).toBe(true);

    expect(
      isLevel1ProfileComplete(
        { id: 'u1', firstName: 'Priya', roles: ['CREATOR'] } as never,
        { creator: { bio: '' } } as never,
      ),
    ).toBe(false);
  });
});
